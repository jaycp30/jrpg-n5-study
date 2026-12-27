import '@fontsource/klee-one/400.css'
import '@fontsource/klee-one/600.css'
import './style.css'
import blankNotice from '../content/dialogue/blank-notice.json'
import cafe from '../content/dialogue/cafe.json'
import stationery from '../content/dialogue/stationery.json'
import sweets from '../content/dialogue/sweets.json'
import townGlossary from '../content/glossary.json'
import townVoices from '../content/voices.json'
import { buildCafeRoom, CAFE_ROOM, makePaper, makePhone, makeSmoke, WHOLE_ROOM } from './cafe-room.ts'
import type { Conversation } from './conversation.ts'
import { DialogueBox, find } from './dialogue.ts'
import { makePerson, type Vector } from './models.ts'
import { renderPlain } from './phrases.ts'
import { KanjiProgress } from './progress.ts'
import { Stage } from './stage.ts'
import { loadStory, type LoadedStory, type PersonLook, type StoryScene } from './story.ts'
import { buildTown, SQUARE } from './town.ts'
import { VoicePlayer, voicesFor } from './voice.ts'

const canvas = find<HTMLCanvasElement>(document, '#scene')
const places = find(document, '#places')
const card = find(document, '#card')
const progress = new KanjiProgress(find(document, '#kanji-met'))

const story = new URLSearchParams(location.search).has('town') ? undefined : await loadStory()

// The signs are drawn with this font, so it has to be ready first.
const signs = `カフェぶんぼうぐおかしコーヒーちゃケーキ${story?.scenes.flatMap(({ board }) => board).join('') ?? ''}`
await document.fonts.load('600 1em "Klee One"', signs).catch((error) => console.warn('Sign font missing', error))

const THINGS = { paper: makePaper, smoke: makeSmoke, phone: makePhone }

let afterTalking = () => {}
const dialogue = new DialogueBox(find(document, '#dialogue'), new VoicePlayer(), story?.glossary ?? townGlossary.words, {
  onRead: (text) => progress.add(text),
  onClose: () => afterTalking(),
})
if (story) playStory(story)
else playTown()

function playTown(): void {
  const conversations: Record<string, Conversation> = { 'blank-notice': blankNotice, stationery, sweets, cafe }
  const buttons = [...places.querySelectorAll<HTMLButtonElement>('[data-person]')]
  const stage = new Stage(canvas, SQUARE, (person) => {
    if (dialogue.isOpen) return
    places.hidden = true
    stage.offer()
    stage.focus(person)
    afterTalking = () => {
      places.hidden = false
      stage.offer(...Object.keys(conversations))
      stage.focus()
      buttons.find((button) => button.dataset.person === person)!.focus()
    }
    dialogue.open(conversations[person]!, voicesFor(person))
  })
  buildTown(stage)
  stage.offer(...Object.keys(conversations))
  for (const button of buttons) button.addEventListener('click', () => stage.goTo(button.dataset.person!))
}

function playStory({ episode, title, titleEnglish, player, scenes, conversations, voices }: LoadedStory): void {
  let scene = scenes[0]!
  let step = -1
  const stage = new Stage(canvas, WHOLE_ROOM, (spot) => talk(spot))
  const goButton = document.createElement('button')
  goButton.type = 'button'
  goButton.addEventListener('click', () => stage.goTo(scene.steps[step]!.at!))
  places.replaceChildren(goButton)
  places.hidden = true

  function setScene(): void {
    stage.clear()
    buildCafeRoom(stage, scene)
    for (const [name, { look, thing = 'paper', at, height = 0, turn, stand }] of Object.entries(scene.spots)) {
      const object = look ? makePerson(toAppearance(look)) : THINGS[thing]()
      const position: Vector = [at.x, height, at.z]
      stage.addSpot(name, object, position, { turn, stand, markerHeight: look ? 2.45 : 1.15 })
    }
    const people = Object.values(scene.spots).filter(({ look }) => look).map(({ at }) => ({ ...at, width: 0.6, depth: 0.6 }))
    stage.addPlayer(makePerson(toAppearance(player.look)), scene.player.at, { ...CAFE_ROOM, blocked: [...CAFE_ROOM.blocked, ...people] }, scene.player.turn)
    showWhoIsHere()
    stage.offer()
    stage.hold(true)
    stage.focus()
  }

  function showWhoIsHere(): void {
    const finished = scene.steps.slice(0, Math.max(0, step)).map(({ conversation }) => conversation)
    for (const [name, { arrivesAfter }] of Object.entries(scene.spots)) stage.show(name, !arrivesAfter || finished.includes(arrivesAfter))
  }

  function talk(spot?: string): void {
    const { conversation } = scene.steps[step]!
    places.hidden = true
    stage.offer()
    stage.hold(true)
    if (spot) stage.focus(spot)
    dialogue.open(conversations[conversation]!, voices[conversation]!)
  }

  async function changeScene(next: StoryScene): Promise<void> {
    canvas.classList.add('fading')
    await new Promise((resolve) => setTimeout(resolve, 700))
    scene = next
    step = -1
    setScene()
    canvas.classList.remove('fading')
    await new Promise((resolve) => setTimeout(resolve, 700))
    nextStep()
  }

  function nextStep(): void {
    step += 1
    const next = scene.steps[step]
    if (!next) {
      const nextScene = scenes[scenes.indexOf(scene) + 1]
      if (nextScene) {
        void changeScene(nextScene)
        return
      }
      stage.focus()
      showCard({ small: `${episode}『${title}』`, title: 'つづく', english: 'To be continued', button: 'もういちど', onClick: () => location.reload() })
      return
    }
    showWhoIsHere()
    if (next.at === undefined || next.alone) {
      if (next.at === undefined) stage.focus()
      talk(next.at)
      return
    }
    stage.focus()
    goButton.replaceChildren(renderPlain(scene.spots[next.at]!.label))
    places.hidden = false
    stage.offer(next.at)
    stage.hold(false)
    goButton.focus()
  }

  setScene()
  afterTalking = nextStep
  showCard({ small: episode, title, english: titleEnglish, button: 'はじめる', onClick: nextStep })
}

function toAppearance({ clothes, apron, hair, hairStyle }: PersonLook) {
  const color = (hex: string) => Number.parseInt(hex.slice(1), 16)
  return { clothes: color(clothes), hair: color(hair), hairStyle, ...(apron && { apron: color(apron) }) }
}

function showCard({ small, title, english, button, onClick }: { small: string; title: string; english: string; button: string; onClick: () => void }): void {
  find(card, '.episode').replaceChildren(renderPlain(small))
  find(card, 'h1').replaceChildren(renderPlain(title))
  find(card, '.card-english').textContent = english
  const start = find<HTMLButtonElement>(card, 'button')
  start.textContent = button
  start.onclick = () => {
    card.hidden = true
    onClick()
  }
  card.hidden = false
  start.focus()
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

setUpSwitch('furigana', true)
setUpSwitch('english', false)
setUpSwitch('listen-first', false, (on) => (dialogue.listenFirst = on))
setUpSwitch('dictation', false, (on) => (dialogue.dictation = on))
setUpSwitch('sound', true, (on) => {
  dialogue.sound = on
  for (const id of ['listen-first', 'dictation']) find<HTMLInputElement>(document, `#${id}`).disabled = !on
})

const characters = new Set(story ? story.characters : Object.values(townVoices).map(({ character }) => character))
if (characters.size) find(document, '.credit').textContent = `こえ　${[...characters].map((name) => `VOICEVOX:${name}`).join('　')}`

const handlesEnter = (target: EventTarget | null) =>
  target instanceof HTMLButtonElement || (target instanceof HTMLInputElement && target.type === 'text')

// Buttons and the dictation box handle Enter themselves. preventDefault stops the same key press from
// also clicking the button that receives focus when the line changes.
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.repeat || !dialogue.isOpen || handlesEnter(event.target)) return
  event.preventDefault()
  dialogue.advance()
})
