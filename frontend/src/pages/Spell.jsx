import { useEffect, useState } from 'react'
import { Delete, Eraser, Space, Volume2 } from 'lucide-react'
import CameraView from '../components/CameraView'
import { ConfidenceRing, ModelStatus } from '../components/Recognition'
import { Button, Card, PageHeader } from '../components/ui'
import { useSettings } from '../context/SettingsContext'
import { useModel } from '../hooks/useModels'
import { useSpellRecognizer } from '../hooks/useRecognizer'
import { useSpeak, vibrate } from '../hooks/useSpeech'
import { suggestWord } from '../ml/vocabulary'

export default function Spell() {
  const { thresholds } = useSettings()
  const { model, status } = useModel('static')
  const speak = useSpeak()
  const [text, setText] = useState('')
  const [flash, setFlash] = useState(null)

  const rec = useSpellRecognizer({
    model,
    thresholds,
    onLetter: (l) => {
      setText((t) => t + l)
      setFlash(l)
      vibrate()
      clearTimeout(window.__ssFlash)
      window.__ssFlash = setTimeout(() => setFlash(null), 700)
    },
  })

  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return
      if (e.key === ' ') { e.preventDefault(); setText((t) => (t.endsWith(' ') ? t : t + ' ')) }
      if (e.key === 'Backspace') setText((t) => t.slice(0, -1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const current = text.split(' ').pop()
  const suggestions = suggestWord(current)

  return (
    <div>
      <PageHeader title="Fingerspell" subtitle="Hold each letter steady for about half a second. For double letters, move or drop your hand between them." />
      <div className="mb-4"><ModelStatus status={status} model={model} kind="static" /></div>
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <CameraView onFrame={rec.handleFrame}>
          {flash && (
            <div key={text.length} className="animate-pop absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-brand-600/90 px-8 py-4 text-6xl font-bold text-white">
              {flash}
            </div>
          )}
        </CameraView>
        <div className="space-y-4">
          <Card className="flex items-center gap-5">
            <ConfidenceRing value={rec.current?.p || 0} progress={rec.progress} label={rec.current?.label} />
            <div className="text-sm">
              <div className="mb-1 font-medium text-slate-700">Top guesses</div>
              {rec.top.length ? rec.top.map((o) => (
                <div key={o.label} className="flex justify-between gap-4 text-slate-600">
                  <span className="font-semibold">{o.label}</span><span>{Math.round(o.p * 100)}%</span>
                </div>
              )) : <div className="text-slate-400">Show your hand</div>}
            </div>
          </Card>
          {suggestions.length > 0 && (
            <Card>
              <div className="mb-2 text-sm font-medium text-slate-700">Did you mean?</div>
              <div className="flex flex-wrap gap-2">
                {suggestions.map((s) => (
                  <Button key={s} size="sm" variant="secondary"
                    onClick={() => setText((t) => t.slice(0, t.length - current.length) + s + ' ')}>{s}?</Button>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
      <div className="mt-6 rounded-2xl bg-slate-900 p-4 text-white shadow-lg">
        <div className="min-h-[3.5rem] break-words font-mono text-[34px] font-semibold tracking-wider" aria-live="polite">
          {text || <span className="text-white/40">Spelled text appears here…</span>}
          <span className="animate-pulse">▌</span>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => speak(text)} disabled={!text.trim()}><Volume2 className="h-4 w-4" />Speak</Button>
          <Button variant="secondary" onClick={() => setText((t) => t + ' ')}><Space className="h-4 w-4" />Space</Button>
          <Button variant="secondary" onClick={() => setText((t) => t.slice(0, -1))}><Delete className="h-4 w-4" />Backspace</Button>
          <Button variant="secondary" onClick={() => { setText(''); rec.reset() }}><Eraser className="h-4 w-4" />Clear</Button>
        </div>
        <p className="mt-2 text-xs text-white/50">Keyboard: Space / Backspace also work.</p>
      </div>
    </div>
  )
}
