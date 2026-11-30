// Loads MediaPipe Tasks Vision once (GestureRecognizer = 21 hand landmarks x2
// + built-in gestures, PoseLandmarker lite = upper body). GPU delegate first,
// CPU fallback.
import { useEffect, useState } from 'react'
import { FilesetResolver, GestureRecognizer, PoseLandmarker } from '@mediapipe/tasks-vision'

const VERSION = '0.10.14'
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`
const GESTURE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task'
const POSE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'

let promise = null

async function create(Cls, vision, modelAssetPath, extra) {
  for (const delegate of ['GPU', 'CPU']) {
    try {
      return await Cls.createFromOptions(vision, {
        baseOptions: { modelAssetPath, delegate },
        runningMode: 'VIDEO',
        ...extra,
      })
    } catch (e) {
      if (delegate === 'CPU') throw e
      console.warn(`[SignSpeak] ${Cls.name} GPU delegate failed, using CPU`, e)
    }
  }
}

export function loadLandmarkers() {
  if (!promise) {
    promise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(WASM)
      const [gesture, pose] = await Promise.all([
        create(GestureRecognizer, vision, GESTURE_MODEL, {
          numHands: 2,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        }),
        create(PoseLandmarker, vision, POSE_MODEL, { numPoses: 1 }).catch((e) => {
          console.warn('[SignSpeak] pose model failed, continuing hands-only', e)
          return null
        }),
      ])
      return { gesture, pose }
    })()
    promise.catch(() => {
      promise = null
    })
  }
  return promise
}

export const HAND_CONNECTIONS = GestureRecognizer.HAND_CONNECTIONS

export function useLandmarker() {
  const [state, setState] = useState({ ready: false, error: null, models: null })
  useEffect(() => {
    let alive = true
    loadLandmarkers()
      .then((models) => alive && setState({ ready: true, error: null, models }))
      .catch((e) => alive && setState({ ready: false, error: e?.message || String(e), models: null }))
    return () => {
      alive = false
    }
  }, [])
  return state
}
