// Sentence builder rules (doc section 7): capitalise first word, "?" when a
// question sign is present, merge immediately repeated words.

export const QUESTION_WORDS = new Set(['what', 'where', 'when', 'who', 'why', 'how', 'how much', 'which'])

export function addWord(words, word) {
  if (!word) return words
  if (words.length && words[words.length - 1] === word) return words // merge repeats
  return [...words, word]
}

export function formatSentence(words) {
  if (!words.length) return ''
  const text = words.map((w) => (w === 'i' || w === 'me' ? 'I' : w)).join(' ')
  const isQuestion = words.some((w) => QUESTION_WORDS.has(w.toLowerCase()))
  const cap = text.charAt(0).toUpperCase() + text.slice(1)
  return cap + (isQuestion ? '?' : '.')
}

// Built-in MediaPipe gestures -> demo words. Lets the app work before any ISL
// model is trained. These are NOT ISL signs and are labelled as demo in the UI.
export const DEMO_GESTURES = {
  Open_Palm: 'hello',
  Thumb_Up: 'good',
  Thumb_Down: 'bad',
  Victory: 'peace',
  Pointing_Up: 'wait',
  ILoveYou: 'love',
  Closed_Fist: 'yes',
}
