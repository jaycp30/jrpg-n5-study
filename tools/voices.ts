/**
 * Makes one MP3 per dialogue line with VOICEVOX. Run it with "npm run voices".
 * It skips files that already exist and stops if VOICEVOX misreads a line. Then add "say" to the line.
 * For a story in another folder: CONTENT=private/story npm run voices
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { allLines, type Conversation } from '../src/conversation.ts'
import { voiceJob, type VoiceJob, type Voices } from './voice-files.ts'

interface AudioQuery {
  volumeScale: number
  accent_phrases: { moras: { text: string }[] }[]
}

interface Character {
  name: string
  styles: { name: string; id: number }[]
}

const ENGINE = process.env.VOICEVOX_URL ?? 'http://127.0.0.1:50021'
const content = resolve(process.env.CONTENT ?? 'content')
const dialogueFolder = join(content, 'dialogue')
const voiceFolder = join(content, 'voice')
const voices: Voices = JSON.parse(readFileSync(join(content, 'voices.json'), 'utf8'))

async function call(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(`${ENGINE}${path}`, init)
  if (!response.ok) throw new Error(`VOICEVOX ${path}: ${response.status} ${await response.text()}`)
  return response
}

async function waitForEngine(): Promise<void> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      await call('/version')
      return
    } catch {
      await sleep(1000)
    }
  }
  throw new Error(`VOICEVOX did not answer at ${ENGINE} within a minute`)
}

async function styleIds(): Promise<Map<string, number>> {
  const characters = (await (await call('/speakers')).json()) as Character[]
  return new Map(characters.flatMap(({ name, styles }) => styles.map((style) => [`${name}/${style.name}`, style.id])))
}

async function query(text: string, speaker: number): Promise<AudioQuery> {
  const parameters = new URLSearchParams({ text, speaker: String(speaker) })
  return (await call(`/audio_query?${parameters}`, { method: 'POST' })).json() as Promise<AudioQuery>
}

const reading = (audioQuery: AudioQuery) =>
  audioQuery.accent_phrases.flatMap(({ moras }) => moras.map(({ text }) => text)).join('')

async function makeAudio(job: VoiceJob, output: string, speaker: number): Promise<void> {
  const audioQuery = await query(job.text, speaker)
  const spoken = reading(audioQuery)
  const expected = [reading(await query(job.kana, speaker)), reading(await query(job.katakana, speaker))]
  if (!expected.includes(spoken)) {
    throw new Error(`Wrong reading for "${job.text}"\n  spoken:   ${spoken}\n  furigana: ${expected.join(' or ')}`)
  }

  const wav = await call(`/synthesis?speaker=${speaker}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...audioQuery, volumeScale: job.volume ?? audioQuery.volumeScale }),
  })
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', 'pipe:0', '-ac', '1', '-b:a', '64k', output], {
    input: Buffer.from(await wav.arrayBuffer()),
  })
  console.log(`${basename(output)}  ${job.character}  ${spoken}`)
}

await waitForEngine()
const ids = await styleIds()
const files: Record<string, string[]> = {}

for (const dialogueFile of readdirSync(dialogueFolder)) {
  const conversation: Conversation = JSON.parse(readFileSync(join(dialogueFolder, dialogueFile), 'utf8'))
  const folder = join(voiceFolder, basename(dialogueFile, '.json'))
  mkdirSync(folder, { recursive: true })

  const jobs = allLines(conversation).map((line, index) => voiceJob(voices, line, index))
  files[basename(dialogueFile, '.json')] = jobs.map(({ file }) => file)
  for (const job of jobs) {
    const output = join(folder, job.file)
    if (existsSync(output)) continue
    const speaker = ids.get(`${job.character}/${job.style}`)
    if (speaker === undefined) throw new Error(`VOICEVOX has no voice ${job.character}/${job.style}`)
    await makeAudio(job, output, speaker)
  }

  const current = new Set(jobs.map(({ file }) => file))
  for (const file of readdirSync(folder)) {
    if (file.endsWith('.mp3') && !current.has(file)) rmSync(join(folder, file))
  }
}

// The town's audio is bundled into the game. A story is read while the game runs, so it needs a list.
if (process.env.CONTENT) {
  const characters = [...new Set(Object.values(voices).map(({ character }) => character))]
  writeFileSync(join(voiceFolder, 'index.json'), `${JSON.stringify({ files, characters }, null, 2)}\n`)
}
