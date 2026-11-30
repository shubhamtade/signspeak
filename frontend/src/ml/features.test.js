// Parity with backend/app/ml/features.py via the shared fixture (tolerance 1e-4).
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { dynamicFeatures, staticFeatures, mirrorFrame, DYNAMIC_DIM, STATIC_DIM } from './features.js'
import { LetterCommitter, decideWord } from './smoothing.js'
import { Segmenter } from './segmenter.js'
import { addWord, formatSentence } from './sentence.js'

const here = dirname(fileURLToPath(import.meta.url))
const fx = JSON.parse(readFileSync(resolve(here, '../../../docs/fixtures/features_fixture.json'), 'utf8'))

const close = (a, b) => {
  expect(a.length).toBe(b.length)
  a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThan(1e-4))
}

describe('feature parity with Python', () => {
  it('static', () => close(staticFeatures(fx.static_input), fx.static_expected))
  it('static without pose', () => close(staticFeatures(fx.static_input_nopose), fx.static_nopose_expected))
  it('dynamic', () => close(dynamicFeatures(fx.dynamic_input), fx.dynamic_expected))
  it('dims', () => {
    expect(staticFeatures({ l: null, r: null, p: null }).length).toBe(STATIC_DIM)
    expect(dynamicFeatures([]).length).toBe(DYNAMIC_DIM)
  })
  it('mirror twice is identity', () => {
    const f = fx.static_input
    const m = mirrorFrame(mirrorFrame(f))
    close(m.r.flat(), f.r.flat())
  })
})

describe('letter committer', () => {
  const labels = ['A', 'B', 'nothing']
  it('commits after hold time and needs release for repeat', () => {
    const c = new LetterCommitter({ threshold: 0.8, holdMs: 500 })
    let committed = []
    for (let t = 0; t <= 1500; t += 50) {
      const r = c.update([0.95, 0.03, 0.02], labels, t, 0)
      if (r.committed) committed.push(r.committed)
    }
    expect(committed).toEqual(['A']) // held A only commits once
    c.update(null, labels, 1600, 0) // hand drops = release
    c.history = []
    for (let t = 1650; t <= 2400; t += 50) {
      const r = c.update([0.95, 0.03, 0.02], labels, t, 0)
      if (r.committed) committed.push(r.committed)
    }
    expect(committed).toEqual(['A', 'A'])
  })
})

describe('word decisions + sentence', () => {
  it('confidence policy', () => {
    expect(decideWord([{ label: 'water', p: 0.9 }]).action).toBe('add')
    expect(decideWord([{ label: 'water', p: 0.6 }, { label: 'food', p: 0.3 }]).action).toBe('suggest')
    expect(decideWord([{ label: 'nothing', p: 0.9 }]).action).toBe('ignore')
    expect(decideWord([{ label: 'water', p: 0.3 }]).action).toBe('ignore')
  })
  it('sentence rules', () => {
    let w = addWord([], 'where')
    w = addWord(w, 'toilet')
    w = addWord(w, 'toilet')
    expect(w).toEqual(['where', 'toilet'])
    expect(formatSentence(w)).toBe('Where toilet?')
    expect(formatSentence(['i', 'hungry'])).toBe('I hungry.')
  })
})

describe('segmenter', () => {
  const pose = [[0.5, 0.25, 0], [0.62, 0.45, 0], [0.38, 0.45, 0], [0.7, 0.65, 0], [0.3, 0.65, 0], [0.68, 0.5, 0], [0.32, 0.5, 0]]
  const hand = (x, y) => Array.from({ length: 21 }, (_, i) => [x + i * 0.002, y - i * 0.003, 0])
  it('emits one segment for move-then-pause', () => {
    const s = new Segmenter()
    const segs = []
    for (let i = 0; i < 10; i++) s.push({ l: null, r: null, p: pose })
    for (let i = 0; i < 25; i++) {
      const r = s.push({ l: null, r: hand(0.4 + 0.03 * Math.sin(i), 0.5 + 0.02 * i), p: pose })
      if (r.segment) segs.push(r.segment)
    }
    for (let i = 0; i < 15; i++) {
      const r = s.push({ l: null, r: hand(0.4, 0.6), p: pose })
      if (r.segment) segs.push(r.segment)
    }
    expect(segs.length).toBe(1)
    expect(segs[0].length).toBeGreaterThanOrEqual(10)
  })
})
