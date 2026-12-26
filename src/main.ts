import '@fontsource/klee-one/400.css'
import '@fontsource/klee-one/600.css'
import './style.css'
import blankNotice from '../content/dialogue/blank-notice.json'
import cafe from '../content/dialogue/cafe.json'
import stationery from '../content/dialogue/stationery.json'
import sweets from '../content/dialogue/sweets.json'
import voices from '../content/voices.json'
import type { Conversation } from './conversation.ts'
import { DialogueBox, find } from './dialogue.ts'
import { KanjiProgress } from './progress.ts'
import { TownScene } from './scene.ts'
import { VoicePlayer, voicesFor } from './voice.ts'

const conversations: Record<string, Conversation> = { 'blank-notice': blankNotice, stationery, sweets, cafe }

const places = find(document, '#places')
const progress = new KanjiProgress(find(document, '#kanji-met'))
let talkingTo = ''

const dialogue = new DialogueBox(find(document, '#dialogue'), new VoicePlayer(), {
  onRead: (text) => progress.add(text),
  onClose: () => {
    places.hidden = false
    scene.focus()
    find(places, `[data-person="${talkingTo}"]`).focus()
  },
})

// The shop signs are drawn with this font, so it has to be ready first.
await document.fonts.load('600 1em "Klee One"', 'カフェぶんぼうぐおかしコーヒーちゃケーキ').catch((error) => console.warn('Sign font missing', error))
const scene = new TownScene(find<HTMLCanvasElement>(document, '#scene'), startTalking)

function startTalking(person: string): void {
  if (dialogue.isOpen) return
  talkingTo = person
  places.hidden = true
  scene.focus(person)
  dialogue.open(conversations[person]!, voicesFor(person))
}

/** Sets a class on the body for the styles, and remembers the choice. */
function setUpSwitch(id: string, onByDefault: boolean, onChange?: (on: boolean) => void): void {
  const input = find<HTMLInputElement>(document, `#${id}`)
  const apply = () => {
    document.body.classList.toggle(`show-${id}`, input.checked)
    onChange?.(input.checked)
  }

  input.checked = (localStorage.getItem(id) ?? (onByDefault ? 'on' : 'off')) === 'on'
  apply()
  input.addEventListener('change', () => {
    localStorage.setItem(id, input.checked ? 'on' : 'off')
    apply()
  })
}

for (const button of places.querySelectorAll<HTMLButtonElement>('[data-person]')) {
  button.addEventListener('click', () => startTalking(button.dataset.person!))
}

setUpSwitch('furigana', true)
setUpSwitch('english', false)
setUpSwitch('listen-first', false, (on) => (dialogue.listenFirst = on))
setUpSwitch('dictation', false, (on) => (dialogue.dictation = on))
setUpSwitch('sound', true, (on) => {
  dialogue.sound = on
  for (const id of ['listen-first', 'dictation']) find<HTMLInputElement>(document, `#${id}`).disabled = !on
})

const characters = new Set(Object.values(voices).map(({ character }) => `VOICEVOX:${character}`))
find(document, '.credit').textContent = `こえ　${[...characters].join('　')}`

const handlesEnter = (target: EventTarget | null) =>
  target instanceof HTMLButtonElement || (target instanceof HTMLInputElement && target.type === 'text')

// Buttons and the dictation box handle Enter themselves. preventDefault stops the same key press from
// also clicking the button that receives focus when the line changes.
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.repeat || !dialogue.isOpen || handlesEnter(event.target)) return
  event.preventDefault()
  dialogue.advance()
})
