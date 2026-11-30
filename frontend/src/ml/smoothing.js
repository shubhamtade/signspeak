// Fingerspelling decision logic (doc section 7):
//  - moving average of the last N probability vectors
//  - commit when the same class is >= threshold for >= holdMs and the hand is still
//  - a repeated letter needs a release (other class / no hand / movement) in between

export class LetterCommitter {
  constructor({ window = 8, threshold = 0.8, holdMs = 500, stillness = 0.08 } = {}) {
    this.window = window
    this.threshold = threshold
    this.holdMs = holdMs
    this.stillness = stillness
    this.reset()
  }

  reset() {
    this.history = []
    this.candidate = null
    this.since = 0
    this.lastCommitted = null
    this.released = true
  }

  /**
   * @param {number[]|null} probs  model output or null when no hand
   * @param {string[]} labels
   * @param {number} t  ms timestamp
   * @param {number} motion  hand motion energy (body-normalised)
   * @returns {{smoothed: {label:string,p:number}|null, progress:number, committed:string|null}}
   */
  update(probs, labels, t, motion = 0) {
    if (!probs) {
      this.history = []
      this.candidate = null
      this.released = true
      return { smoothed: null, progress: 0, committed: null }
    }
    this.history.push(probs)
    if (this.history.length > this.window) this.history.shift()
    const avg = probs.map((_, i) => this.history.reduce((s, h) => s + h[i], 0) / this.history.length)
    let best = 0
    for (let i = 1; i < avg.length; i++) if (avg[i] > avg[best]) best = i
    const label = labels[best]
    const p = avg[best]
    const smoothed = { label, p }

    if (label === 'nothing' || p < this.threshold || motion > this.stillness) {
      if (label !== this.lastCommitted || label === 'nothing') this.released = true
      if (motion > this.stillness * 2) this.released = true
      this.candidate = null
      return { smoothed, progress: 0, committed: null }
    }
    if (label !== this.lastCommitted) this.released = true
    if (this.candidate !== label) {
      this.candidate = label
      this.since = t
    }
    const progress = Math.min(1, (t - this.since) / this.holdMs)
    if (progress >= 1 && this.released) {
      this.lastCommitted = label
      this.released = false
      this.candidate = null
      return { smoothed, progress: 1, committed: label }
    }
    return { smoothed, progress: this.released ? progress : 0, committed: null }
  }
}

/** Confidence policy for word signs (doc section 7). */
export function decideWord(top, { auto = 0.75, suggest = 0.45 } = {}) {
  if (!top.length) return { action: 'ignore' }
  const [first] = top
  if (first.label === 'nothing' || first.p < suggest) return { action: 'ignore' }
  if (first.p >= auto) return { action: 'add', word: first.label }
  return { action: 'suggest', options: top.filter((o) => o.label !== 'nothing') }
}

export const THRESHOLD_PRESETS = {
  fast: { letter: 0.7, holdMs: 350, auto: 0.65, suggest: 0.4 },
  balanced: { letter: 0.8, holdMs: 500, auto: 0.75, suggest: 0.45 },
  careful: { letter: 0.9, holdMs: 750, auto: 0.85, suggest: 0.55 },
}
