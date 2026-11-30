"""Synthetic landmark data for tests (NOT real signs — only exercises the pipeline)."""
import math

import numpy as np

POSE = [[0.5, 0.25, 0], [0.62, 0.45, 0], [0.38, 0.45, 0], [0.7, 0.65, 0], [0.3, 0.65, 0], [0.68, 0.5, 0], [0.32, 0.5, 0]]


def hand(seed: int, cx: float, cy: float, rng, noise=0.004):
    """A 21-point hand whose finger extension pattern depends on `seed` (one pattern per label)."""
    pat = np.random.default_rng(seed).uniform(0.2, 1.0, 5)
    pts = [[cx, cy, 0.0]]
    for f in range(5):
        ang = math.radians(-60 + f * 30)
        for j in range(1, 5):
            r = 0.025 * j * (pat[f] if j > 1 else 1)
            pts.append([cx + r * math.sin(ang), cy - r * math.cos(ang), -0.01 * j])
    return [[p[0] + rng.normal(0, noise), p[1] + rng.normal(0, noise), p[2]] for p in pts]


def static_sample(label_idx: int, rng, n_frames=10, two_hands=False):
    return [
        {"r": hand(label_idx, 0.4, 0.55, rng),
         "l": hand(label_idx + 100, 0.6, 0.55, rng) if two_hands else None,
         "p": POSE}
        for _ in range(n_frames)
    ]


def dynamic_sample(label_idx: int, rng, n_frames=30):
    """Wrist follows a label-specific trajectory."""
    a = np.random.default_rng(label_idx).uniform(-1, 1, 2)
    frames = []
    for t in range(n_frames):
        s = t / max(1, n_frames - 1)
        cx = 0.45 + 0.12 * a[0] * math.sin(2 * math.pi * s)
        cy = 0.55 + 0.12 * a[1] * s
        frames.append({"r": hand(label_idx, cx, cy, rng), "l": None, "p": POSE})
    return frames
