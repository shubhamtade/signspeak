import { useEffect, useRef } from 'react'
import { HAND_CONNECTIONS } from '../hooks/useLandmarker'

const POSE_LINKS = [[1, 2], [1, 3], [3, 5], [2, 4], [4, 6]] // indices into the 7 kept pose points

/** Loops a recorded landmark sequence as a skeleton (no video is ever stored). */
export default function SkeletonPlayer({ frames, mirror = true, className = '', fps = 20 }) {
  const ref = useRef(null)
  useEffect(() => {
    if (!frames?.length) return
    let i = 0
    const id = setInterval(() => {
      const c = ref.current
      if (!c) return
      const ctx = c.getContext('2d')
      const w = c.width, h = c.height
      ctx.fillStyle = '#0f172a'
      ctx.fillRect(0, 0, w, h)
      const f = frames[i % frames.length]
      const X = (x) => (mirror ? 1 - x : x) * w
      const Y = (y) => y * h
      if (f.p) {
        ctx.strokeStyle = 'rgba(250,204,21,0.8)'
        ctx.lineWidth = 3
        for (const [a, b] of POSE_LINKS) {
          ctx.beginPath(); ctx.moveTo(X(f.p[a][0]), Y(f.p[a][1])); ctx.lineTo(X(f.p[b][0]), Y(f.p[b][1])); ctx.stroke()
        }
        ctx.fillStyle = 'rgba(250,204,21,0.8)'
        ctx.beginPath(); ctx.arc(X(f.p[0][0]), Y(f.p[0][1]), 6, 0, 7); ctx.fill()
      }
      for (const [key, color] of [['l', '#f472b6'], ['r', '#38bdf8']]) {
        const hand = f[key]
        if (!hand) continue
        ctx.strokeStyle = color
        ctx.lineWidth = 2
        for (const { start, end } of HAND_CONNECTIONS) {
          ctx.beginPath(); ctx.moveTo(X(hand[start][0]), Y(hand[start][1])); ctx.lineTo(X(hand[end][0]), Y(hand[end][1])); ctx.stroke()
        }
      }
      ctx.fillStyle = 'rgba(255,255,255,0.6)'
      ctx.font = '12px monospace'
      ctx.fillText(`${(i % frames.length) + 1}/${frames.length}`, 8, h - 8)
      i++
    }, 1000 / fps)
    return () => clearInterval(id)
  }, [frames, mirror, fps])
  return <canvas ref={ref} width={320} height={240} className={`w-full rounded-xl ${className}`} />
}
