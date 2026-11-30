import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Brain, Check, CircleDot, RefreshCw, Trash2, Upload, X } from 'lucide-react'
import CameraView from '../components/CameraView'
import SkeletonPlayer from '../components/SkeletonPlayer'
import { Alert, Badge, Button, Card, Field, PageHeader, Toggle, inputCls } from '../components/ui'
import { useSettings } from '../context/SettingsContext'
import { useModel } from '../hooks/useModels'
import { api } from '../lib/api'
import { loadRaw, remove, save } from '../lib/storage'
import { compactFrame, dynamicFeatures, staticFeatures } from '../ml/features'
import { FINGERSPELL_LABELS, WORD_CATEGORIES } from '../ml/vocabulary'

const CKEY = 'signspeak.contributor'
const PKEY = 'signspeak.pendingSamples'
const DURATION = { static: 1500, dynamic: 2500 }

export default function Contribute() {
  const [contributor, setContributor] = useState(() => loadRaw(CKEY))
  const [tab, setTab] = useState('record')
  return (
    <div>
      <PageHeader
        title="Contribute & train"
        subtitle="Record signs as landmark sequences (never video), then train the recognition models on your data."
        actions={contributor && <Badge tone="blue">Contributor {contributor.contributor_id}</Badge>}
      />
      {!contributor ? (
        <Consent onDone={(c) => { save(CKEY, c); setContributor(c) }} />
      ) : (
        <>
          <div className="mb-5 flex flex-wrap gap-2">
            {[['record', 'Record'], ['train', 'Train & models'], ['review', 'Review queue'], ['stats', 'Dataset'], ['me', 'My data']].map(([k, l]) => (
              <Button key={k} size="sm" variant={tab === k ? 'primary' : 'secondary'} onClick={() => setTab(k)}>{l}</Button>
            ))}
          </div>
          {tab === 'record' && <Recorder contributor={contributor} />}
          {tab === 'train' && <Train />}
          {tab === 'review' && <Review />}
          {tab === 'stats' && <Stats />}
          {tab === 'me' && <MyData contributor={contributor} onDeleted={() => { remove(CKEY); setContributor(null) }} />}
        </>
      )}
    </div>
  )
}

function Consent({ onDone }) {
  const { settings } = useSettings()
  const [f, setF] = useState({ a: false, b: false, c: false, age_group: 'adult', guardian: false, deaf: '', video: false })
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const ok = f.a && f.b && f.c && (f.age_group !== 'under18' || f.guardian)
  const submit = async () => {
    setBusy(true)
    setErr(null)
    try {
      const r = await api.post('/contributors', {
        consent_version: 'v1', consent_video: f.video, handedness: settings.dominantHand, age_group: f.age_group,
        guardian_consent: f.guardian, deaf_signer: f.deaf === '' ? null : f.deaf === 'yes',
      })
      onDone(r)
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }
  const box = (k, text) => (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" className="mt-1 h-4 w-4" checked={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} />
      <span>{text}</span>
    </label>
  )
  return (
    <Card className="max-w-2xl space-y-4">
      <h2 className="text-lg font-semibold">Consent (v1)</h2>
      <div className="space-y-2 text-sm text-slate-600">
        <p><b>What is recorded:</b> only the numeric positions of your hand and upper-body joints (landmarks), the sign label, your handedness and device info. <b>No video or images</b> are stored.</p>
        <p><b>How it is used:</b> to train and test SignSpeak’s sign recognition models.</p>
        <p><b>Your rights:</b> you get an anonymous contributor ID (no name stored). You can delete all your samples at any time from “My data”.</p>
      </div>
      {box('a', 'I understand that only landmarks (not video) are stored.')}
      {box('b', 'I agree my samples may be used to train and evaluate SignSpeak models.')}
      {box('c', 'I know I can withdraw and delete my data at any time.')}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Age group">
          <select className={inputCls} value={f.age_group} onChange={(e) => setF({ ...f, age_group: e.target.value })}>
            <option value="adult">18 or older</option>
            <option value="under18">Under 18</option>
          </select>
        </Field>
        <Field label="Are you a Deaf ISL signer? (optional)">
          <select className={inputCls} value={f.deaf} onChange={(e) => setF({ ...f, deaf: e.target.value })}>
            <option value="">Prefer not to say</option><option value="yes">Yes</option><option value="no">No (learner / interpreter)</option>
          </select>
        </Field>
      </div>
      {f.age_group === 'under18' && box('guardian', 'A parent/guardian has given consent (required under the DPDP Act 2023).')}
      {err && <Alert tone="error">{err}</Alert>}
      <Button onClick={submit} disabled={!ok} loading={busy}>I agree — create my contributor ID</Button>
    </Card>
  )
}

function Recorder({ contributor }) {
  const { settings } = useSettings()
  const [kind, setKind] = useState('static')
  const [label, setLabel] = useState('A')
  const [custom, setCustom] = useState('')
  const [reps, setReps] = useState(5)
  const [done, setDone] = useState(0)
  const [phase, setPhase] = useState('idle') // idle | countdown | recording | review
  const [count, setCount] = useState(3)
  const [take, setTake] = useState(null)
  const [autoAccept, setAutoAccept] = useState(false)
  const [msg, setMsg] = useState(null)
  const [pending, setPending] = useState(() => loadRaw(PKEY, []))
  const framesRef = useRef([])
  const phaseRef = useRef('idle')
  const fpsRef = useRef({ n: 0, t0: 0 })
  const { model } = useModel(kind)

  const labels = useMemo(
    () => (kind === 'static' ? [...FINGERSPELL_LABELS, 'nothing'] : [...Object.values(WORD_CATEGORIES).flat(), 'nothing']),
    [kind],
  )
  const finalLabel = (custom.trim() || label).trim()

  const setP = (p) => { phaseRef.current = p; setPhase(p) }

  const onFrame = useCallback(({ frame }) => {
    if (phaseRef.current === 'recording') {
      framesRef.current.push(compactFrame(frame))
      fpsRef.current.n++
    }
  }, [])

  const upload = async (samples) => {
    try {
      await api.post('/samples', { samples })
      return true
    } catch (e) {
      const q = [...loadRaw(PKEY, []), ...samples]
      save(PKEY, q)
      setPending(q)
      setMsg({ tone: 'warn', text: `Saved offline (${e.message}). Upload later from the queue below.` })
      return false
    }
  }

  const doneRef = useRef(0)
  const repsRef = useRef(reps)
  repsRef.current = reps
  const recordRef = useRef(null)
  const normLabel = kind === 'static' && finalLabel.length === 1 ? finalLabel.toUpperCase() : finalLabel.toLowerCase()

  const accept = async (t = take) => {
    if (!t) return
    const ok = await upload([t])
    if (ok) setMsg({ tone: 'success', text: `Saved “${t.label}” (${t.frames.length} frames).` })
    setTake(null)
    doneRef.current += 1
    setDone(doneRef.current)
    setP('idle')
    if (doneRef.current < repsRef.current) setTimeout(() => recordRef.current(), 600)
  }

  const startBatch = () => {
    doneRef.current = 0
    setDone(0)
    record()
  }

  const record = () => {
    setMsg(null)
    setP('countdown')
    let c = 3
    setCount(c)
    const id = setInterval(() => {
      c -= 1
      setCount(c)
      if (c > 0) return
      clearInterval(id)
      framesRef.current = []
      fpsRef.current = { n: 0, t0: performance.now() }
      setP('recording')
      setTimeout(() => {
        const frames = framesRef.current
        const secs = (performance.now() - fpsRef.current.t0) / 1000
        const withHands = frames.filter((f) => f.l || f.r).length
        let confidence = null
        if (model && frames.length && model.labels.includes(normLabel)) {
          const probs = kind === 'static'
            ? model.predict(staticFeatures(frames[Math.floor(frames.length / 2)]))
            : model.predict(dynamicFeatures(frames))
          confidence = probs[model.labels.indexOf(normLabel)]
        }
        const t = {
          contributor_id: contributor.contributor_id, kind, label: normLabel,
          handedness: settings.dominantHand, variant: 'standard', device: navigator.userAgent.slice(0, 120),
          fps: Math.round(frames.length / secs), frames, confidence,
          _quality: { withHands, total: frames.length },
        }
        if (!frames.length) {
          setMsg({ tone: 'error', text: 'No frames captured — is the camera running?' })
          setP('idle')
          return
        }
        const { _quality, ...clean } = t
        if (autoAccept && (withHands / frames.length > 0.6 || t.label === 'nothing')) {
          setTake(clean)
          accept(clean)
        } else {
          setTake({ ...clean, _quality })
          setP('review')
        }
      }, DURATION[kind])
    }, 700)
  }
  recordRef.current = record

  const flush = async () => {
    const q = loadRaw(PKEY, [])
    if (!q.length) return
    try {
      for (let i = 0; i < q.length; i += 20) await api.post('/samples', { samples: q.slice(i, i + 20) })
      save(PKEY, [])
      setPending([])
      setMsg({ tone: 'success', text: `Uploaded ${q.length} queued samples.` })
    } catch (e) {
      setMsg({ tone: 'error', text: e.message })
    }
  }

  const q = take?._quality
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        <CameraView onFrame={onFrame}>
          {phase === 'countdown' && <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-8xl font-bold text-white">{count}</div>}
          {phase === 'recording' && (
            <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-red-600 px-4 py-1 font-semibold text-white">
              <CircleDot className="h-4 w-4 animate-pulse" />Recording “{finalLabel}”
            </div>
          )}
          <div className="absolute bottom-3 left-3 rounded-xl bg-black/60 px-3 py-1 text-white">
            Sign: <b className="text-xl">{finalLabel}</b> · {done}/{reps}
          </div>
        </CameraView>
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        {pending.length > 0 && (
          <Alert tone="warn">
            {pending.length} samples waiting to upload. <button className="font-semibold underline" onClick={flush}>Upload now</button>
          </Alert>
        )}
      </div>
      <div className="space-y-4">
        {phase === 'review' && take ? (
          <Card className="space-y-3">
            <h3 className="font-semibold">Check this take: “{take.label}”</h3>
            <SkeletonPlayer frames={take.frames} />
            <p className="text-sm text-slate-600">
              {take.frames.length} frames · hands visible in {q?.withHands}/{q?.total}
              {take.confidence != null && ` · current model confidence ${Math.round(take.confidence * 100)}%`}
            </p>
            {q && q.withHands / q.total < 0.6 && take.label !== 'nothing' && <Alert tone="warn">Hands were often not visible. Consider redoing.</Alert>}
            <div className="flex gap-2">
              <Button variant="success" onClick={() => accept()}><Check className="h-4 w-4" />Accept & next</Button>
              <Button variant="secondary" onClick={() => { setTake(null); record() }}><RefreshCw className="h-4 w-4" />Redo</Button>
              <Button variant="ghost" onClick={() => { setTake(null); setP('idle') }}><X className="h-4 w-4" /></Button>
            </div>
          </Card>
        ) : (
          <Card className="space-y-3">
            <Field label="What are you recording?">
              <div className="flex gap-2">
                <Button size="sm" variant={kind === 'static' ? 'primary' : 'secondary'} onClick={() => { setKind('static'); setLabel('A'); setCustom('') }}>Fingerspelling (A–Z, 0–9)</Button>
                <Button size="sm" variant={kind === 'dynamic' ? 'primary' : 'secondary'} onClick={() => { setKind('dynamic'); setLabel('hello'); setCustom('') }}>Word signs</Button>
              </div>
            </Field>
            <Field label="Sign" hint="“nothing” = idle hands, scratching, talking, transitions (~15% of data).">
              <select className={inputCls} value={label} onChange={(e) => { setLabel(e.target.value); setDone(0) }}>
                {labels.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </Field>
            <Field label="…or a custom label">
              <input className={inputCls} value={custom} onChange={(e) => { setCustom(e.target.value); setDone(0) }} placeholder="e.g. namaste" />
            </Field>
            <Field label={`Repetitions: ${reps}`}>
              <input type="range" min="1" max="20" value={reps} onChange={(e) => setReps(+e.target.value)} className="w-full" />
            </Field>
            <Toggle label="Auto-accept good takes (faster)" checked={autoAccept} onChange={setAutoAccept} />
            <Button className="w-full" size="lg" onClick={startBatch} disabled={phase !== 'idle'}>
              <CircleDot className="h-5 w-5" />Record {reps}× “{finalLabel}”
            </Button>
            <p className="text-xs text-slate-500">
              {kind === 'static' ? 'Hold the letter steady for 1.5 s.' : 'Start from rest, sign once (2.5 s), return to rest.'} Tip: record at least 2 different signs plus
              “nothing”, then train on the next tab.
            </p>
          </Card>
        )}
      </div>
    </div>
  )
}

function Train() {
  const [models, setModels] = useState([])
  const [busy, setBusy] = useState(null)
  const [msg, setMsg] = useState(null)
  const load = () => api.get('/models').then(setModels).catch((e) => setMsg({ tone: 'error', text: e.message }))
  useEffect(() => { load() }, [])
  const train = async (kind) => {
    setBusy(kind)
    setMsg(null)
    try {
      const r = await api.post('/models/train', { kind })
      const ev = r.metrics.eval
      setMsg({
        tone: 'success',
        text: `Trained ${r.name} on ${r.metrics.n_samples} samples from ${r.metrics.n_signers} signer(s). ` +
          (ev?.accuracy != null ? `Eval accuracy ${Math.round(ev.accuracy * 100)}%, top-3 ${Math.round(ev.top3 * 100)}% (${r.metrics.split}).` : 'Not enough data for a held-out evaluation yet.') +
          ' Pages pick up the new model on next load.',
      })
      load()
    } catch (e) {
      setMsg({ tone: 'error', text: e.message })
    } finally {
      setBusy(null)
    }
  }
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        {[['static', 'Model A · Fingerspelling', 'MLP on hand-local landmarks + fingertip distances (151 features).'],
          ['dynamic', 'Model B · Word signs', 'MLP on 16 resampled frames of body-normalised landmarks + wrist velocity.']].map(([k, t, d]) => (
          <Card key={k}>
            <h3 className="font-semibold">{t}</h3>
            <p className="mb-3 text-sm text-slate-600">{d}</p>
            <Button onClick={() => train(k)} loading={busy === k} disabled={!!busy}><Brain className="h-4 w-4" />Train now</Button>
          </Card>
        ))}
      </div>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <Card>
        <h3 className="mb-3 font-semibold">Model versions</h3>
        {!models.length ? <p className="text-sm text-slate-500">No models yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-slate-500"><tr><th className="py-1">Name</th><th>Classes</th><th>Samples</th><th>Signers</th><th>Eval acc / top-3</th><th>Split</th><th /></tr></thead>
              <tbody>
                {models.map((m) => (
                  <tr key={m.id} className="border-t border-slate-100">
                    <td className="py-2 font-medium">{m.name}</td>
                    <td>{m.labels.length}</td>
                    <td>{m.metrics.n_samples}</td>
                    <td>{m.metrics.n_signers}</td>
                    <td>{m.metrics.eval?.accuracy != null ? `${Math.round(m.metrics.eval.accuracy * 100)}% / ${Math.round(m.metrics.eval.top3 * 100)}%` : '—'}</td>
                    <td className="text-xs text-slate-500">{m.metrics.split}</td>
                    <td><button aria-label="Delete model" onClick={() => api.del(`/models/${m.id}`).then(load)} className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {models[0]?.metrics?.eval?.confused_pairs?.length > 0 && (
          <p className="mt-3 text-xs text-slate-500">Most confused (latest): {models[0].metrics.eval.confused_pairs.map((c) => `${c.true}→${c.pred} (${c.count})`).join(', ')}</p>
        )}
      </Card>
    </div>
  )
}

function Review() {
  const [queue, setQueue] = useState([])
  const [relabel, setRelabel] = useState({})
  const load = () => api.get('/samples/review').then(setQueue).catch(() => {})
  useEffect(() => { load() }, [])
  const act = async (id, status) => {
    await api.patch(`/samples/${id}`, { status, label: relabel[id] || undefined })
    load()
  }
  if (!queue.length) return <Alert tone="success">Review queue is empty. Low-confidence samples and a random 10% land here for a fluent signer to check.</Alert>
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {queue.map((s) => (
        <Card key={s.id} className="space-y-2">
          <SkeletonPlayer frames={s.frames} />
          <div className="flex items-center justify-between text-sm">
            <span><b>{s.label}</b> · {s.kind} · {s.frames.length} frames</span>
            {s.confidence != null && <Badge tone="amber">{Math.round(s.confidence * 100)}%</Badge>}
          </div>
          <input className={inputCls} placeholder="Relabel (optional)" value={relabel[s.id] || ''} onChange={(e) => setRelabel({ ...relabel, [s.id]: e.target.value })} />
          <div className="flex gap-2">
            <Button size="sm" variant="success" onClick={() => act(s.id, 'accepted')}>Accept</Button>
            <Button size="sm" variant="danger" onClick={() => act(s.id, 'rejected')}>Reject</Button>
          </div>
        </Card>
      ))}
    </div>
  )
}

function Stats() {
  const [s, setS] = useState(null)
  useEffect(() => { api.get('/stats').then(setS).catch(() => {}) }, [])
  if (!s) return <p className="text-slate-500">Loading…</p>
  const byKind = (k) => s.per_label.filter((r) => r.kind === k)
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        {[['Samples', s.total_samples], ['Contributors', s.contributors], ['Pending review', s.pending_review]].map(([l, v]) => (
          <Card key={l}><div className="text-sm text-slate-500">{l}</div><div className="text-3xl font-bold">{v}</div></Card>
        ))}
      </div>
      {['static', 'dynamic'].map((k) => (
        <Card key={k}>
          <h3 className="mb-2 font-semibold">{k === 'static' ? 'Fingerspelling' : 'Word signs'} — samples per sign</h3>
          {!byKind(k).length ? <p className="text-sm text-slate-500">No samples yet.</p> : (
            <div className="flex flex-wrap gap-2">
              {byKind(k).map((r) => (
                <Badge key={r.label} tone={r.signers >= 3 ? 'green' : r.n >= 5 ? 'amber' : 'red'}>{r.label}: {r.n} ({r.signers} signer{r.signers > 1 ? 's' : ''})</Badge>
              ))}
            </div>
          )}
        </Card>
      ))}
      <p className="text-xs text-slate-500">Target: ≥ 20 signers; 10 samples × letter per signer; 5 repetitions × word per signer. Green = 3+ signers (enables signer-independent evaluation).</p>
    </div>
  )
}

function MyData({ contributor, onDeleted }) {
  const [info, setInfo] = useState(null)
  const [confirm, setConfirm] = useState(false)
  useEffect(() => { api.get(`/contributors/${contributor.contributor_id}`).then(setInfo).catch(() => {}) }, [contributor])
  const del = async () => {
    await api.del(`/contributors/${contributor.contributor_id}`)
    onDeleted()
  }
  return (
    <Card className="max-w-xl space-y-3">
      <h3 className="font-semibold">My data</h3>
      <p className="text-sm text-slate-600">Contributor ID <b>{contributor.contributor_id}</b> · {info?.n_samples ?? '…'} samples · handedness {info?.handedness}</p>
      {!confirm ? (
        <Button variant="danger" onClick={() => setConfirm(true)}><Trash2 className="h-4 w-4" />Delete all my data</Button>
      ) : (
        <div className="space-y-2">
          <Alert tone="error">This permanently deletes all your samples and your contributor ID. Models already trained keep what they learned until retrained.</Alert>
          <div className="flex gap-2">
            <Button variant="danger" onClick={del}>Yes, delete everything</Button>
            <Button variant="secondary" onClick={() => setConfirm(false)}>Cancel</Button>
          </div>
        </div>
      )}
      <p className="text-xs text-slate-500"><Upload className="inline h-3 w-3" /> Samples upload immediately; if offline they are queued in this browser.</p>
    </Card>
  )
}
