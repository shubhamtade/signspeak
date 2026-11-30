// Web Speech API: text-to-speech + speech-to-text (Chrome / Edge).
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSettings } from '../context/SettingsContext'

export function useVoices() {
  const [voices, setVoices] = useState([])
  useEffect(() => {
    if (!('speechSynthesis' in window)) return
    const upd = () => setVoices(window.speechSynthesis.getVoices())
    upd()
    window.speechSynthesis.addEventListener('voiceschanged', upd)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', upd)
  }, [])
  return voices
}

export function useSpeak() {
  const { settings } = useSettings()
  const voices = useVoices()
  return useCallback(
    (text) => {
      if (!text || !('speechSynthesis' in window)) return false
      window.speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(text)
      const v = voices.find((x) => x.name === settings.ttsVoice) || voices.find((x) => x.lang === settings.ttsLang)
      if (v) u.voice = v
      u.lang = v?.lang || settings.ttsLang
      u.rate = settings.ttsRate
      window.speechSynthesis.speak(u)
      return true
    },
    [voices, settings.ttsVoice, settings.ttsLang, settings.ttsRate],
  )
}

export function useSpeechToText(lang = 'en-IN') {
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const recRef = useRef(null)

  const start = useCallback(
    (onFinal) => {
      if (!SR) return false
      const rec = new SR()
      rec.lang = lang
      rec.interimResults = true
      rec.continuous = true
      rec.onresult = (e) => {
        let txt = ''
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i]
          if (r.isFinal) onFinal?.(r[0].transcript.trim())
          else txt += r[0].transcript
        }
        setInterim(txt)
      }
      rec.onend = () => {
        setListening(false)
        setInterim('')
      }
      rec.onerror = () => setListening(false)
      rec.start()
      recRef.current = rec
      setListening(true)
      return true
    },
    [SR, lang],
  )

  const stop = useCallback(() => recRef.current?.stop(), [])
  useEffect(() => () => recRef.current?.abort(), [])
  return { supported: !!SR, listening, interim, start, stop }
}

export function vibrate(ms = 40) {
  try {
    navigator.vibrate?.(ms)
  } catch {
    /* ignore */
  }
}
