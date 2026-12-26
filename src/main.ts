import '@fontsource/klee-one/400.css'
import '@fontsource/klee-one/600.css'
import './style.css'
import conversation from '../content/dialogue/blank-notice.json'
import { DialogueBox, find } from './dialogue.ts'
import { StreetScene } from './scene.ts'

const talkButton = find<HTMLButtonElement>(document, '#talk')

const dialogue = new DialogueBox(find(document, '#dialogue'), () => {
  talkButton.hidden = false
  scene.setMarkerVisible(true)
  talkButton.focus()
})
const scene = new StreetScene(find<HTMLCanvasElement>(document, '#scene'), startTalking)

function startTalking(): void {
  if (dialogue.isOpen) return
  talkButton.hidden = true
  scene.setMarkerVisible(false)
  dialogue.open(conversation)
}

/** Shows or hides something through a class on the body, and remembers the choice. */
function setUpSwitch(id: string, onByDefault: boolean): void {
  const input = find<HTMLInputElement>(document, `#${id}`)
  const apply = () => document.body.classList.toggle(`show-${id}`, input.checked)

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

// A focused button handles Enter itself. preventDefault stops the same key press from
// also clicking the button that receives focus when the dialogue opens.
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.repeat || event.target instanceof HTMLButtonElement) return
  event.preventDefault()
  if (dialogue.isOpen) dialogue.advance()
  else startTalking()
})
