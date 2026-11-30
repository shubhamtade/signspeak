import { Link } from 'react-router-dom'
import { Copy, Eraser, Sparkles, Volume2, X } from 'lucide-react'
import { Alert, Badge, Button } from './ui'

export function ConfidenceRing({ value = 0, progress = 0, label }) {
  const r = 44
  const c = 2 * Math.PI * r
  return (
    <div className="relative h-28 w-28" aria-label={label ? `Current letter ${label}, ${Math.round(value * 100)}%` : 'No letter'}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="8" className="stroke-slate-200" />
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="8" strokeLinecap="round"
          className="stroke-brand-500 transition-all duration-100"
          strokeDasharray={c} strokeDashoffset={c * (1 - progress)} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-bold text-slate-900">{label && label !== 'nothing' ? label : '–'}</span>
        <span className="text-xs text-slate-500">{label ? `${Math.round(value * 100)}%` : ''}</span>
      </div>
    </div>
  )
}

export function StateBadge({ state }) {
  const map = {
    idle: ['Ready', 'bg-slate-700'],
    signing: ['Signing…', 'bg-amber-500'],
    thinking: ['Thinking…', 'bg-brand-600'],
  }
  const [text, cls] = map[state] || map.idle
  return (
    <div className={`absolute right-3 top-3 flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium text-white shadow ${cls}`} role="status">
      <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
      {text}
    </div>
  )
}

export function SentenceBar({ words, sentence, onRemove, onClear, onSpeak, onCopy, onRewrite, rewriting, children }) {
  return (
    <div className="rounded-2xl bg-slate-900 p-4 text-white shadow-lg">
      <div className="min-h-[3.5rem] text-[28px] font-semibold leading-snug sm:text-[34px]" aria-live="polite">
        {sentence || <span className="text-white/40">Your sentence appears here…</span>}
      </div>
      {words?.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {words.map((w, i) => (
            <button key={i} onClick={() => onRemove?.(i)}
              className="group inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-sm hover:bg-red-500/80"
              aria-label={`Remove ${w}`}>
              {w}
              <X className="h-3 w-3 opacity-60 group-hover:opacity-100" />
            </button>
          ))}
        </div>
      )}
      {children}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={onSpeak} disabled={!sentence}><Volume2 className="h-4 w-4" />Speak</Button>
        {onRewrite && (
          <Button variant="secondary" onClick={onRewrite} loading={rewriting} disabled={!words?.length}>
            <Sparkles className="h-4 w-4" />Make English (AI)
          </Button>
        )}
        <Button variant="secondary" onClick={onCopy} disabled={!sentence}><Copy className="h-4 w-4" />Copy</Button>
        <Button variant="secondary" onClick={onClear} disabled={!sentence}><Eraser className="h-4 w-4" />Clear</Button>
      </div>
    </div>
  )
}

export function TopKChooser({ options, onPick, onDismiss }) {
  if (!options?.length) return null
  return (
    <div className="rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
      <p className="mb-2 text-sm font-medium text-amber-900">Not fully sure — tap the right word (or sign again):</p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o.label} onClick={() => onPick(o.label)}
            className="rounded-xl bg-white px-4 py-2 text-lg font-semibold text-slate-900 shadow-sm ring-1 ring-amber-300 hover:bg-amber-100">
            {o.label} <span className="text-xs font-normal text-slate-500">{Math.round(o.p * 100)}%</span>
          </button>
        ))}
        <button onClick={onDismiss} className="px-3 text-sm text-amber-800 underline">none of these</button>
      </div>
    </div>
  )
}

export function ModelStatus({ status, model, kind, demo }) {
  if (status === 'loading' && !model) return <Badge>Loading model…</Badge>
  if (!model) {
    return (
      <Alert tone="warn">
        No {kind === 'static' ? 'fingerspelling' : 'word-sign'} model trained yet.{' '}
        {demo ? 'Using built-in demo gestures (not ISL) so you can try the flow. ' : ''}
        <Link to="/contribute" className="font-semibold underline">Record samples and train one →</Link>
      </Alert>
    )
  }
  const acc = model.metrics?.eval?.accuracy
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
      <Badge tone="green">{model.name}</Badge>
      <span>{model.labels.length} classes</span>
      {acc != null && <span>· eval accuracy {Math.round(acc * 100)}% ({model.metrics.eval?.n_eval} examples, {model.metrics.split})</span>}
      {status === 'offline' && <Badge tone="amber">offline (cached)</Badge>}
    </div>
  )
}
