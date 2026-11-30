import { useEffect, useRef, useState } from 'react'
import { CameraOff, Loader2 } from 'lucide-react'
import { HAND_CONNECTIONS, useLandmarker } from '../hooks/useLandmarker'
import { useSettings } from '../context/SettingsContext'
import { toFrame } from '../ml/features'

const POSE_LINKS = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16]]

/**
 * Webcam + MediaPipe loop + skeleton overlay. Camera frames never leave the browser.
 * onFrame({frame, gestures, t, fps}) is called for every processed video frame.
 */
export default function CameraView({ onFrame, onVideo, children, className = '', compact = false, paused = false }) {
  const { settings } = useSettings()
  const { ready, error: lmError, models } = useLandmarker()
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const onFrameRef = useRef(onFrame)
  const settingsRef = useRef(settings)
  const pausedRef = useRef(paused)
  const [camError, setCamError] = useState(null)
  const [camReady, setCamReady] = useState(false)
  const [fps, setFps] = useState(0)

  onFrameRef.current = onFrame
  settingsRef.current = settings
  pausedRef.current = paused

  // --- camera stream ---
  useEffect(() => {
    let stream
    let cancelled = false
    const [w, h] = settings.resolution.split('x').map(Number)
    setCamReady(false)
    navigator.mediaDevices
      ?.getUserMedia({
        video: {
          deviceId: settings.cameraId ? { exact: settings.cameraId } : undefined,
          width: { ideal: w },
          height: { ideal: h },
          facingMode: settings.cameraId ? undefined : 'user',
        },
        audio: false,
      })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop())
        stream = s
        const v = videoRef.current
        v.srcObject = s
        v.onloadeddata = () => {
          setCamReady(true)
          setCamError(null)
          onVideo?.(v)
        }
        v.play().catch(() => {})
      })
      .catch((e) => {
        setCamError(
          e.name === 'NotAllowedError'
            ? 'Camera permission denied. Allow camera access in the browser address bar and reload.'
            : e.name === 'NotFoundError'
              ? 'No camera found. Connect a webcam and reload.'
              : `Camera error: ${e.message}`,
        )
      })
    if (!navigator.mediaDevices) setCamError('Camera needs a secure context (https or localhost).')
    return () => {
      cancelled = true
      stream?.getTracks().forEach((t) => t.stop())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.cameraId, settings.resolution])

  // --- landmark loop ---
  useEffect(() => {
    if (!ready || !camReady) return
    let raf
    let lastVideoTime = -1
    let lastTs = 0
    let frameCount = 0
    let fpsWindowStart = performance.now()
    let lastPose = null
    let tick = 0

    const loop = () => {
      raf = requestAnimationFrame(loop)
      const v = videoRef.current
      if (!v || v.readyState < 2 || v.currentTime === lastVideoTime || pausedRef.current) return
      lastVideoTime = v.currentTime
      let ts = performance.now()
      if (ts <= lastTs) ts = lastTs + 1
      lastTs = ts
      const st = settingsRef.current
      let gr, pr
      try {
        gr = models.gesture.recognizeForVideo(v, ts)
        if (st.usePose && models.pose) {
          // pose every 2nd frame keeps FPS up; hands every frame
          if (tick++ % 2 === 0 || !lastPose) lastPose = models.pose.detectForVideo(v, ts)
          pr = lastPose
        }
      } catch (e) {
        console.warn('[SignSpeak] landmark error', e)
        return
      }
      const frame = toFrame(gr, pr, st.dominantHand, ts)
      draw(canvasRef.current, v, gr, pr, st.overlay)
      frameCount++
      const now = performance.now()
      if (now - fpsWindowStart >= 1000) {
        setFps(Math.round((frameCount * 1000) / (now - fpsWindowStart)))
        frameCount = 0
        fpsWindowStart = now
      }
      onFrameRef.current?.({ frame, gestures: gr.gestures, handedness: gr.handedness, t: ts })
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [ready, camReady, models])

  const mirror = settings.mirror ? '-scale-x-100' : ''
  return (
    <div className={`relative overflow-hidden rounded-2xl bg-slate-900 ${compact ? 'aspect-video' : 'aspect-[4/3]'} ${className}`}>
      <video ref={videoRef} playsInline muted className={`absolute inset-0 h-full w-full object-cover ${mirror}`} />
      <canvas ref={canvasRef} className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${mirror}`} />
      {(camError || lmError) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-900/90 p-6 text-center text-white">
          <CameraOff className="h-10 w-10 text-red-400" aria-hidden />
          <p className="max-w-sm text-sm">{camError || `Could not load hand-tracking models: ${lmError}`}</p>
        </div>
      )}
      {!camError && !lmError && (!ready || !camReady) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/80">
          <Loader2 className="h-8 w-8 animate-spin" aria-hidden />
          <p className="text-sm">{!camReady ? 'Starting camera…' : 'Loading hand-tracking models (first time ~10 MB)…'}</p>
        </div>
      )}
      {settings.debug && (
        <div className="absolute left-2 top-2 rounded bg-black/60 px-2 py-1 font-mono text-xs text-green-300">
          {fps} FPS · pose {settings.usePose ? 'on' : 'off'}
        </div>
      )}
      {children}
    </div>
  )
}

function draw(canvas, video, gr, pr, enabled) {
  if (!canvas) return
  const w = video.videoWidth, h = video.videoHeight
  if (canvas.width !== w) canvas.width = w
  if (canvas.height !== h) canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, w, h)
  if (!enabled) return
  const pose = pr?.landmarks?.[0]
  if (pose) {
    ctx.strokeStyle = 'rgba(250,204,21,0.8)'
    ctx.lineWidth = 4
    for (const [a, b] of POSE_LINKS) {
      ctx.beginPath()
      ctx.moveTo(pose[a].x * w, pose[a].y * h)
      ctx.lineTo(pose[b].x * w, pose[b].y * h)
      ctx.stroke()
    }
  }
  ;(gr?.landmarks || []).forEach((lm, i) => {
    const isRight = gr.handedness?.[i]?.[0]?.categoryName === 'Left' // see toFrame()
    ctx.strokeStyle = isRight ? 'rgba(56,189,248,0.95)' : 'rgba(244,114,182,0.95)'
    ctx.lineWidth = 3
    for (const { start, end } of HAND_CONNECTIONS) {
      ctx.beginPath()
      ctx.moveTo(lm[start].x * w, lm[start].y * h)
      ctx.lineTo(lm[end].x * w, lm[end].y * h)
      ctx.stroke()
    }
    ctx.fillStyle = '#fff'
    for (const p of lm) {
      ctx.beginPath()
      ctx.arc(p.x * w, p.y * h, 3.5, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}
