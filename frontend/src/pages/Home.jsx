import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity, ArrowRight, Bot, BrainCircuit, Camera, CheckCircle2, Circle, Database, Hand, HandHeart,
  MessagesSquare, RefreshCw, ServerCrash, ShieldCheck, Sparkles, Target, Type, Users,
} from 'lucide-react'
import { Alert, Badge, Button, Card, CountUp, Reveal, Ring, Skeleton } from '../components/ui'
import { useSettings } from '../context/SettingsContext'
import { api } from '../lib/api'

const MODES = [
  { to: '/spell', icon: Type, title: 'Fingerspell', text: 'Spell names and words letter by letter (A–Z, 0–9). Hold a letter ~0.5 s to add it.', tint: 'from-sky-500 to-brand-600' },
  { to: '/signs', icon: Hand, title: 'Word signs', text: 'Sign a word, pause, and it appears in the sentence. Low confidence shows 3 choices.', tint: 'from-violet-500 to-indigo-600' },
  { to: '/talk', icon: MessagesSquare, title: 'Conversation', text: 'Split screen: signer’s text on one side, hearing person types or speaks the reply.', tint: 'from-emerald-500 to-teal-600' },
  { to: '/practice', icon: Target, title: 'Practice', text: 'Get a target letter or word, sign it, and see instant feedback and your streak.', tint: 'from-amber-500 to-orange-600' },
  { to: '/assistant', icon: Bot, title: 'AI assistant', text: 'Ask how to sign a word or how to use the app. Remembers your progress.', tint: 'from-fuchsia-500 to-pink-600' },
]

const safe = (p) => api.get(p).then((d) => ({ ok: true, d })).catch(() => ({ ok: false, d: null }))

function useDashboard() {
  const [state, setState] = useState({ loading: true, offline: false, data: null })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let alive = true
    setState((s) => ({ ...s, loading: true }))
    Promise.all([safe('/health'), safe('/stats'), safe('/models/latest'), safe('/practice/stats'), safe('/conversations'), safe('/memories')])
      .then(([health, stats, models, practice, convs, mems]) => {
        if (!alive) return
        setState({
          loading: false,
          offline: !health.ok && !stats.ok,
          data: { health: health.d, stats: stats.d, models: models.d, practice: practice.d, convs: convs.d, mems: mems.d },
        })
      })
    return () => { alive = false }
  }, [tick])
  return [state, () => setTick((n) => n + 1)]
}

const len = (x) => (Array.isArray(x) ? x.length : Array.isArray(x?.items) ? x.items.length : 0)

function StatTile({ icon: Icon, label, value, sub, color, loading, delay, decimals = 0, suffix = '' }) {
  return (
    <Reveal delay={delay}>
      <Card className="lift h-full">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-slate-600">{label}</span>
          <span className={`rounded-lg p-2 ${color}`}><Icon className="h-4 w-4" aria-hidden /></span>
        </div>
        {loading ? <Skeleton className="mt-3 h-9 w-20" /> : (
          <div className="mt-2 text-3xl font-bold tabular-nums tracking-tight text-slate-900">
            {value == null ? '—' : <CountUp value={value} decimals={decimals} suffix={suffix} />}
          </div>
        )}
        {loading ? <Skeleton className="mt-2 h-4 w-28" /> : <p className="mt-1 text-xs text-slate-500">{sub}</p>}
      </Card>
    </Reveal>
  )
}

function LabelBars({ rows }) {
  if (!rows.length) return <p className="text-sm text-slate-500">No samples recorded yet. Head to Contribute &amp; train to add some.</p>
  const max = Math.max(...rows.map((r) => r.n), 1)
  return (
    <ul className="space-y-1.5" aria-label="Samples per label">
      {rows.map((r, i) => (
        <li key={`${r.kind}-${r.label}`} className="flex items-center gap-3 text-sm">
          <span className="w-20 shrink-0 truncate font-medium text-slate-700" title={r.label}>{r.label}</span>
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div className={`anim-grow-x h-full rounded-full ${r.kind === 'dynamic' ? 'bg-violet-500' : 'bg-brand-500'}`}
              style={{ width: `${(r.n / max) * 100}%`, '--d': `${i * 40}ms` }} />
          </div>
          <span className="w-8 text-right tabular-nums text-slate-600">{r.n}</span>
        </li>
      ))}
    </ul>
  )
}

function Checklist({ items }) {
  const done = items.filter((i) => i.done).length
  return (
    <Card className="h-full">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Getting started</h2>
        <Badge tone={done === items.length ? 'green' : 'blue'}>{done}/{items.length}</Badge>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={done} aria-label="Getting started progress">
        <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-emerald-500 transition-all duration-700" style={{ width: `${(done / items.length) * 100}%` }} />
      </div>
      <ol className="mt-4 space-y-2">
        {items.map((it) => (
          <li key={it.label}>
            <Link to={it.to} className="group flex items-center gap-3 rounded-xl px-2 py-1.5 text-sm transition hover:bg-slate-50">
              {it.done
                ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-label="Done" />
                : <Circle className="h-5 w-5 shrink-0 text-slate-300" aria-label="To do" />}
              <span className={it.done ? 'text-slate-500 line-through' : 'font-medium text-slate-800'}>{it.label}</span>
              <ArrowRight className="ml-auto h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" aria-hidden />
            </Link>
          </li>
        ))}
      </ol>
    </Card>
  )
}

export default function Home() {
  const { settings, update } = useSettings()
  const [{ loading, offline, data }, reload] = useDashboard()
  const s = data?.stats
  const models = data?.models
  const staticM = models?.static
  const dynM = models?.dynamic
  const accOf = (m) => m?.metrics?.eval?.accuracy
  const bestAcc = [accOf(staticM), accOf(dynM)].filter((a) => typeof a === 'number')
  const modelCount = (staticM ? 1 : 0) + (dynM ? 1 : 0)
  const practice = data?.practice
  const perLabel = [...(s?.per_label || [])].sort((a, b) => b.n - a.n).slice(0, 10)

  const checklist = [
    { label: 'Set up your camera', to: '/setup', done: !!(settings.setupDone || settings.cameraId) },
    { label: 'Record some samples', to: '/contribute', done: (s?.total_samples || 0) > 0 },
    { label: 'Train a model', to: '/contribute', done: modelCount > 0 },
    { label: 'Practise a sign', to: '/practice', done: (practice?.total || 0) > 0 },
  ]

  return (
    <div className="space-y-6">
      <section className="aurora overflow-hidden rounded-3xl p-8 text-white shadow-xl sm:p-10">
        <Reveal>
          <p className="text-sm font-medium uppercase tracking-wider text-white/75">Indian Sign Language · in your browser</p>
          <h1 className="mt-2 max-w-2xl text-3xl font-bold leading-tight sm:text-4xl">
            <span className="anim-wave" aria-hidden>🤟</span> Sign in front of your webcam. SignSpeak shows it as text and speech.
          </h1>
        </Reveal>
        <Reveal delay={120}>
          <p className="mt-3 max-w-2xl text-white/90">
            Hand and body landmarks are tracked on your device with MediaPipe; small models trained on landmarks
            recognise ISL fingerspelling and common word signs in real time.
          </p>
        </Reveal>
        <Reveal delay={220} className="mt-6 flex flex-wrap gap-3">
          <Link to="/setup"><Button size="lg" className="!bg-white !text-brand-700 hover:!bg-brand-50"><Camera className="h-5 w-5" />Allow camera &amp; set up</Button></Link>
          <Link to="/contribute"><Button size="lg" variant="secondary" className="!bg-white/15 !text-white ring-white/40 hover:!bg-white/25"><HandHeart className="h-5 w-5" />Record &amp; train</Button></Link>
        </Reveal>
        <Reveal delay={300} className="mt-6 flex items-center gap-3 text-sm">
          <span className="text-white/80">Interface language:</span>
          {[['en', 'English'], ['hi', 'हिन्दी']].map(([k, l]) => (
            <button key={k} aria-pressed={settings.uiLang === k} onClick={() => update({ uiLang: k, ttsLang: k === 'hi' ? 'hi-IN' : 'en-IN' })}
              className={`rounded-full px-3 py-1 transition ${settings.uiLang === k ? 'bg-white text-brand-700' : 'bg-white/15 hover:bg-white/25'}`}>{l}</button>
          ))}
        </Reveal>
      </section>

      <Reveal delay={100}>
        <Alert tone="warn">
          <strong>What SignSpeak is — and isn’t.</strong> Sign languages are full languages with their own grammar,
          facial expressions and use of space. SignSpeak v1 recognises <em>isolated signs and fingerspelling</em> for short,
          simple messages and learning. It is <strong>not</strong> an interpreter and must not be used for medical, legal or
          emergency communication. Regional ISL variants may not be recognised.
        </Alert>
      </Reveal>

      {offline && (
        <Reveal>
          <Card className="flex flex-wrap items-center gap-4 !bg-slate-50">
            <ServerCrash className="h-8 w-8 text-slate-400" aria-hidden />
            <div className="flex-1">
              <h2 className="font-semibold">Backend is offline</h2>
              <p className="text-sm text-slate-600">Live stats are unavailable. Recognition still works with cached models; start the API on port 8010 to see your progress here.</p>
            </div>
            <Button variant="secondary" onClick={reload}><RefreshCw className="h-4 w-4" />Retry</Button>
          </Card>
        </Reveal>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile icon={Database} label="Samples" value={s?.total_samples} sub={s ? `${s.pending_review ?? 0} pending review` : 'No data'} color="bg-brand-50 text-brand-600" loading={loading} delay={0} />
        <StatTile icon={Users} label="Contributors" value={s?.contributors} sub="Signer-independent eval needs 3+" color="bg-violet-50 text-violet-600" loading={loading} delay={60} />
        <StatTile icon={BrainCircuit} label="Models trained" value={offline ? null : modelCount} sub={bestAcc.length ? `Best accuracy ${(Math.max(...bestAcc) * 100).toFixed(0)}%` : 'None yet'} color="bg-emerald-50 text-emerald-600" loading={loading} delay={120} />
        <StatTile icon={Activity} label="Practice accuracy" value={practice ? (practice.accuracy || 0) * 100 : null} decimals={0} suffix="%" sub={practice ? `${practice.correct ?? 0} of ${practice.total ?? 0} correct` : 'No attempts'} color="bg-amber-50 text-amber-600" loading={loading} delay={180} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Reveal delay={100} className="lg:col-span-2">
          <Card className="h-full">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Samples per label</h2>
              <div className="flex gap-3 text-xs text-slate-500">
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-brand-500" />Static</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-violet-500" />Dynamic</span>
              </div>
            </div>
            {loading ? <div className="space-y-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-4 w-full" />)}</div> : <LabelBars rows={perLabel} />}
          </Card>
        </Reveal>
        <Reveal delay={160}>{loading ? <Card className="h-full"><Skeleton className="h-40 w-full" /></Card> : <Checklist items={checklist} />}</Reveal>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Reveal delay={100}>
          <Card className="h-full">
            <h2 className="text-lg font-semibold">Practice accuracy</h2>
            <div className="mt-3 flex items-center gap-4">
              {loading ? <Skeleton className="h-24 w-24 !rounded-full" /> : (
                <Ring value={practice?.accuracy || 0} color="#10b981" label={`Practice accuracy ${Math.round((practice?.accuracy || 0) * 100)} percent`}>
                  <span className="text-xl font-bold tabular-nums">{Math.round((practice?.accuracy || 0) * 100)}%</span>
                </Ring>
              )}
              <p className="text-sm text-slate-600">{practice?.total ? `${practice.correct} of ${practice.total} attempts correct.` : 'Practise a few signs to see your accuracy.'}</p>
            </div>
          </Card>
        </Reveal>
        <Reveal delay={160}>
          <Card className="h-full">
            <h2 className="text-lg font-semibold">Models</h2>
            {loading ? <Skeleton className="mt-3 h-20 w-full" /> : (
              <ul className="mt-3 space-y-3 text-sm">
                {[['Static (letters)', staticM], ['Dynamic (words)', dynM]].map(([name, m]) => (
                  <li key={name} className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-slate-800">{name}</div>
                      <div className="text-xs text-slate-500">{m ? `${m.labels?.length ?? 0} labels · ${m.metrics?.n_samples ?? '?'} samples · ${m.metrics?.n_signers ?? '?'} signers` : 'Not trained yet'}</div>
                    </div>
                    {m ? <Badge tone="green">{typeof accOf(m) === 'number' ? `${(accOf(m) * 100).toFixed(0)}%` : 'ready'}</Badge> : <Badge>none</Badge>}
                  </li>
                ))}
                {(staticM || dynM) && <li className="text-xs text-slate-500">Accuracy is on the {(staticM || dynM).metrics?.split || 'evaluation'} split.</li>}
              </ul>
            )}
          </Card>
        </Reveal>
        <Reveal delay={220}>
          <Card className="h-full">
            <h2 className="text-lg font-semibold">System</h2>
            {loading ? <Skeleton className="mt-3 h-20 w-full" /> : (
              <ul className="mt-3 space-y-2 text-sm text-slate-700">
                <li className="flex items-center justify-between">Database
                  <Badge tone={data?.health?.mongo === 'ok' ? 'green' : 'red'}>{data?.health ? (data.health.mongo === 'ok' ? 'connected' : 'error') : 'offline'}</Badge></li>
                <li className="flex items-center justify-between gap-2">AI model
                  <span className="truncate text-xs text-slate-500" title={data?.health?.llm_model}>{data?.health ? `${data.health.llm_provider} · ${data.health.llm_model}` : '—'}</span></li>
                <li className="flex items-center justify-between">Conversations <span className="font-semibold tabular-nums">{len(data?.convs)}</span></li>
                <li className="flex items-center justify-between">Memories <span className="font-semibold tabular-nums">{len(data?.mems)}</span></li>
              </ul>
            )}
          </Card>
        </Reveal>
      </div>

      <section aria-labelledby="modes-h">
        <h2 id="modes-h" className="mb-3 flex items-center gap-2 text-lg font-semibold"><Sparkles className="h-5 w-5 text-brand-600" aria-hidden />Choose a mode</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MODES.map(({ to, icon: Icon, title, text, tint }, i) => (
            <Reveal key={to} delay={i * 70}>
              <Link to={to} className="group block h-full rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2">
                <Card className="lift h-full">
                  <div className={`mb-3 inline-flex rounded-xl bg-gradient-to-br ${tint} p-3 text-white shadow-sm transition group-hover:scale-110`}><Icon className="h-6 w-6" aria-hidden /></div>
                  <h3 className="text-lg font-semibold">{title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{text}</p>
                  <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand-600">Open <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" aria-hidden /></span>
                </Card>
              </Link>
            </Reveal>
          ))}
          <Reveal delay={350}>
            <Card className="h-full">
              <ShieldCheck className="mb-2 h-6 w-6 text-brand-600" aria-hidden />
              <h3 className="text-lg font-semibold">Privacy by design</h3>
              <p className="mt-1 text-sm text-slate-600">Video is processed in the browser and never uploaded. Contributions store landmark numbers only, with consent and a delete button.</p>
            </Card>
          </Reveal>
        </div>
      </section>
    </div>
  )
}
