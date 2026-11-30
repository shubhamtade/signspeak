import { useCallback, useMemo, useState } from 'react'
import { addWord, formatSentence } from '../ml/sentence'
import { useSpeak, vibrate } from './useSpeech'
import { useSettings } from '../context/SettingsContext'
import { api } from '../lib/api'

/** Sentence builder state shared by Signs and Talk. Session-only history (last 20). */
export function useSentence() {
  const { settings } = useSettings()
  const speak = useSpeak()
  const [words, setWords] = useState([])
  const [rewritten, setRewritten] = useState(null)
  const [rewriting, setRewriting] = useState(false)
  const [error, setError] = useState(null)
  const [history, setHistory] = useState([])

  const sentence = useMemo(() => rewritten || formatSentence(words), [words, rewritten])

  const add = useCallback((w, { repeat = false } = {}) => {
    setRewritten(null)
    setWords((ws) => (repeat ? [...ws, w] : addWord(ws, w)))
    vibrate()
  }, [])

  const remove = useCallback((i) => {
    setRewritten(null)
    setWords((ws) => ws.filter((_, j) => j !== i))
  }, [])

  const clear = useCallback(() => {
    if (sentence) setHistory((h) => [sentence, ...h].slice(0, 20))
    setWords([])
    setRewritten(null)
  }, [sentence])

  const say = useCallback(() => {
    speak(sentence)
    if (sentence) setHistory((h) => (h[0] === sentence ? h : [sentence, ...h].slice(0, 20)))
  }, [speak, sentence])

  const copy = useCallback(() => navigator.clipboard?.writeText(sentence), [sentence])

  // Phase-3 feature: LLM turns ISL glosses into an English sentence; user confirms.
  const rewrite = useCallback(async () => {
    setRewriting(true)
    setError(null)
    try {
      const lang = settings.ttsLang.startsWith('hi') ? 'hi' : 'en'
      const r = await api.post('/llm/gloss', { glosses: words, language: lang })
      setRewritten(r.sentence)
    } catch (e) {
      setError(e.message)
    } finally {
      setRewriting(false)
    }
  }, [words, settings.ttsLang])

  return { words, sentence, rewritten, add, remove, clear, say, copy, rewrite, rewriting, error, history, setRewritten }
}
