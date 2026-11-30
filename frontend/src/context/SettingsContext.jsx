import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { load, save } from '../lib/storage'
import { THRESHOLD_PRESETS } from '../ml/smoothing'

export const DEFAULT_SETTINGS = {
  dominantHand: 'right',
  mode: 'balanced', // fast | balanced | careful
  overlay: true,
  usePose: true,
  mirror: true,
  cameraId: '',
  resolution: '640x480',
  ttsVoice: '',
  ttsRate: 1,
  ttsLang: 'en-IN',
  autoSpeak: false,
  uiLang: 'en',
  highContrast: false,
  largeText: false,
  debug: false,
  setupDone: false, // set by the Setup page once both hands were tracked
}

const Ctx = createContext(null)
const KEY = 'signspeak.settings'

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(() => load(KEY, DEFAULT_SETTINGS))

  useEffect(() => {
    save(KEY, settings)
    const root = document.documentElement
    root.classList.toggle('hc', settings.highContrast)
    root.classList.toggle('large-text', settings.largeText)
  }, [settings])

  // toggle debug panel with "D"
  useEffect(() => {
    const onKey = (e) => {
      if (e.key.toLowerCase() === 'd' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) {
        setSettings((s) => ({ ...s, debug: !s.debug }))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const value = useMemo(
    () => ({
      settings,
      thresholds: THRESHOLD_PRESETS[settings.mode] || THRESHOLD_PRESETS.balanced,
      update: (patch) => setSettings((s) => ({ ...s, ...patch })),
      reset: () => setSettings(DEFAULT_SETTINGS),
    }),
    [settings],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSettings() {
  return useContext(Ctx)
}
