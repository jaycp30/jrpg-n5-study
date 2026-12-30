import '@fontsource/klee-one/400.css'
import '@fontsource/klee-one/600.css'
import './style.css'
import blankNotice from '../content/dialogue/blank-notice.json'
import cafe from '../content/dialogue/cafe.json'
import stationery from '../content/dialogue/stationery.json'
import sweets from '../content/dialogue/sweets.json'
import townGlossary from '../content/glossary.json'
import townVoices from '../content/voices.json'
import { FACES, type Face, type Move } from './acting.ts'
import { buildCafeRoom, CAFE_ROOM, makePaper, makePhone, makeSmoke, OUTSIDE, WHOLE_ROOM } from './cafe-room.ts'
import type { Conversation, Line } from './conversation.ts'
import { DialogueBox, find } from './dialogue.ts'
import { makePerson, type Vector } from './models.ts'
import { renderPlain, toPlainText } from './phrases.ts'
import { Portraits } from './portraits.ts'
import { KanjiProgress } from './progress.ts'
import { Stage } from './stage.ts'
import { Footsteps } from './footsteps.ts'
import { Music } from './music.ts'
import { Sounds } from './sounds.ts'
import { loadStory, type LoadedStory, type PersonLook, type StoryScene } from './story.ts'
import { buildTown, SQUARE } from './town.ts'
import { VoicePlayer, voicesFor } from './voice.ts'

const canvas = find<HTMLCanvasElement>(document, '#scene')
const places = find(document, '#places')
const card = find(document, '#card')
const progress = new KanjiProgress(find(document, '#kanji-met'))

const story = new URLSearchParams(location.search).has('town') ? undefined : await loadStory().catch((error) => {
  places.hidden = true
  showCard({ small: '', title: 'よみこめません', english: 'The story could not be loaded', button: 'もういちど', onClick: () => location.reload() })
  // Nothing below works without the story, so stop here. This also logs the reason.
  throw error
})

// The signs are drawn with this font, so it has to be ready first.
const signs = `カフェぶんぼうぐおかしコーヒーちゃケーキ${story?.scenes.flatMap(({ board }) => board).join('') ?? ''}`
await document.fonts.load('600 1em "Klee One"', signs).catch((error) => console.warn('Sign font missing', error))

const THINGS = { paper: makePaper, smoke: makeSmoke, phone: makePhone }

const footsteps = new Footsteps()
const sounds = new Sounds()
const music = new Music()
document.addEventListener('click', () => music.start(), { once: true })
const voicePlayer = new VoicePlayer((isSpeaking) => (music.speaking = isSpeaking))
let afterTalking = () => {}
let actOut = (_line: Line) => {}
let showNight = (_on: boolean) => {}
const dialogue = new DialogueBox(find(document, '#dialogue'), voicePlayer, story?.glossary ?? townGlossary.words, {
  onRead: (text) => progress.add(text),
  onLine: (line) => actOut(line),
  onClose: () => afterTalking(),
})
if (story) playStory(story)
else playTown()

const isQuestion = ({ text }: Line) => /(か。|[？?])$/.test(toPlainText(text))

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
    actOut = (line) => {
      if (line.speaker && line.speaker !== 'わたし') stage.talk(person, isQuestion(line))
    }
    dialogue.open(conversations[person]!, voicesFor(person))
  })
  buildTown(stage)
  showNight = (on) => stage.fadeToEvening(on ? 2 : 0)
  stage.offer(...Object.keys(conversations))
  for (const button of buttons) button.addEventListener('click', () => stage.goTo(button.dataset.person!))
}

function playStory({ episode, title, titleEnglish, player, scenes, conversations, voices, portraitPictures }: LoadedStory): void {
  let scene = scenes[0]!
  let step = -1
  let here = new Set<string>()
  let isSomeoneComing = false
  let isDoorOpen = false
  /** The person on the right in a conversation. */
  let partner: string | undefined
  const portraits = new Portraits(find(document, '#portraits'), portraitPictures)
  const stage = new Stage(canvas, WHOLE_ROOM, () => talk(), () => footsteps.step())
  const goButton = document.createElement('button')
  goButton.type = 'button'
  goButton.addEventListener('click', () => stage.goTo(scene.steps[step]!.at!))
  places.replaceChildren(goButton)
  places.hidden = true

  // Each scene of a story has its own time of day.
  find(document, '#night').parentElement!.hidden = true

  const turnButtons = find(document, '#turn')
  turnButtons.hidden = false
  // Keeps the focus where it was, so that Enter still moves the conversation on.
  turnButtons.addEventListener('mousedown', (event) => event.preventDefault())
  find(turnButtons, '.left').addEventListener('click', () => stage.turnRoom(-1))
  find(turnButtons, '.right').addEventListener('click', () => stage.turnRoom(1))
  document.addEventListener('keydown', ({ code, target, repeat, ctrlKey, metaKey, altKey }) => {
    const isTyping = target instanceof HTMLInputElement && target.type === 'text'
    if (repeat || ctrlKey || metaKey || altKey || isTyping) return
    if (code === 'KeyQ') stage.turnRoom(-1)
    if (code === 'KeyE') stage.turnRoom(1)
  })

  function setScene(): void {
    stage.clear()
    here = new Set()
    isSomeoneComing = false
    isDoorOpen = false
    stage.setEvening(scene.evening ?? 0)
    buildCafeRoom(stage, scene)
    for (const [name, { look, face, thing = 'paper', at, height = 0, turn, stand }] of Object.entries(scene.spots)) {
      const object = look ? makePerson(toAppearance(look)) : THINGS[thing]()
      const position: Vector = [at.x, height, at.z]
      stage.addSpot(name, object, position, { turn, stand, face, markerHeight: look ? 2.45 : 1.15 })
    }
    const people = Object.values(scene.spots).filter(({ look }) => look).map(({ at }) => ({ ...at, width: 0.6, depth: 0.6 }))
    stage.addPlayer(makePerson(toAppearance(player.look)), scene.player.at, { ...CAFE_ROOM, blocked: [...CAFE_ROOM.blocked, ...people] }, scene.player.turn)
    showWhoIsHere()
    stage.offer()
    stage.hold(true)
  }

  function showWhoIsHere(): void {
    const finished = scene.steps.slice(0, Math.max(0, step)).map(({ conversation }) => conversation)
    for (const [name, { arrivesAfter, look }] of Object.entries(scene.spots)) {
      if (here.has(name)) continue
      const isHere = !arrivesAfter || finished.includes(arrivesAfter)
      stage.show(name, isHere)
      if (!isHere) continue
      here.add(name)
      if (arrivesAfter && look) comeIn(name)
    }
  }

  function comeIn(name: string): void {
    isSomeoneComing = true
    act('door', 'open')
    stage.enter(name, OUTSIDE, () => {
      isSomeoneComing = false
      act('door', 'close')
    })
  }

  function act(name: string, move: Move): void {
    // The door may be open already, because the line before said so.
    if (name === 'door' && move === 'open' && isDoorOpen) return
    stage.act(name, move)
    sounds.play(name, move)
    if (name === 'door') isDoorOpen = move === 'open'
  }

  function rest(): void {
    if (isSomeoneComing) {
      stage.rest('door')
      return
    }
    stage.rest()
    isDoorOpen = false
  }

  actOut = (line) => {
    rest()
    const { speaker, moves = {} } = line
    const who = speaker === player.name ? 'player' : Object.keys(scene.spots).find((name) => scene.spots[name]!.name === speaker)
    if (speaker && who) stage.talk(who, isQuestion(line))
    for (const [name, move] of Object.entries(moves)) act(name, move)
    showPortraits(speaker && who, moves)
  }

  function showPortraits(speaking: string | undefined, moves: Record<string, Move>): void {
    if (!speaking) {
      portraits.hide()
      return
    }
    if (speaking !== 'player') partner = speaking
    const faces = ['player', partner].filter((name) => name !== undefined).map((name): [string, Face] => {
      const face = FACES.find((face) => face === moves[name])
      return [name, face ?? scene.spots[name]?.face ?? 'calm']
    })
    portraits.show(Object.fromEntries(faces), speaking)
  }

  function talk(): void {
    const { conversation, at } = scene.steps[step]!
    places.hidden = true
    stage.offer()
    stage.hold(true)
    stage.turnToPlayer(at)
    partner = at !== undefined && scene.spots[at]!.look ? at : undefined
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
      showCard({ small: `${episode}『${title}』`, title: 'つづく', english: 'To be continued', button: 'もういちど', onClick: () => location.reload() })
      return
    }
    showWhoIsHere()
    rest()
    stage.turnToPlayer()
    portraits.hide()
    if (next.at === undefined || next.alone) {
      talk()
      return
    }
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
setUpSwitch('romaji', false)
setUpSwitch('english', false)
setUpSwitch('listen-first', false, (on) => (dialogue.listenFirst = on))
setUpSwitch('dictation', false, (on) => (dialogue.dictation = on))
setUpSwitch('night', false, (on) => showNight(on))
const musicSwitch = find<HTMLInputElement>(document, '#music')
setUpSwitch('music', true, (on) => (music.on = on))
setUpSwitch('sound', true, (on) => {
  dialogue.sound = on
  footsteps.on = on
  sounds.on = on
  music.on = on && musicSwitch.checked
  for (const id of ['music', 'listen-first', 'dictation']) find<HTMLInputElement>(document, `#${id}`).disabled = !on
})

const characters = new Set(story ? story.characters : Object.values(townVoices).map(({ character }) => character))
if (story?.original) {
  const { title, author, url } = story.original
  const link = find<HTMLAnchorElement>(card, '.original a')
  link.textContent = `『${title}』${author}`
  link.href = url
  find(card, '.original').hidden = false
}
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
