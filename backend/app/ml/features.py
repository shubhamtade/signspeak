"""SignSpeak feature pipeline (features_version "f1").

THIS FILE MUST STAY IN SYNC WITH frontend/src/ml/features.js.
Parity is checked by backend/tests/test_features.py + frontend/src/ml/features.test.js
using the shared fixture docs/fixtures/features_fixture.json.

Frame format (already canonicalised for handedness by the browser):
    {"l": [[x,y,z]*21] | None,   # signer's left hand
     "r": [[x,y,z]*21] | None,   # signer's right / dominant hand
     "p": [[x,y,z]*7]  | None}   # upper-body pose: nose, L/R shoulder, L/R elbow, L/R wrist
Coordinates are MediaPipe normalised image coordinates.
"""
from __future__ import annotations

import math

import numpy as np

FEATURES_VERSION = "f1"
TIPS = [4, 8, 12, 16, 20]
TIP_PAIRS = [(a, b) for i, a in enumerate(TIPS) for b in TIPS[i + 1 :]]  # 10 pairs
STATIC_DIM = 2 * (63 + 10 + 1) + 3  # 151
FRAME_DIM = 2 * (3 + 63 + 1)  # 134
SEQ_T = 16
DYNAMIC_DIM = SEQ_T * FRAME_DIM + (SEQ_T - 1) * 6  # 2234
EPS = 1e-6


def _dist(a, b) -> float:
    return math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)


def hand_local(hand) -> list[float]:
    """Wrist-centred, hand-size-scaled 21x3 coordinates (flattened, 63 values)."""
    w = hand[0]
    s = _dist(hand[0], hand[9]) or EPS
    out = []
    for p in hand:
        out.extend([(p[0] - w[0]) / s, (p[1] - w[1]) / s, (p[2] - w[2]) / s])
    return out


def tip_distances(local: list[float]) -> list[float]:
    out = []
    for a, b in TIP_PAIRS:
        pa = local[a * 3 : a * 3 + 3]
        pb = local[b * 3 : b * 3 + 3]
        out.append(_dist(pa, pb))
    return out


def body_frame(pose):
    """Return (centre, scale) from shoulders; fallback when pose is missing."""
    if pose:
        ls, rs = pose[1], pose[2]
        c = [(ls[0] + rs[0]) / 2, (ls[1] + rs[1]) / 2, (ls[2] + rs[2]) / 2]
        sw = _dist(ls, rs)
        if sw > EPS:
            return c, sw
    return [0.5, 0.6, 0.0], 0.25


def static_features(frame: dict) -> list[float]:
    feats: list[float] = []
    for key in ("l", "r"):
        hand = frame.get(key)
        if hand:
            local = hand_local(hand)
            feats.extend(local)
            feats.extend(tip_distances(local))
            feats.append(1.0)
        else:
            feats.extend([0.0] * 74)
    l, r = frame.get("l"), frame.get("r")
    if l and r:
        _, sw = body_frame(frame.get("p"))
        feats.extend([(r[0][i] - l[0][i]) / sw for i in range(3)])
    else:
        feats.extend([0.0, 0.0, 0.0])
    return feats


def frame_features(frame: dict) -> list[float]:
    c, sw = body_frame(frame.get("p"))
    feats: list[float] = []
    for key in ("l", "r"):
        hand = frame.get(key)
        if hand:
            w = hand[0]
            feats.extend([(w[i] - c[i]) / sw for i in range(3)])
            feats.extend(hand_local(hand))
            feats.append(1.0)
        else:
            feats.extend([0.0] * 67)
    return feats


def resample(rows: list[list[float]], T: int = SEQ_T) -> list[list[float]]:
    n = len(rows)
    if n == 0:
        return [[0.0] * FRAME_DIM for _ in range(T)]
    if n == 1:
        return [list(rows[0]) for _ in range(T)]
    out = []
    for i in range(T):
        t = i * (n - 1) / (T - 1)
        i0 = int(math.floor(t))
        i1 = min(i0 + 1, n - 1)
        a = t - i0
        r0, r1 = rows[i0], rows[i1]
        out.append([r0[j] * (1 - a) + r1[j] * a for j in range(len(r0))])
    return out


def dynamic_features(frames: list[dict]) -> list[float]:
    rows = resample([frame_features(f) for f in frames])
    feats: list[float] = []
    for row in rows:
        feats.extend(row)
    # wrist velocities: left wrist body pos = row[0:3], right wrist = row[67:70]
    for i in range(1, len(rows)):
        prev, cur = rows[i - 1], rows[i]
        for j in (0, 1, 2, 67, 68, 69):
            feats.append(cur[j] - prev[j])
    return feats


# ---------- augmentation (training only) ----------

def augment_frame(frame: dict, rng: np.random.Generator) -> dict:
    """Small 2D rotation (+-15 deg) around each wrist + jitter. Pose shifted slightly."""
    ang = math.radians(rng.uniform(-15, 15))
    ca, sa = math.cos(ang), math.sin(ang)
    scale = rng.uniform(0.9, 1.1)
    out: dict = {}
    for key in ("l", "r"):
        hand = frame.get(key)
        if not hand:
            out[key] = None
            continue
        w = hand[0]
        new = []
        for p in hand:
            dx, dy = (p[0] - w[0]) * scale, (p[1] - w[1]) * scale
            new.append(
                [
                    w[0] + dx * ca - dy * sa + rng.normal(0, 0.002),
                    w[1] + dx * sa + dy * ca + rng.normal(0, 0.002),
                    p[2] * scale + rng.normal(0, 0.002),
                ]
            )
        out[key] = new
    pose = frame.get("p")
    if pose:
        sx, sy = rng.normal(0, 0.01), rng.normal(0, 0.01)
        out["p"] = [[p[0] + sx, p[1] + sy, p[2]] for p in pose]
    else:
        out["p"] = None
    return out


def time_warp(frames: list[dict], rng: np.random.Generator) -> list[dict]:
    """Speed +-20% and random frame drops."""
    n = len(frames)
    if n < 4:
        return frames
    factor = rng.uniform(0.8, 1.2)
    m = max(4, int(round(n * factor)))
    idx = np.linspace(0, n - 1, m).round().astype(int)
    keep = [i for i in idx if rng.random() > 0.1]
    return [frames[i] for i in (keep or idx)]
