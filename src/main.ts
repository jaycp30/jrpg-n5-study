import '@fontsource/klee-one/400.css'
import '@fontsource/klee-one/600.css'
import './style.css'
import conversation from '../content/dialogue/blank-notice.json'
import voices from '../content/voices.json'
import { DialogueBox, find } from './dialogue.ts'
import { StreetScene } from './scene.ts'
import { VoicePlayer, voicesFor } from './voice.ts'

const talkButton = find<HTMLButtonElement>(document, '#talk')

const dialogue = new DialogueBox(find(document, '#dialogue'), new VoicePlayer(), () => {
  talkButton.hidden = false
  scene.setMarkerVisible(true)
  talkButton.focus()
})
const scene = new StreetScene(find<HTMLCanvasElement>(document, '#scene'), startTalking)

function startTalking(): void {
  if (dialogue.isOpen) return
  talkButton.hidden = true
  scene.setMarkerVisible(false)
  dialogue.open(conversation, voicesFor('blank-notice'))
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

talkButton.addEventListener('click', startTalking)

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
// also clicking the button that receives focus when the dialogue opens.
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.repeat || handlesEnter(event.target)) return
  event.preventDefault()
  if (dialogue.isOpen) dialogue.advance()
  else startTalking()
})
