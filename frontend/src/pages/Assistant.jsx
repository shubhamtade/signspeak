import { useEffect, useRef, useState } from 'react'
import { Brain, Loader2, MessageSquarePlus, Plus, Send, Trash2, Volume2 } from 'lucide-react'
import { Alert, Button, Card, PageHeader, inputCls } from '../components/ui'
import { api } from '../lib/api'
import { useSpeak } from '../hooks/useSpeech'

const STARTERS = [
  'How do I fingerspell my name in ISL?',
  'Teach me 5 greeting signs for a shop visit.',
  'What is the difference between ISL and ASL fingerspelling?',
  'How should I record good training samples?',
]

export default function Assistant() {
  const [convs, setConvs] = useState([])
  const [active, setActive] = useState(null)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)
  const [memories, setMemories] = useState([])
  const [newMem, setNewMem] = useState('')
  const [showMem, setShowMem] = useState(false)
  const endRef = useRef(null)
  const speak = useSpeak()

  const loadConvs = () => api.get('/conversations').then(setConvs).catch((e) => setError(e.message))
  const loadMems = () => api.get('/memories').then(setMemories).catch(() => {})
  useEffect(() => { loadConvs(); loadMems() }, [])
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages, sending])

  const open = async (id) => {
    setActive(id)
    setError(null)
    const c = await api.get(`/conversations/${id}`)
    setMessages(c.messages)
  }

  const newChat = async () => {
    const c = await api.post('/conversations', {})
    setConvs((cs) => [c, ...cs])
    setActive(c.id)
    setMessages([])
    return c.id
  }

  const send = async (text) => {
    const content = (text ?? input).trim()
    if (!content || sending) return
    setError(null)
    setSending(true)
    setInput('')
    try {
      const id = active || (await newChat())
      setMessages((m) => [...m, { id: 'tmp', role: 'user', content }])
      const r = await api.post(`/conversations/${id}/messages`, { content })
      setMessages((m) => [...m.filter((x) => x.id !== 'tmp'), r.user, r.assistant])
      // titles + long-term memory are updated in the background on the server
      setTimeout(() => { loadConvs(); loadMems() }, 4000)
    } catch (e) {
      setMessages((m) => m.filter((x) => x.id !== 'tmp'))
      setInput(content)
      setError(e.message)
    } finally {
      setSending(false)
    }
  }

  const delConv = async (id) => {
    await api.del(`/conversations/${id}`)
    if (id === active) { setActive(null); setMessages([]) }
    loadConvs()
  }

  return (
    <div>
      <PageHeader
        title="AI assistant"
        subtitle="Ask about ISL signs or the app. Chats are saved, and the assistant keeps a long-term memory about you."
        actions={<Button variant="secondary" onClick={() => setShowMem(!showMem)}><Brain className="h-4 w-4" />Memory ({memories.length})</Button>}
      />
      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <Card className="h-fit p-3">
          <Button className="mb-3 w-full" onClick={newChat}><MessageSquarePlus className="h-4 w-4" />New chat</Button>
          <ul className="max-h-[60vh] space-y-1 overflow-auto">
            {convs.map((c) => (
              <li key={c.id} className={`group flex items-center justify-between rounded-lg px-2 py-1.5 text-sm ${c.id === active ? 'bg-brand-50 text-brand-800' : 'hover:bg-slate-50'}`}>
                <button className="flex-1 truncate text-left" onClick={() => open(c.id)}>{c.title}</button>
                <button aria-label="Delete chat" className="opacity-0 group-hover:opacity-100" onClick={() => delConv(c.id)}><Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-red-600" /></button>
              </li>
            ))}
            {!convs.length && <li className="px-2 text-xs text-slate-400">No chats yet</li>}
          </ul>
        </Card>

        <div className="space-y-4">
          {showMem && (
            <Card>
              <h3 className="mb-1 font-semibold">Long-term memory</h3>
              <p className="mb-3 text-xs text-slate-500">Facts the assistant learned about you. They are added to every chat. Updated automatically after each message.</p>
              <ul className="mb-3 space-y-1">
                {memories.map((m) => (
                  <li key={m.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-sm">
                    {m.content}
                    <button aria-label="Forget" onClick={() => api.del(`/memories/${m.id}`).then(loadMems)}><Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-red-600" /></button>
                  </li>
                ))}
                {!memories.length && <li className="text-sm text-slate-400">Nothing remembered yet.</li>}
              </ul>
              <div className="flex gap-2">
                <input className={inputCls} value={newMem} onChange={(e) => setNewMem(e.target.value)} placeholder="Add a fact, e.g. I am left-handed" />
                <Button size="sm" onClick={() => newMem.trim() && api.post('/memories', { content: newMem.trim() }).then(() => { setNewMem(''); loadMems() })}><Plus className="h-4 w-4" /></Button>
                {memories.length > 0 && <Button size="sm" variant="ghost" onClick={() => api.del('/memories').then(loadMems)}>Clear all</Button>}
              </div>
            </Card>
          )}
          <Card className="flex h-[65vh] flex-col p-0">
            <div className="flex-1 space-y-4 overflow-auto p-5">
              {!messages.length && !sending && (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
                  <p className="text-slate-500">Try asking:</p>
                  <div className="flex max-w-xl flex-wrap justify-center gap-2">
                    {STARTERS.map((s) => <Button key={s} size="sm" variant="secondary" onClick={() => send(s)}>{s}</Button>)}
                  </div>
                </div>
              )}
              {messages.map((m) => (
                <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`group max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${m.role === 'user' ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-900'}`}>
                    {m.content}
                    {m.role === 'assistant' && (
                      <button aria-label="Read aloud" onClick={() => speak(m.content)} className="ml-2 inline align-middle opacity-40 hover:opacity-100"><Volume2 className="h-3.5 w-3.5" /></button>
                    )}
                  </div>
                </div>
              ))}
              {sending && <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Thinking…</div>}
              <div ref={endRef} />
            </div>
            {error && <Alert tone="error" className="mx-4 mb-2">{error} — check Settings → AI model.</Alert>}
            <form className="flex gap-2 border-t border-slate-200 p-3" onSubmit={(e) => { e.preventDefault(); send() }}>
              <input className={inputCls} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about a sign, ISL grammar, or the app…" aria-label="Message" />
              <Button type="submit" loading={sending} aria-label="Send"><Send className="h-4 w-4" /></Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  )
}
