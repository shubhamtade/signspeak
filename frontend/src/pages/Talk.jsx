import { useState } from 'react'
import { FlipVertical2, Mic, MicOff, Send } from 'lucide-react'
import CameraView from '../components/CameraView'
import { SentenceBar, StateBadge, TopKChooser } from '../components/Recognition'
import { Badge, Button, PageHeader, inputCls } from '../components/ui'
import { useSettings } from '../context/SettingsContext'
import { useModel } from '../hooks/useModels'
import { useSpellRecognizer, useWordRecognizer } from '../hooks/useRecognizer'
import { useSentence } from '../hooks/useSentence'
import { useSpeechToText } from '../hooks/useSpeech'

export default function Talk() {
  const { settings, thresholds } = useSettings()
  const words = useModel('dynamic')
  const letters = useModel('static')
  const [mode, setMode] = useState('signs')
  const s = useSentence()
  const [choices, setChoices] = useState(null)
  const [reply, setReply] = useState('')
  const [shown, setShown] = useState([])
  const [flip, setFlip] = useState(false)
  const stt = useSpeechToText(settings.ttsLang)

  const wordRec = useWordRecognizer({
    model: words.model, thresholds, demo: !words.model,
    onResult: (r) => {
      if (r.action === 'add') { s.add(r.word); setChoices(null) }
      else if (r.action === 'suggest') setChoices(r.options)
    },
  })
  const spellRec = useSpellRecognizer({ model: letters.model, thresholds, onLetter: (l) => s.add(l, { repeat: true }) })
  const onFrame = mode === 'signs' ? wordRec.handleFrame : spellRec.handleFrame

  const sendReply = (text) => {
    const t = (text ?? reply).trim()
    if (!t) return
    setShown((h) => [t, ...h].slice(0, 10))
    setReply('')
  }

  return (
    <div>
      <PageHeader title="Conversation" subtitle="Left: the signer. Right: the hearing person types or speaks a reply, shown large." />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3" aria-label="Signer side">
          <div className="flex items-center gap-2">
            <Badge tone="blue">Signer</Badge>
            {['signs', 'spell'].map((m) => (
              <Button key={m} size="sm" variant={mode === m ? 'primary' : 'secondary'} onClick={() => setMode(m)}>
                {m === 'signs' ? 'Word signs' : 'Fingerspell'}
              </Button>
            ))}
            {mode === 'signs' && !words.model && <span className="text-xs text-amber-700">demo gestures</span>}
            {mode === 'spell' && !letters.model && <span className="text-xs text-amber-700">no letter model yet</span>}
          </div>
          <CameraView onFrame={onFrame} compact>
            {mode === 'signs' && <StateBadge state={wordRec.state} />}
            {mode === 'spell' && spellRec.current && spellRec.current.label !== 'nothing' && (
              <div className="absolute right-3 top-3 rounded-xl bg-black/60 px-3 py-1 text-2xl font-bold text-white">{spellRec.current.label}</div>
            )}
          </CameraView>
          <TopKChooser options={choices} onPick={(w) => { s.add(w); setChoices(null) }} onDismiss={() => setChoices(null)} />
          <SentenceBar words={s.words} sentence={mode === 'spell' ? s.words.join('') : s.sentence} onRemove={s.remove}
            onClear={s.clear} onSpeak={s.say} onCopy={s.copy} />
        </section>

        <section className="flex flex-col gap-3" aria-label="Hearing person side">
          <div className="flex items-center justify-between">
            <Badge tone="green">Hearing person</Badge>
            <Button size="sm" variant="secondary" onClick={() => setFlip(!flip)}><FlipVertical2 className="h-4 w-4" />Flip for signer</Button>
          </div>
          <div className={`flex min-h-[280px] flex-1 flex-col justify-center rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 transition-transform ${flip ? 'rotate-180' : ''}`}>
            <p className="text-4xl font-bold leading-tight text-slate-900 sm:text-5xl" aria-live="polite">
              {stt.interim || shown[0] || <span className="text-slate-300">Reply appears here in large text…</span>}
            </p>
            {shown.slice(1, 4).map((h, i) => <p key={i} className="mt-3 text-lg text-slate-400">{h}</p>)}
          </div>
          <div className="flex gap-2">
            <input className={inputCls} value={reply} onChange={(e) => setReply(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && sendReply()} placeholder="Type a reply and press Enter…" aria-label="Reply" />
            <Button onClick={() => sendReply()} aria-label="Show reply"><Send className="h-4 w-4" /></Button>
            {stt.supported && (
              <Button variant={stt.listening ? 'danger' : 'secondary'} aria-label={stt.listening ? 'Stop listening' : 'Speak reply'}
                onClick={() => (stt.listening ? stt.stop() : stt.start((t) => sendReply(t)))}>
                {stt.listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </Button>
            )}
          </div>
          {!stt.supported && <p className="text-xs text-slate-500">Speech-to-text isn’t supported in this browser (use Chrome or Edge). Typing works everywhere.</p>}
        </section>
      </div>
    </div>
  )
}
