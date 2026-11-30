// SignSpeak feature pipeline (features_version "f1").
// THIS FILE MUST STAY IN SYNC WITH backend/app/ml/features.py.
// Parity: docs/fixtures/features_fixture.json is checked by both test suites.
//
// Frame format (canonicalised for handedness before it gets here):
//   { l: [[x,y,z]x21]|null, r: [[x,y,z]x21]|null, p: [[x,y,z]x7]|null }
//   p = nose, L shoulder, R shoulder, L elbow, R elbow, L wrist, R wrist

export const FEATURES_VERSION = 'f1'
const TIPS = [4, 8, 12, 16, 20]
const TIP_PAIRS = []
for (let i = 0; i < TIPS.length; i++) for (let j = i + 1; j < TIPS.length; j++) TIP_PAIRS.push([TIPS[i], TIPS[j]])
export const STATIC_DIM = 2 * (63 + 10 + 1) + 3 // 151
export const FRAME_DIM = 2 * (3 + 63 + 1) // 134
export const SEQ_T = 16
export const DYNAMIC_DIM = SEQ_T * FRAME_DIM + (SEQ_T - 1) * 6 // 2234
const EPS = 1e-6

// MediaPipe pose indices kept for the upper body
export const POSE_UPPER = [0, 11, 12, 13, 14, 15, 16]

function dist(a, b) {
  return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)
}

export function handLocal(hand) {
  const w = hand[0]
  const s = dist(hand[0], hand[9]) || EPS
  const out = []
  for (const p of hand) out.push((p[0] - w[0]) / s, (p[1] - w[1]) / s, (p[2] - w[2]) / s)
  return out
}

export function tipDistances(local) {
  return TIP_PAIRS.map(([a, b]) => dist(local.slice(a * 3, a * 3 + 3), local.slice(b * 3, b * 3 + 3)))
}

export function bodyFrame(pose) {
  if (pose) {
    const ls = pose[1], rs = pose[2]
    const c = [(ls[0] + rs[0]) / 2, (ls[1] + rs[1]) / 2, (ls[2] + rs[2]) / 2]
    const sw = dist(ls, rs)
    if (sw > EPS) return [c, sw]
  }
  return [[0.5, 0.6, 0.0], 0.25]
}

const zeros = (n) => new Array(n).fill(0)

export function staticFeatures(frame) {
  const feats = []
  for (const key of ['l', 'r']) {
    const hand = frame[key]
    if (hand) {
      const local = handLocal(hand)
      feats.push(...local, ...tipDistances(local), 1)
    } else feats.push(...zeros(74))
  }
  const { l, r } = frame
  if (l && r) {
    const [, sw] = bodyFrame(frame.p)
    feats.push((r[0][0] - l[0][0]) / sw, (r[0][1] - l[0][1]) / sw, (r[0][2] - l[0][2]) / sw)
  } else feats.push(0, 0, 0)
  return feats
}

export function frameFeatures(frame) {
  const [c, sw] = bodyFrame(frame.p)
  const feats = []
  for (const key of ['l', 'r']) {
    const hand = frame[key]
    if (hand) {
      const w = hand[0]
      feats.push((w[0] - c[0]) / sw, (w[1] - c[1]) / sw, (w[2] - c[2]) / sw)
      feats.push(...handLocal(hand), 1)
    } else feats.push(...zeros(67))
  }
  return feats
}

export function resample(rows, T = SEQ_T) {
  const n = rows.length
  if (n === 0) return Array.from({ length: T }, () => zeros(FRAME_DIM))
  if (n === 1) return Array.from({ length: T }, () => rows[0].slice())
  const out = []
  for (let i = 0; i < T; i++) {
    const t = (i * (n - 1)) / (T - 1)
    const i0 = Math.floor(t)
    const i1 = Math.min(i0 + 1, n - 1)
    const a = t - i0
    const r0 = rows[i0], r1 = rows[i1]
    out.push(r0.map((v, j) => v * (1 - a) + r1[j] * a))
  }
  return out
}

export function dynamicFeatures(frames) {
  const rows = resample(frames.map(frameFeatures))
  const feats = []
  for (const row of rows) feats.push(...row)
  for (let i = 1; i < rows.length; i++) {
    for (const j of [0, 1, 2, 67, 68, 69]) feats.push(rows[i][j] - rows[i - 1][j])
  }
  return feats
}

// ---- capture helpers (browser only) ----

/** Convert MediaPipe results into a canonical frame.
 *  MediaPipe handedness assumes a mirrored (selfie) image; we feed the raw
 *  camera image, so the label "Left" is the signer's RIGHT hand.
 *  For left-handed signers we mirror x and swap hands so the dominant hand is always "r". */
export function toFrame(gestureResult, poseResult, dominant = 'right', t = 0) {
  const frame = { l: null, r: null, p: null, t }
  const hands = gestureResult?.landmarks || []
  const handed = gestureResult?.handedness || gestureResult?.handednesses || []
  hands.forEach((lm, i) => {
    const label = handed[i]?.[0]?.categoryName
    const pts = lm.map((p) => [p.x, p.y, p.z])
    const key = label === 'Left' ? 'r' : 'l'
    if (!frame[key]) frame[key] = pts
    else frame[key === 'r' ? 'l' : 'r'] = frame[key === 'r' ? 'l' : 'r'] || pts
  })
  const pose = poseResult?.landmarks?.[0]
  if (pose) frame.p = POSE_UPPER.map((i) => [pose[i].x, pose[i].y, pose[i].z])
  if (dominant === 'left') return mirrorFrame(frame)
  return frame
}

export function mirrorFrame(frame) {
  const m = (pts) => (pts ? pts.map((p) => [1 - p[0], p[1], p[2]]) : null)
  let p = null
  if (frame.p) {
    const q = m(frame.p)
    // swap left/right pose points: [nose, LS, RS, LE, RE, LW, RW]
    p = [q[0], q[2], q[1], q[4], q[3], q[6], q[5]]
  }
  return { l: m(frame.r), r: m(frame.l), p, t: frame.t }
}

/** Round coordinates to keep upload payloads small. */
export function compactFrame(f) {
  const r = (pts) => (pts ? pts.map((p) => p.map((v) => Math.round(v * 1e5) / 1e5)) : null)
  return { l: r(f.l), r: r(f.r), p: r(f.p), t: Math.round(f.t || 0) }
}
