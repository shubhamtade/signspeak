import { useState } from 'react'
import CameraView from '../components/CameraView'
import { ModelStatus, SentenceBar, StateBadge, TopKChooser } from '../components/Recognition'
import { Alert, Card, PageHeader, Toggle } from '../components/ui'
import { useSettings } from '../context/SettingsContext'
import { useModel } from '../hooks/useModels'
import { useWordRecognizer } from '../hooks/useRecognizer'
import { useSentence } from '../hooks/useSentence'
import { useSpeak } from '../hooks/useSpeech'
import { DEMO_GESTURES } from '../ml/sentence'
import { HINDI } from '../ml/vocabulary'

export default function Signs() {
  const { settings, thresholds } = useSettings()
  const { model, status } = useModel('dynamic')
  const [forceDemo, setForceDemo] = useState(false)
  const demo = forceDemo || !model
  const s = useSentence()
  const speak = useSpeak()
  const [choices, setChoices] = useState(null)
  const [notice, setNotice] = useState(null)
  const [lastLatency, setLastLatency] = useState(null)

  const rec = useWordRecognizer({
    model,
    thresholds,
    demo,
    onResult: (r) => {
      setLastLatency(r.latencyMs ?? null)
      if (r.action === 'add') {
        s.add(r.word)
        setChoices(null)
        setNotice(null)
        if (settings.autoSpeak) speak(r.word)
      } else if (r.action === 'suggest') {
        setChoices(r.options)
        setNotice(null)
      } else {
        setNotice('Not sure, please sign again')
        setTimeout(() => setNotice(null), 1500)
      }
    },
  })

  return (
    <div>
      <PageHeader title="Word signs" subtitle="Sign a word, then pause or lower your hands. The word is added to your sentence." />
      <div className="mb-4 space-y-2">
        <ModelStatus status={status} model={model} kind="dynamic" demo />
        {model && <Toggle label="Use built-in demo gestures instead of the ISL model" checked={forceDemo} onChange={setForceDemo} />}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <CameraView onFrame={rec.handleFrame}>
          <StateBadge state={rec.state} />
          {notice && <div className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-4 py-2 text-white">{notice}</div>}
        </CameraView>
        <div className="space-y-4">
          {demo ? (
            <Card>
              <h2 className="mb-2 font-semibold">Demo gestures</h2>
              <p className="mb-3 text-xs text-slate-500">Built-in MediaPipe gestures — <strong>not ISL</strong>. Train an ISL word model on the Contribute page.</p>
              <ul className="grid grid-cols-2 gap-1 text-sm">
                {Object.entries(DEMO_GESTURES).map(([g, w]) => (
                  <li key={g} className="rounded-lg bg-slate-50 px-2 py-1"><span className="text-slate-500">{g.replace('_', ' ')}</span> → <b>{w}</b></li>
                ))}
              </ul>
            </Card>
          ) : (
            <Card>
              <h2 className="mb-2 font-semibold">Vocabulary ({model.labels.length})</h2>
              <div className="flex max-h-60 flex-wrap gap-1 overflow-auto">
                {model.labels.filter((l) => l !== 'nothing').map((l) => (
                  <span key={l} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs" title={HINDI[l] || ''}>{l}{HINDI[l] ? ` · ${HINDI[l]}` : ''}</span>
                ))}
              </div>
            </Card>
          )}
          {settings.debug && lastLatency != null && <Card className="font-mono text-xs">classify latency: {lastLatency} ms</Card>}
          {s.history.length > 0 && (
            <Card>
              <h2 className="mb-2 font-semibold">This session</h2>
              <ul className="max-h-48 space-y-1 overflow-auto text-sm text-slate-600">
                {s.history.map((h, i) => <li key={i} className="cursor-pointer hover:text-brand-600" onClick={() => speak(h)}>{h}</li>)}
              </ul>
            </Card>
          )}
        </div>
      </div>
      <div className="mt-6 space-y-3">
        <TopKChooser options={choices} onPick={(w) => { s.add(w); setChoices(null) }} onDismiss={() => setChoices(null)} />
        {s.error && <Alert tone="error">AI rewrite failed: {s.error}</Alert>}
        <SentenceBar words={s.words} sentence={s.sentence} onRemove={s.remove} onClear={s.clear} onSpeak={s.say}
          onCopy={s.copy} onRewrite={s.rewrite} rewriting={s.rewriting}>
          {s.rewritten && (
            <p className="mt-2 text-sm text-white/60">
              AI rewrite of ISL glosses <span className="font-mono">{s.words.join(' ').toUpperCase()}</span> — check it before speaking.{' '}
              <button className="underline" onClick={() => s.setRewritten(null)}>Undo</button>
            </p>
          )}
          {!s.rewritten && s.words.length > 1 && (
            <p className="mt-2 text-xs text-white/50">Shown in ISL word order. Use “Make English (AI)” to rewrite, then confirm.</p>
          )}
        </SentenceBar>
      </div>
    </div>
  )
}
