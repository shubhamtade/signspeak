import { useEffect, useState } from 'react'
import { CheckCircle2, ListRestart, Plug, RotateCcw, Save, Search } from 'lucide-react'
import { Alert, Badge, Button, Card, Field, PageHeader, Toggle, inputCls } from '../components/ui'
import { useSettings } from '../context/SettingsContext'
import { useVoices } from '../hooks/useSpeech'
import { api } from '../lib/api'

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Settings" subtitle="Recognition, speech, accessibility and the AI model provider." />
      <LLMSettings />
      <AppSettings />
    </div>
  )
}

function LLMSettings() {
  const [data, setData] = useState(null)
  const [tab, setTab] = useState(null)
  const [keys, setKeys] = useState({})
  const [models, setModels] = useState({})
  const [busy, setBusy] = useState(null)
  const [msg, setMsg] = useState(null)

  const load = () =>
    api.get('/llm/settings').then((d) => { setData(d); setTab((t) => t || d.active) }).catch((e) => setMsg({ tone: 'error', text: e.message }))
  useEffect(() => { load() }, [])

  if (!data) return <Card>{msg ? <Alert tone="error">{msg.text}</Alert> : 'Loading AI settings…'}</Card>
  const cfg = data.providers[tab]
  const set = (patch) => setData({ ...data, providers: { ...data.providers, [tab]: { ...cfg, ...patch } } })

  const payload = (name) => {
    const c = data.providers[name]
    return { label: c.label, base_url: c.base_url, model: c.model, api_key: keys[name] === '__clear__' ? '' : keys[name] || '', temperature: Number(c.temperature), max_tokens: Number(c.max_tokens), clear_api_key: keys[name] === '__clear__' }
  }

  const save = async (activate) => {
    setBusy('save')
    setMsg(null)
    try {
      const providers = Object.fromEntries(Object.keys(data.providers).map((n) => {
        const p = payload(n)
        if (p.clear_api_key) p.api_key = ''
        return [n, p]
      }))
      const d = await api.put('/llm/settings', { active: activate ? tab : data.active, providers })
      setData(d)
      setKeys({})
      setMsg({ tone: 'success', text: activate ? `Saved. ${d.providers[tab].label} is now the active model.` : 'Saved.' })
    } catch (e) {
      setMsg({ tone: 'error', text: e.message })
    } finally {
      setBusy(null)
    }
  }

  const test = async () => {
    setBusy('test')
    setMsg(null)
    try {
      const p = payload(tab)
      if (p.clear_api_key) p.api_key = ''
      const r = await api.post('/llm/test', { provider: tab, config: p })
      setMsg({ tone: 'success', text: `Connected to ${cfg.label} · ${cfg.model}. Reply: “${r.reply}”` })
    } catch (e) {
      setMsg({ tone: 'error', text: e.message })
    } finally {
      setBusy(null)
    }
  }

  const fetchModels = async () => {
    setBusy('models')
    setMsg(null)
    try {
      const p = payload(tab)
      const r = await api.post('/llm/models', { provider: tab, config: p })
      setModels({ ...models, [tab]: r.models })
      setMsg({ tone: 'info', text: `${r.models.length} models available.` })
    } catch (e) {
      setMsg({ tone: 'error', text: e.message })
    } finally {
      setBusy(null)
    }
  }

  const reset = async () => {
    const d = await api.post('/llm/settings/reset')
    setData(d)
    setMsg({ tone: 'info', text: 'Provider settings reset to defaults.' })
  }

  const hints = {
    nvidia: 'Cloud NIM endpoint. Leave the key empty to use NVIDIA_API_KEY from backend/.env.',
    ollama: 'Run `ollama serve` and `ollama pull llama3.2`. Ollama exposes an OpenAI-compatible API at /v1.',
    vllm: 'Run `vllm serve <model> --port 8000`. Use the same model name you served.',
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">AI model provider</h2>
          <p className="text-sm text-slate-500">Used by the assistant, “Make English (AI)” and practice help. All three use the OpenAI-compatible chat API.</p>
        </div>
        <Badge tone="green"><CheckCircle2 className="h-3 w-3" />Active: {data.providers[data.active]?.label} · {data.providers[data.active]?.model}</Badge>
      </div>
      <div className="flex flex-wrap gap-2">
        {Object.entries(data.providers).map(([name, c]) => (
          <Button key={name} size="sm" variant={tab === name ? 'primary' : 'secondary'} onClick={() => setTab(name)}>
            {c.label}{data.active === name ? ' ✓' : ''}
          </Button>
        ))}
      </div>
      <p className="text-xs text-slate-500">{hints[tab]}</p>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Base URL"><input className={inputCls} value={cfg.base_url} onChange={(e) => set({ base_url: e.target.value })} /></Field>
        <Field label="Model">
          <div className="flex gap-2">
            <input className={inputCls} value={cfg.model} onChange={(e) => set({ model: e.target.value })} list={`models-${tab}`} />
            <Button size="sm" variant="secondary" onClick={fetchModels} loading={busy === 'models'} title="List models from the provider"><Search className="h-4 w-4" /></Button>
          </div>
          <datalist id={`models-${tab}`}>{(models[tab] || []).map((m) => <option key={m} value={m} />)}</datalist>
        </Field>
        <Field label="API key" hint={cfg.api_key_set ? `Saved key: ${cfg.api_key_masked}` : cfg.uses_env_key ? 'Using NVIDIA_API_KEY from backend/.env' : 'No key set (fine for local Ollama/vLLM)'}>
          <div className="flex gap-2">
            <input type="password" className={inputCls} value={keys[tab] === '__clear__' ? '' : keys[tab] || ''} placeholder={cfg.api_key_set ? '•••••• (leave empty to keep)' : 'optional'}
              onChange={(e) => setKeys({ ...keys, [tab]: e.target.value })} autoComplete="off" />
            {cfg.api_key_set && <Button size="sm" variant="ghost" onClick={() => setKeys({ ...keys, [tab]: '__clear__' })}>Clear</Button>}
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`Temperature: ${cfg.temperature}`}>
            <input type="range" min="0" max="1.5" step="0.1" value={cfg.temperature} onChange={(e) => set({ temperature: +e.target.value })} className="w-full" />
          </Field>
          <Field label="Max tokens"><input type="number" min="16" max="8192" className={inputCls} value={cfg.max_tokens} onChange={(e) => set({ max_tokens: +e.target.value })} /></Field>
        </div>
      </div>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={test} loading={busy === 'test'}><Plug className="h-4 w-4" />Test connection</Button>
        <Button variant="secondary" onClick={() => save(false)} loading={busy === 'save'}><Save className="h-4 w-4" />Save</Button>
        <Button onClick={() => save(true)} loading={busy === 'save'}><CheckCircle2 className="h-4 w-4" />Save & use {cfg.label}</Button>
        <Button variant="ghost" onClick={reset}><ListRestart className="h-4 w-4" />Reset defaults</Button>
      </div>
    </Card>
  )
}

function AppSettings() {
  const { settings, update, reset } = useSettings()
  const voices = useVoices()
  const [cleared, setCleared] = useState(false)
  const clearLocal = () => {
    try {
      Object.keys(localStorage).filter((k) => k.startsWith('signspeak.')).forEach((k) => localStorage.removeItem(k))
    } catch { /* ignore */ }
    reset()
    setCleared(true)
  }
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Recognition</h2>
        <Field label="Confidence mode" hint="Fast commits sooner with more mistakes; careful waits for higher confidence.">
          <div className="flex gap-2">
            {['fast', 'balanced', 'careful'].map((m) => (
              <Button key={m} size="sm" variant={settings.mode === m ? 'primary' : 'secondary'} onClick={() => update({ mode: m })}>{m}</Button>
            ))}
          </div>
        </Field>
        <Field label="Dominant hand">
          <select className={inputCls} value={settings.dominantHand} onChange={(e) => update({ dominantHand: e.target.value })}>
            <option value="right">Right</option><option value="left">Left</option>
          </select>
        </Field>
        <Toggle label="Skeleton overlay" checked={settings.overlay} onChange={(v) => update({ overlay: v })} />
        <Toggle label="Track upper body (pose)" checked={settings.usePose} onChange={(v) => update({ usePose: v })} />
        <Toggle label="Mirror video" checked={settings.mirror} onChange={(v) => update({ mirror: v })} />
        <Toggle label="Debug panel (FPS, latency) — key D" checked={settings.debug} onChange={(v) => update({ debug: v })} />
      </Card>
      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Speech & display</h2>
        <Field label="Speech language">
          <select className={inputCls} value={settings.ttsLang} onChange={(e) => update({ ttsLang: e.target.value, ttsVoice: '' })}>
            <option value="en-IN">English (India)</option><option value="en-US">English (US)</option><option value="hi-IN">Hindi</option>
          </select>
        </Field>
        <Field label="Voice">
          <select className={inputCls} value={settings.ttsVoice} onChange={(e) => update({ ttsVoice: e.target.value })}>
            <option value="">Auto for language</option>
            {voices.filter((v) => v.lang.startsWith(settings.ttsLang.slice(0, 2))).map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
          </select>
        </Field>
        <Field label={`Speech rate: ${settings.ttsRate}×`}>
          <input type="range" min="0.6" max="1.6" step="0.1" value={settings.ttsRate} onChange={(e) => update({ ttsRate: +e.target.value })} className="w-full" />
        </Field>
        <Toggle label="Auto-speak each recognised word" checked={settings.autoSpeak} onChange={(v) => update({ autoSpeak: v })} />
        <Toggle label="High-contrast theme" checked={settings.highContrast} onChange={(v) => update({ highContrast: v })} />
        <Toggle label="Large text" checked={settings.largeText} onChange={(v) => update({ largeText: v })} />
        <Field label="Interface language">
          <select className={inputCls} value={settings.uiLang} onChange={(e) => update({ uiLang: e.target.value })}>
            <option value="en">English</option><option value="hi">हिन्दी</option>
          </select>
        </Field>
      </Card>
      <Card className="space-y-3 md:col-span-2">
        <h2 className="text-lg font-semibold">Data & about</h2>
        <p className="text-sm text-slate-600">
          Local data: settings, cached models, your contributor ID and offline sample queue. Clearing it does not delete uploaded samples
          (use Contribute → My data for that).
        </p>
        <div className="flex gap-2">
          <Button variant="danger" onClick={clearLocal}><RotateCcw className="h-4 w-4" />Clear local data</Button>
        </div>
        {cleared && <Alert tone="success">Local data cleared.</Alert>}
        <p className="text-xs text-slate-500">
          SignSpeak v1.0 · MediaPipe Tasks Vision (Apache-2.0) · React · FastAPI · MongoDB. Hand-tracking models are loaded from Google’s
          MediaPipe model storage. Sign recognition is an aid for short messages, not an interpreter.
        </p>
      </Card>
    </div>
  )
}
