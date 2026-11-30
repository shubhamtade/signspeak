// Minimal English / Hindi interface strings.
const STRINGS = {
  en: {
    'nav.home': 'Home', 'nav.setup': 'Camera setup', 'nav.spell': 'Fingerspell', 'nav.signs': 'Word signs',
    'nav.talk': 'Conversation', 'nav.practice': 'Practice', 'nav.contribute': 'Contribute & train',
    'nav.assistant': 'AI assistant', 'nav.settings': 'Settings',
  },
  hi: {
    'nav.home': 'होम', 'nav.setup': 'कैमरा सेटअप', 'nav.spell': 'फिंगरस्पेल', 'nav.signs': 'शब्द संकेत',
    'nav.talk': 'बातचीत', 'nav.practice': 'अभ्यास', 'nav.contribute': 'योगदान और ट्रेन',
    'nav.assistant': 'AI सहायक', 'nav.settings': 'सेटिंग्स',
  },
}

export function t(lang, key) {
  return STRINGS[lang]?.[key] || STRINGS.en[key] || key
}
