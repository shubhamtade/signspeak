"""Feature shapes, parity fixture and trainer tests (no DB / network needed)."""
import json
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.ml import features as F  # noqa: E402
from app.ml.trainer import TrainingError, train  # noqa: E402
from synthetic import dynamic_sample, static_sample  # noqa: E402

FIXTURE = Path(__file__).resolve().parents[2] / "docs" / "fixtures" / "features_fixture.json"


def make_fixture():
    rng = np.random.default_rng(7)
    frames = static_sample(3, rng, 3, two_hands=True) + dynamic_sample(5, rng, 9)
    frames[1]["p"] = None
    frames[4]["l"] = None
    return {
        "features_version": F.FEATURES_VERSION,
        "static_input": frames[0],
        "static_input_nopose": frames[1],
        "static_expected": F.static_features(frames[0]),
        "static_nopose_expected": F.static_features(frames[1]),
        "dynamic_input": frames[3:],
        "dynamic_expected": F.dynamic_features(frames[3:]),
    }


def test_dims():
    rng = np.random.default_rng(0)
    assert len(F.static_features(static_sample(1, rng, 1, True)[0])) == F.STATIC_DIM
    assert len(F.static_features({"l": None, "r": None, "p": None})) == F.STATIC_DIM
    assert len(F.dynamic_features(dynamic_sample(1, rng, 23))) == F.DYNAMIC_DIM
    assert len(F.dynamic_features(dynamic_sample(1, rng, 1))) == F.DYNAMIC_DIM


def test_parity_fixture():
    """Writes the shared fixture if missing; frontend features.test.js must reproduce it."""
    fx = make_fixture()
    if not FIXTURE.exists():
        FIXTURE.parent.mkdir(parents=True, exist_ok=True)
        FIXTURE.write_text(json.dumps(fx))
    saved = json.loads(FIXTURE.read_text())
    np.testing.assert_allclose(F.static_features(saved["static_input"]), saved["static_expected"], atol=1e-4)
    np.testing.assert_allclose(F.static_features(saved["static_input_nopose"]), saved["static_nopose_expected"], atol=1e-4)
    np.testing.assert_allclose(F.dynamic_features(saved["dynamic_input"]), saved["dynamic_expected"], atol=1e-4)


def test_scale_invariance():
    rng = np.random.default_rng(1)
    fr = static_sample(2, rng, 1)[0]
    big = {"r": [[0.4 + (p[0] - 0.4) * 2, 0.55 + (p[1] - 0.55) * 2, p[2] * 2] for p in fr["r"]], "l": None, "p": fr["p"]}
    np.testing.assert_allclose(F.static_features(fr)[:63], F.static_features(big)[:63], atol=1e-6)


def _samples(kind, n_labels=3, signers=3, reps=4):
    rng = np.random.default_rng(42)
    out = []
    for s in range(signers):
        for li in range(n_labels):
            for _ in range(reps):
                frames = static_sample(li, rng) if kind == "static" else dynamic_sample(li, rng)
                out.append({"label": f"L{li}", "contributor_id": f"c{s}", "frames": frames, "status": "pending"})
    return out


@pytest.mark.parametrize("kind", ["static", "dynamic"])
def test_train_signer_independent(kind):
    res = train(_samples(kind), kind)
    assert res["labels"] == ["L0", "L1", "L2"]
    assert res["metrics"]["split"] == "signer-independent"
    assert res["metrics"]["eval"]["accuracy"] >= 0.9
    W = res["weights"]["layers"]
    assert len(W[0]["W"]) == res["input_dim"]


def test_binary_model_exports_logistic():
    res = train(_samples("static", n_labels=2, signers=1), "static")
    assert res["weights"]["out_activation"] == "logistic"


def test_needs_two_labels():
    with pytest.raises(TrainingError):
        train(_samples("static", n_labels=1), "static")


def test_rejected_samples_ignored():
    s = _samples("static", n_labels=2, signers=1)
    for x in s:
        if x["label"] == "L1":
            x["status"] = "rejected"
    with pytest.raises(TrainingError):
        train(s, "static")
