"""Train the fingerspelling (static) and word-sign (dynamic) classifiers.

Models are small scikit-learn MLPs exported as plain JSON (scaler + weight
matrices) so the browser can run them with a tiny forward pass
(frontend/src/ml/mlp.js) — no TF.js download, works offline.
"""
from __future__ import annotations

from collections import Counter

import numpy as np
from sklearn.model_selection import GroupShuffleSplit, train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import StandardScaler

from . import features as F

MAX_FRAMES_PER_STATIC_SAMPLE = 12
AUG_COPIES = {"static": 3, "dynamic": 4}


class TrainingError(ValueError):
    pass


def _static_examples(sample: dict) -> list[dict]:
    frames = [f for f in sample.get("frames", []) if f.get("l") or f.get("r")]
    if len(frames) > MAX_FRAMES_PER_STATIC_SAMPLE:
        idx = np.linspace(0, len(frames) - 1, MAX_FRAMES_PER_STATIC_SAMPLE).round().astype(int)
        frames = [frames[i] for i in idx]
    if sample["label"] == "nothing" and not frames:
        frames = sample.get("frames", [])[:MAX_FRAMES_PER_STATIC_SAMPLE]
    return frames


def build_dataset(samples: list[dict], kind: str, augment: bool, rng: np.random.Generator):
    X, y, groups = [], [], []
    for s in samples:
        label, group = s["label"], s.get("contributor_id", "anon")
        if kind == "static":
            for fr in _static_examples(s):
                variants = [fr]
                if augment:
                    variants += [F.augment_frame(fr, rng) for _ in range(AUG_COPIES["static"])]
                for v in variants:
                    X.append(F.static_features(v))
                    y.append(label)
                    groups.append(group)
        else:
            frames = s.get("frames", [])
            if len(frames) < 2:
                continue
            variants = [frames]
            if augment:
                for _ in range(AUG_COPIES["dynamic"]):
                    warped = F.time_warp(frames, rng)
                    variants.append([F.augment_frame(f, rng) for f in warped])
            for v in variants:
                X.append(F.dynamic_features(v))
                y.append(label)
                groups.append(group)
    return np.asarray(X, dtype=np.float32), np.asarray(y), np.asarray(groups)


def _make_clf(kind: str, n: int) -> MLPClassifier:
    hidden = (256, 128) if kind == "static" else (128,)
    return MLPClassifier(
        hidden_layer_sizes=hidden,
        activation="relu",
        alpha=1e-3 if kind == "static" else 1e-2,
        learning_rate_init=1e-3,
        max_iter=400,
        early_stopping=n >= 200,
        random_state=42,
    )


def _evaluate(clf, scaler, X, y) -> dict:
    proba = clf.predict_proba(scaler.transform(X))
    classes = list(clf.classes_)
    true_idx = np.array([classes.index(t) for t in y])
    top1 = proba.argmax(1)
    k = min(3, len(classes))
    topk = np.argsort(-proba, 1)[:, :k]
    acc = float((top1 == true_idx).mean())
    acc3 = float(np.mean([t in row for t, row in zip(true_idx, topk)]))
    per_class = {}
    for ci, c in enumerate(classes):
        m = true_idx == ci
        if m.any():
            per_class[c] = round(float((top1[m] == ci).mean()), 3)
    confusions = Counter(
        (classes[t], classes[p]) for t, p in zip(true_idx, top1) if t != p
    ).most_common(5)
    return {
        "accuracy": round(acc, 4),
        "top3": round(acc3, 4),
        "per_class": per_class,
        "confused_pairs": [{"true": a, "pred": b, "count": c} for (a, b), c in confusions],
        "n_eval": int(len(y)),
    }


def train(samples: list[dict], kind: str) -> dict:
    if kind not in ("static", "dynamic"):
        raise TrainingError("kind must be 'static' or 'dynamic'")
    samples = [s for s in samples if s.get("status") != "rejected"]
    labels = Counter(s["label"] for s in samples)
    if len(labels) < 2:
        raise TrainingError(
            f"Need samples for at least 2 different signs (have {len(labels)}). "
            "Record more on the Contribute page — the 'nothing' class counts."
        )
    rng = np.random.default_rng(42)
    contributors = {s.get("contributor_id") for s in samples}

    # ---- evaluation split (signer-independent when possible) ----
    split_type = "none (too little data)"
    metrics: dict = {}
    if len(contributors) >= 3:
        split_type = "signer-independent"
        idx = np.arange(len(samples))
        gss = GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=42)
        groups = np.array([s.get("contributor_id") for s in samples])
        tr, te = next(gss.split(idx, groups=groups))
        train_s, test_s = [samples[i] for i in tr], [samples[i] for i in te]
    elif min(labels.values()) >= 2 and len(samples) >= 2 * len(labels):
        split_type = "random (signer-dependent — not a headline number)"
        y_all = [s["label"] for s in samples]
        train_s, test_s = train_test_split(
            samples, test_size=max(len(labels), int(0.25 * len(samples))),
            stratify=y_all, random_state=42,
        )
    else:
        train_s, test_s = samples, []

    if test_s:
        Xtr, ytr, _ = build_dataset(train_s, kind, True, rng)
        Xte, yte, _ = build_dataset(test_s, kind, False, rng)
        if len(set(ytr)) >= 2 and len(Xte):
            sc = StandardScaler().fit(Xtr)
            clf = _make_clf(kind, len(Xtr)).fit(sc.transform(Xtr), ytr)
            mask = np.isin(yte, clf.classes_)
            if mask.any():
                metrics = _evaluate(clf, sc, Xte[mask], yte[mask])

    # ---- final model on all data ----
    X, y, _ = build_dataset(samples, kind, True, rng)
    if len(set(y)) < 2:
        raise TrainingError("Samples contain no usable frames with hands visible.")
    scaler = StandardScaler().fit(X)
    clf = _make_clf(kind, len(X)).fit(scaler.transform(X), y)
    train_metrics = _evaluate(clf, scaler, X, y)

    scale = np.where(scaler.scale_ < 1e-8, 1.0, scaler.scale_)
    return {
        "kind": kind,
        "features_version": F.FEATURES_VERSION,
        "input_dim": int(X.shape[1]),
        "seq_t": F.SEQ_T if kind == "dynamic" else None,
        "labels": [str(c) for c in clf.classes_],
        "metrics": {
            "split": split_type,
            "eval": metrics,
            "train_accuracy": train_metrics["accuracy"],
            "n_samples": len(samples),
            "n_examples": int(len(X)),
            "n_signers": len(contributors),
            "per_label_samples": dict(labels),
        },
        "weights": {
            "mean": scaler.mean_.round(6).tolist(),
            "scale": scale.round(6).tolist(),
            "layers": [
                {"W": W.round(6).tolist(), "b": b.round(6).tolist()}
                for W, b in zip(clf.coefs_, clf.intercepts_)
            ],
            "hidden_activation": "relu",
            "out_activation": clf.out_activation_,  # 'softmax' or 'logistic' (binary)
        },
    }
