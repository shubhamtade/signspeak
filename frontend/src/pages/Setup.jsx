import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Circle } from 'lucide-react'
import CameraView from '../components/CameraView'
import { Card, Field, PageHeader, Toggle, inputCls, Button } from '../components/ui'
import { useSettings } from '../context/SettingsContext'

function Check({ ok, children }) {
  return (
    <li className="flex items-center gap-2 text-sm">
      {ok ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <Circle className="h-5 w-5 text-slate-300" />}
      <span className={ok ? 'text-slate-900' : 'text-slate-500'}>{children}</span>
    </li>
  )
}

export default function Setup() {
  const { settings, update } = useSettings()
  const [cams, setCams] = useState([])
  const [status, setStatus] = useState({ hands: 0, pose: false, both: false })
  const [light, setLight] = useState(null)
  const [bothSeen, setBothSeen] = useState(false)
  const videoRef = useRef(null)
  const last = useRef(0)

  useEffect(() => {
    if (bothSeen && !settings.setupDone) update({ setupDone: true })
  }, [bothSeen, settings.setupDone, update])

  useEffect(() => {
    navigator.mediaDevices?.enumerateDevices().then((d) => setCams(d.filter((x) => x.kind === 'videoinput')))
  }, [])

  // light check: mean luminance of a downscaled frame every second
  useEffect(() => {
    const c = document.createElement('canvas')
    c.width = 32
    c.height = 24
    const id = setInterval(() => {
      const v = videoRef.current
      if (!v || v.readyState < 2) return
      const ctx = c.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(v, 0, 0, 32, 24)
      const d = ctx.getImageData(0, 0, 32, 24).data
      let sum = 0
      for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
      setLight(Math.round(sum / (d.length / 4)))
    }, 1000)
    return () => clearInterval(id)
  }, [])

  const onFrame = useCallback(({ frame, t }) => {
    if (t - last.current < 150) return
    last.current = t
    const hands = (frame.l ? 1 : 0) + (frame.r ? 1 : 0)
    if (hands === 2) setBothSeen(true)
    setStatus({ hands, pose: !!frame.p, both: hands === 2 })
  }, [])

  const lightOk = light != null && light > 70 && light < 220
  return (
    <div>
      <PageHeader title="Camera setup" subtitle="Frame your upper body, check the light, and test that both hands are tracked." />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <CameraView onFrame={onFrame} onVideo={(v) => (videoRef.current = v)}>
          {/* framing guide silhouette */}
          <svg viewBox="0 0 400 300" className="pointer-events-none absolute inset-0 h-full w-full opacity-40">
            <ellipse cx="200" cy="95" rx="42" ry="52" fill="none" stroke="white" strokeWidth="2" strokeDasharray="6 6" />
            <path d="M80 300 C90 200 140 165 200 165 C260 165 310 200 320 300" fill="none" stroke="white" strokeWidth="2" strokeDasharray="6 6" />
          </svg>
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-4 py-1.5 text-sm text-white">
            Show both hands and your upper body
          </div>
        </CameraView>
        <div className="space-y-4">
          <Card>
            <h2 className="mb-3 font-semibold">Checks</h2>
            <ul className="space-y-2">
              <Check ok={status.hands > 0}>Hand detected ({status.hands}/2)</Check>
              <Check ok={status.pose || !settings.usePose}>Upper body visible {settings.usePose ? '' : '(pose off)'}</Check>
              <Check ok={lightOk}>Light {light == null ? '…' : light < 70 ? 'too dark – add front light' : light > 220 ? 'too bright / backlit' : 'good'}</Check>
              <Check ok={bothSeen}>Test: raise both hands</Check>
            </ul>
            {bothSeen && status.hands > 0 && (
              <Link to="/spell"><Button className="mt-4 w-full">All good — start fingerspelling</Button></Link>
            )}
          </Card>
          <Card className="space-y-3">
            <Field label="Camera">
              <select className={inputCls} value={settings.cameraId} onChange={(e) => update({ cameraId: e.target.value })}>
                <option value="">Default camera</option>
                {cams.map((c, i) => <option key={c.deviceId} value={c.deviceId}>{c.label || `Camera ${i + 1}`}</option>)}
              </select>
            </Field>
            <Field label="Resolution">
              <select className={inputCls} value={settings.resolution} onChange={(e) => update({ resolution: e.target.value })}>
                <option value="640x480">640×480 (recommended)</option>
                <option value="1280x720">1280×720</option>
                <option value="480x360">480×360 (slow devices)</option>
              </select>
            </Field>
            <Field label="Dominant hand" hint="Left-handed signers are mirrored so the model always sees the dominant hand as ‘right’.">
              <div className="flex gap-2">
                {['right', 'left'].map((h) => (
                  <Button key={h} size="sm" variant={settings.dominantHand === h ? 'primary' : 'secondary'} onClick={() => update({ dominantHand: h })}>
                    {h === 'right' ? 'Right-handed' : 'Left-handed'}
                  </Button>
                ))}
              </div>
            </Field>
            <Toggle label="Mirror video" checked={settings.mirror} onChange={(v) => update({ mirror: v })} />
            <Toggle label="Skeleton overlay" checked={settings.overlay} onChange={(v) => update({ overlay: v })} />
            <Toggle label="Track upper body (pose)" checked={settings.usePose} onChange={(v) => update({ usePose: v })} />
          </Card>
        </div>
      </div>
    </div>
  )
}
