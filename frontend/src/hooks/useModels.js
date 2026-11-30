// Fetches the latest trained models from the backend and caches the weights
// in localStorage so recognition keeps working offline.
import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import { MLPModel } from '../ml/mlp'
import { loadRaw, save } from '../lib/storage'

const cacheKey = (kind) => `signspeak.model.${kind}`

export function useModel(kind) {
  const [model, setModel] = useState(() => {
    const cached = loadRaw(cacheKey(kind))
    try {
      return cached ? new MLPModel(cached) : null
    } catch {
      return null
    }
  })
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState(null)

  const refresh = useCallback(async () => {
    setStatus('loading')
    try {
      const manifest = await api.get('/models/latest')
      const m = manifest[kind]
      if (!m) {
        setModel(null)
        setStatus('none')
        return
      }
      const cached = loadRaw(cacheKey(kind))
      let doc = cached
      if (!cached || cached.id !== m.id) {
        doc = await api.get(`/models/${m.id}`)
        save(cacheKey(kind), doc)
      }
      setModel(new MLPModel(doc))
      setStatus('ready')
      setError(null)
    } catch (e) {
      setError(e.message)
      setStatus(loadRaw(cacheKey(kind)) ? 'offline' : 'error')
    }
  }, [kind])

  useEffect(() => {
    refresh()
  }, [refresh])

  return { model, status, error, refresh }
}
