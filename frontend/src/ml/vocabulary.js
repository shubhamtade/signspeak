// Starter vocabulary (doc section 2). Finalise with Deaf ISL users; ISLRTC
// dictionary forms are the reference. `nothing` = idle / transitions class.

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
export const DIGITS = '0123456789'.split('')
export const FINGERSPELL_LABELS = [...LETTERS, ...DIGITS]

export const WORD_CATEGORIES = {
  'Greetings + courtesy': ['hello', 'thank you', 'sorry', 'please', 'yes', 'no', 'good', 'bad'],
  People: ['i', 'you', 'mother', 'father', 'friend', 'doctor', 'teacher'],
  Needs: ['water', 'food', 'toilet', 'help', 'medicine', 'money', 'phone'],
  Questions: ['what', 'where', 'when', 'who', 'why', 'how', 'how much'],
  Places: ['home', 'hospital', 'school', 'bank', 'shop', 'bus stop'],
  Time: ['today', 'tomorrow', 'yesterday', 'now', 'later', 'morning', 'night'],
  'Feelings + health': ['happy', 'sad', 'pain', 'sick', 'tired', 'hungry'],
  Numbers: ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'],
}

export const WORDS = Object.values(WORD_CATEGORIES).flat()

export const HINDI = {
  hello: 'नमस्ते', 'thank you': 'धन्यवाद', sorry: 'माफ़ कीजिए', please: 'कृपया', yes: 'हाँ', no: 'नहीं',
  good: 'अच्छा', bad: 'बुरा', i: 'मैं', you: 'आप', mother: 'माँ', father: 'पिता', friend: 'दोस्त',
  doctor: 'डॉक्टर', teacher: 'शिक्षक', water: 'पानी', food: 'खाना', toilet: 'शौचालय', help: 'मदद',
  medicine: 'दवा', money: 'पैसा', phone: 'फ़ोन', what: 'क्या', where: 'कहाँ', when: 'कब', who: 'कौन',
  why: 'क्यों', how: 'कैसे', 'how much': 'कितना', home: 'घर', hospital: 'अस्पताल', school: 'स्कूल',
  bank: 'बैंक', shop: 'दुकान', 'bus stop': 'बस स्टॉप', today: 'आज', tomorrow: 'कल', yesterday: 'कल',
  now: 'अभी', later: 'बाद में', morning: 'सुबह', night: 'रात', happy: 'खुश', sad: 'उदास', pain: 'दर्द',
  sick: 'बीमार', tired: 'थका', hungry: 'भूखा',
}

// Small dictionary for fingerspelling suggestions ("HELO" -> "HELLO?")
export const SPELL_DICTIONARY = [
  ...WORDS.filter((w) => !w.includes(' ')).map((w) => w.toUpperCase()),
  'NAME', 'INDIA', 'DELHI', 'MUMBAI', 'PUNE', 'THANKS', 'OK', 'HI',
]

export function suggestWord(spelled) {
  if (spelled.length < 2) return []
  const s = spelled.toUpperCase()
  const lev = (a, b) => {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)])
    for (let j = 1; j <= b.length; j++) d[0][j] = j
    for (let i = 1; i <= a.length; i++)
      for (let j = 1; j <= b.length; j++)
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    return d[a.length][b.length]
  }
  return SPELL_DICTIONARY.map((w) => ({ w, d: w.startsWith(s) ? 0.5 : lev(s, w) }))
    .filter((x) => x.w !== s && x.d <= Math.max(1, Math.floor(s.length / 3)))
    .sort((a, b) => a.d - b.d)
    .slice(0, 3)
    .map((x) => x.w)
}
