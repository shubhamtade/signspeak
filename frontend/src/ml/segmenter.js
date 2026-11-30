// Word-sign segmentation state machine (doc section 7).
//   idle     -> hands not visible / resting low with low motion
//   signing  -> hands raised and motion above threshold for >= startFrames
//   end      -> motion below threshold for >= endFrames, or hands drop to rest
//   classify -> emitted segment (frames) goes to the word model

import { bodyFrame } from './features.js'

/** Motion energy + whether hands are raised, from two consecutive frames. */
export function handMotion(prev, cur) {
  const [c, sw] = bodyFrame(cur.p)
  let energy = 0
  let raised = false
  let present = false
  for (const key of ['l', 'r']) {
    const h = cur[key]
    if (!h) continue
    present = true
    // wrist above the "rest line" (a bit below shoulder height => chest)
    if ((h[0][1] - c[1]) / sw < 1.6) raised = true
    const ph = prev?.[key]
    if (ph) {
      for (const i of [0, 4, 8, 12, 20]) {
        energy += Math.hypot(h[i][0] - ph[i][0], h[i][1] - ph[i][1]) / sw
      }
    }
  }
  return { energy: energy / 5, raised, present }
}

export class Segmenter {
  constructor({ motionThreshold = 0.025, startFrames = 5, endFrames = 8, minFrames = 10, maxFrames = 90 } = {}) {
    Object.assign(this, { motionThreshold, startFrames, endFrames, minFrames, maxFrames })
    this.reset()
  }

  reset() {
    this.state = 'idle'
    this.prev = null
    this.active = 0
    this.still = 0
    this.frames = []
    this.pre = [] // short pre-roll so the start of the sign is kept
  }

  /** @returns {{state:string, energy:number, segment: object[]|null}} */
  push(frame) {
    const { energy, raised, present } = handMotion(this.prev, frame)
    this.prev = frame
    const moving = present && raised && energy > this.motionThreshold
    let segment = null

    if (this.state === 'idle') {
      this.pre.push(frame)
      if (this.pre.length > this.startFrames + 2) this.pre.shift()
      this.active = moving ? this.active + 1 : 0
      if (this.active >= this.startFrames) {
        this.state = 'signing'
        this.frames = [...this.pre]
        this.still = 0
      }
    } else if (this.state === 'signing') {
      this.frames.push(frame)
      this.still = moving ? 0 : this.still + 1
      const dropped = !present || !raised
      if (this.still >= this.endFrames || (dropped && this.still >= 3) || this.frames.length >= this.maxFrames) {
        const usable = this.frames.slice(0, this.frames.length - Math.min(this.still, this.endFrames) + 2)
        if (usable.length >= this.minFrames) segment = usable
        this.state = 'idle'
        this.frames = []
        this.pre = []
        this.active = 0
      }
    }
    return { state: this.state, energy, segment }
  }
}
