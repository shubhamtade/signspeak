// Recognition hooks used by Spell, Signs, Talk and Practice.
import { useCallback, useEffect, useRef, useState } from 'react'
import { staticFeatures, dynamicFeatures } from '../ml/features'
import { LetterCommitter, decideWord } from '../ml/smoothing'
import { Segmenter, handMotion } from '../ml/segmenter'
import { DEMO_GESTURES } from '../ml/sentence'

/** Fingerspelling: Model A every 2nd frame, smoothing, hold-to-commit. */
export function useSpellRecognizer({ model, thresholds, onLetter }) {
  const committer = useRef(new LetterCommitter())
  const prev = useRef(null)
  const tick = useRef(0)
  const onLetterRef = useRef(onLetter)
  onLetterRef.current = onLetter
  const [view, setView] = useState({ current: null, progress: 0, top: [] })

  useEffect(() => {
    committer.current.threshold = thresholds.letter
    committer.current.holdMs = thresholds.holdMs
  }, [thresholds])

  const handleFrame = useCallback(
    ({ frame, t }) => {
      const motion = handMotion(prev.current, frame).energy
      prev.current = frame
      if (!model) return
      if (tick.current++ % 2) return
      const hasHand = frame.l || frame.r
      const probs = hasHand ? model.predict(staticFeatures(frame)) : null
      const res = committer.current.update(probs, model.labels, t, motion)
      if (res.committed) onLetterRef.current?.(res.committed)
      setView({
        current: res.smoothed,
        progress: res.progress,
        top: probs ? model.topK(probs, 3) : [],
      })
    },
    [model],
  )
  const reset = useCallback(() => committer.current.reset(), [])
  return { ...view, handleFrame, reset }
}

/** Word signs: segmenter + Model B, or built-in demo gestures when no model. */
export function useWordRecognizer({ model, thresholds, demo, onResult }) {
  const seg = useRef(new Segmenter())
  const onResultRef = useRef(onResult)
  onResultRef.current = onResult
  const [state, setState] = useState('idle')
  const lastState = useRef('idle')
  const demoRef = useRef({ label: null, since: 0, released: true })
  const windowRef = useRef([])
  const lastWindowRun = useRef(0)

  const classify = useCallback(
    (frames) => {
      if (!model) return
      const t0 = performance.now()
      const probs = model.predict(dynamicFeatures(frames))
      const top = model.topK(probs, 3)
      const decision = decideWord(top, thresholds)
      onResultRef.current?.({ ...decision, top, latencyMs: Math.round(performance.now() - t0) })
    },
    [model, thresholds],
  )

  const handleFrame = useCallback(
    ({ frame, gestures, t }) => {
      if (demo || !model) {
        // demo: built-in MediaPipe gestures, hold 600 ms to add
        const g = gestures?.[0]?.[0]
        const word = g && g.score > 0.65 ? DEMO_GESTURES[g.categoryName] : null
        const d = demoRef.current
        let st = 'idle'
        if (!word) {
          d.label = null
          d.released = true
        } else if (word !== d.label) {
          d.label = word
          d.since = t
          st = 'signing'
        } else if (d.released && t - d.since > 600) {
          d.released = false
          st = 'thinking'
          onResultRef.current?.({ action: 'add', word, top: [{ label: word, p: g.score }], demo: true })
        } else st = d.released ? 'signing' : 'idle'
        if (st !== lastState.current) setState((lastState.current = st))
        return
      }
      const { state: s, segment } = seg.current.push(frame)
      // sliding-window backup every ~0.5 s for signers who do not pause clearly
      windowRef.current.push(frame)
      if (windowRef.current.length > 45) windowRef.current.shift()
      let st = s === 'signing' ? 'signing' : 'idle'
      if (segment) {
        st = 'thinking'
        classify(segment)
        lastWindowRun.current = t
      } else if (s === 'signing' && seg.current.frames.length > 60 && t - lastWindowRun.current > 500) {
        lastWindowRun.current = t
        const probs = model.predict(dynamicFeatures(windowRef.current.slice(-32)))
        const top = model.topK(probs, 3)
        if (top[0].label !== 'nothing' && top[0].p >= thresholds.auto + 0.1) {
          onResultRef.current?.({ action: 'add', word: top[0].label, top, window: true })
          seg.current.reset()
        }
      }
      if (st !== lastState.current) setState((lastState.current = st))
    },
    [model, demo, thresholds, classify],
  )

  return { state, handleFrame, reset: () => seg.current.reset() }
}
