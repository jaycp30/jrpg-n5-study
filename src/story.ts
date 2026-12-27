import type { Conversation } from './conversation.ts'
import type { Meaning } from './meaning.ts'
import type { Appearance } from './models.ts'
import type { Point } from './walking.ts'

/** Colours are written as "#rrggbb". */
export interface PersonLook {
  clothes: string
  apron?: string
  hair: string
  hairStyle: Appearance['hairStyle']
}

export interface StorySpot {
  /** On the button that walks there. */
  label: string
  /** A person has a look. Anything else is a thing. */
  look?: PersonLook
  thing?: 'paper' | 'smoke' | 'phone'
  /** Out of sight until this conversation is over. */
  arrivesAfter?: string
  at: Point
  height?: number
  turn?: number
  stand: Point
}

export interface StoryScene {
  board: string[]
  /** On the worktable: how many cups there are, and how many of them hold a pudding. */
  cups: number
  filled?: number
  player: { at: Point; turn?: number }
  spots: Record<string, StorySpot>
  /** Played in order. A step without a place starts by itself, and so does one marked alone. */
  steps: { conversation: string; at?: string; alone?: boolean }[]
}

/** One episode, read from the folder at /story. It has the same layout as content/, plus story.json. */
export interface StoryFile {
  episode: string
  title: string
  titleEnglish: string
  /** The name is the speaker of the player's lines. */
  player: { name: string; look: PersonLook }
  scenes: StoryScene[]
}

export interface LoadedStory extends StoryFile {
  conversations: Record<string, Conversation>
  /** Audio addresses in line order. Empty until the voices are made. */
  voices: Record<string, string[]>
  characters: string[]
  glossary: Record<string, Meaning>
}

async function read<T>(path: string): Promise<T | undefined> {
  const response = await fetch(`/story/${path}`, { cache: 'no-cache' })
  const isJson = response.headers.get('content-type')?.includes('json')
  return response.ok && isJson ? ((await response.json()) as T) : undefined
}

async function need<T>(path: string): Promise<T> {
  const file = await read<T>(path)
  if (!file) throw new Error(`The story has no ${path}`)
  return file
}

/** Nothing when no story is installed. The game then shows the town. */
export async function loadStory(): Promise<LoadedStory | undefined> {
  const story = await read<StoryFile>('story.json')
  if (!story) return undefined
  const names = [...new Set(story.scenes.flatMap(({ steps }) => steps.map(({ conversation }) => conversation)))]
  const [conversations, glossary, voices] = await Promise.all([
    Promise.all(names.map((name) => need<Conversation>(`dialogue/${name}.json`))),
    need<{ words: Record<string, Meaning> }>('glossary.json'),
    read<{ files: Record<string, string[]>; characters: string[] }>('voice/index.json'),
  ])
  return {
    ...story,
    conversations: Object.fromEntries(names.map((name, index) => [name, conversations[index]!])),
    voices: Object.fromEntries(names.map((name) => [name, (voices?.files[name] ?? []).map((file) => `/story/voice/${name}/${file}`)])),
    characters: voices?.characters ?? [],
    glossary: glossary.words,
  }
}
