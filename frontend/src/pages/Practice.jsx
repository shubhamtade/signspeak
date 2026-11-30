import { useEffect, useMemo, useRef, useState } from 'react'
import { Bot, Flame, Play, RotateCcw, SkipForward } from 'lucide-react'
import CameraView from '../components/CameraView'
import { ModelStatus } from '../components/Recognition'
import { Alert, Badge, Button, Card, PageHeader } from '../components/ui'
import { useSettings } from '../context/SettingsContext'
import { useModel } from '../hooks/useModels'
import { useSpellRecognizer, useWordRecognizer } from '../hooks/useRecognizer'
import { api } from '../lib/api'
import { DIGITS, HINDI, LETTERS, WORD_CATEGORIES } from '../ml/vocabulary'

const SETS = {
  Letters: { kind: 'static', items: LETTERS },
  Digits: { kind: 'static', items: DIGITS },
  ...Object.fromEntries(Object.entries(WORD_CATEGORIES).map(([k, v]) => [k, { kind: 'dynamic', items: v }])),
}
const ATTEMPT_MS = 6000

export default function Practice() {
  const { thresholds } = useSettings()
  const letters = useModel('static')
  const words = useModel('dynamic')
  const [setName, setSetName] = useState('Letters')
  const set = SETS[setName]
  const m = set.kind === 'static' ? letters : words
  const available = useMemo(
    () => (m.model ? set.items.filter((x) => m.model.labels.includes(set.kind === 'static' ? x : x.toLowerCase())) : []),
    [m.model, set],
  )
  const [target, setTarget] = useState(null)
  const [phase, setPhase] = useState('idle') // idle | countdown | go | result
  const [count, setCount] = useState(3)
  const [result, setResult] = useState(null)
  const [score, setScore] = useState({ ok: 0, total: 0, streak: 0, best: 0 })
  const [stats, setStats] = useState(null)
  const [help, setHelp] = useState(null)
  const [helpLoading, setHelpLoading] = useState(false)
  const started = useRef(0)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const best = useRef(null)
  const phaseRef = useRef(phase)
  phaseRef.current = phase

  const loadStats = () => api.get('/practice/stats').then(setStats).catch(() => {})
  useEffect(() => { loadStats() }, [])

  const pick = () => available[Math.floor(Math.random() * available.length)]
  useEffect(() => { setTarget(available.length ? pick() : null); setPhase('idle') }, [setName, available.length]) // eslint-disable-line

  const finish = (correct, predicted) => {
    if (phaseRef.current !== 'go') return
    phaseRef.current = 'result'
    clearTimeout(timer.current)
    setPhase('result')
    setResult({ correct, predicted })
    setScore((s) => {
      const streak = correct ? s.streak + 1 : 0
      return { ok: s.ok + (correct ? 1 : 0), total: s.total + 1, streak, best: Math.max(s.best, streak) }
    })
    api.post('/practice', { set: setName, target, correct, predicted, time_ms: Math.round(performance.now() - started.current) })
      .then(loadStats).catch(() => {})
  }

  const norm = (x) => (set.kind === 'static' ? x : x?.toLowerCase())
  const spell = useSpellRecognizer({
    model: set.kind === 'static' ? letters.model : null, thresholds,
    onLetter: (l) => { best.current = l; if (phaseRef.current === 'go' && l === target) finish(true, l) },
  })
  const word = useWordRecognizer({
    model: set.kind === 'dynamic' ? words.model : null, thresholds, demo: false,
    onResult: (r) => {
      const top = r.top?.[0]?.label
      best.current = top
      if (phaseRef.current === 'go' && r.top?.some((o, i) => o.label === norm(target) && (i === 0 || r.action === 'suggest'))) finish(true, top)
    },
  })

  const start = () => {
    setResult(null)
    setHelp(null)
    best.current = null
    setPhase('countdown')
    setCount(3)
    let c = 3
    const id = setInterval(() => {
      c -= 1
      setCount(c)
      if (c === 0) {
        clearInterval(id)
        spell.reset(); word.reset()
        started.current = performance.now()
        setPhase('go')
        clearTimeout(timer.current)
        timer.current = setTimeout(() => finish(false, best.current), ATTEMPT_MS)
      }
    }, 800)
  }

  const next = () => { setTarget(pick()); setPhase('idle'); setResult(null); setHelp(null) }

  const askHow = async () => {
    setHelpLoading(true)
    try {
      const r = await api.post('/chat/quick', { content: `How do I sign "${target}" in Indian Sign Language${set.kind === 'static' ? ' fingerspelling' : ''}? Describe handshape, position and movement in 3-5 short steps.` })
      setHelp(r.reply)
    } catch (e) {
      setHelp(`Could not reach the AI assistant: ${e.message}`)
    } finally {
      setHelpLoading(false)
    }
  }

  const onFrame = (f) => {
    if (phaseRef.current !== 'go') return
    if (set.kind === 'static') spell.handleFrame(f)
    else word.handleFrame(f)
  }

  const perTarget = stats?.per_target?.find((p) => p.target === target)
  return (
    <div>
      <PageHeader title="Practice" subtitle="Pick a set, see the target, and sign it when the countdown ends." />
      <div className="mb-4 flex flex-wrap gap-2">
        {Object.keys(SETS).map((k) => (
          <Button key={k} size="sm" variant={k === setName ? 'primary' : 'secondary'} onClick={() => setSetName(k)}>{k}</Button>
        ))}
      </div>
      <div className="mb-4"><ModelStatus status={m.status} model={m.model} kind={set.kind} /></div>
      {m.model && !available.length && (
        <Alert tone="warn" className="mb-4">The current model doesn’t know any signs in “{setName}”. Record and train them on the Contribute page.</Alert>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <CameraView onFrame={onFrame}>
          {phase === 'countdown' && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-8xl font-bold text-white">{count}</div>
          )}
          {phase === 'go' && <div className="absolute left-3 top-3 rounded-full bg-emerald-600 px-4 py-1 font-semibold text-white">Your turn — sign “{target}”</div>}
          {phase === 'result' && result && (
            <div className={`absolute inset-x-0 bottom-0 p-4 text-center text-2xl font-bold text-white ${result.correct ? 'bg-emerald-600/90' : 'bg-red-600/90'}`}>
              {result.correct ? '✓ Correct!' : `Try again${result.predicted && result.predicted !== 'nothing' ? ` — looked like “${result.predicted}”` : ''}`}
            </div>
          )}
        </CameraView>
        <div className="space-y-4">
          <Card className="text-center">
            <div className="text-sm text-slate-500">Target</div>
            <div className="my-2 text-6xl font-bold text-slate-900">{target ?? '—'}</div>
            {target && HINDI[norm(target)] && <div className="text-lg text-slate-500">{HINDI[norm(target)]}</div>}
            {perTarget && <div className="mt-1 text-xs text-slate-500">your record: {perTarget.correct}/{perTarget.attempts}</div>}
            <div className="mt-4 flex justify-center gap-2">
              {phase === 'result'
                ? <><Button onClick={start}><RotateCcw className="h-4 w-4" />Retry</Button><Button variant="secondary" onClick={next}><SkipForward className="h-4 w-4" />Next</Button></>
                : <Button onClick={start} disabled={!target || phase !== 'idle'}><Play className="h-4 w-4" />Your turn</Button>}
            </div>
            <Button variant="ghost" size="sm" className="mt-3" onClick={askHow} loading={helpLoading} disabled={!target}>
              <Bot className="h-4 w-4" />How do I sign this?
            </Button>
            {help && <p className="mt-2 whitespace-pre-wrap rounded-xl bg-violet-50 p-3 text-left text-sm text-violet-900">{help}</p>}
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div><div className="text-sm text-slate-500">Session score</div><div className="text-2xl font-bold">{score.ok}/{score.total}</div></div>
              <div className="text-right"><div className="flex items-center gap-1 text-sm text-slate-500"><Flame className="h-4 w-4 text-orange-500" />Streak</div><div className="text-2xl font-bold">{score.streak} <span className="text-sm font-normal text-slate-400">best {score.best}</span></div></div>
            </div>
            {stats?.total > 0 && <div className="mt-3 text-sm text-slate-600">All-time: {stats.correct}/{stats.total} correct ({Math.round(stats.accuracy * 100)}%)</div>}
          </Card>
          {stats?.per_target?.length > 0 && (
            <Card>
              <div className="mb-2 text-sm font-medium">Progress per sign</div>
              <div className="flex flex-wrap gap-1">
                {stats.per_target.map((p) => (
                  <Badge key={p.target} tone={p.correct / p.attempts >= 0.8 ? 'green' : p.correct / p.attempts >= 0.5 ? 'amber' : 'red'}>
                    {p.target} {p.correct}/{p.attempts}
                  </Badge>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
