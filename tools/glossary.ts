/**
 * Copies the meanings of the game's words out of JMdict. Run it with "npm run glossary".
 * It downloads the newest dictionary each time, because the licence asks for regular updates.
 * To reuse a dictionary already on disk: node tools/glossary.ts <jmdict-eng.json>
 * For a story in another folder: CONTENT=private/story npm run glossary
 *
 * content/words.json picks the entry and the sense by hand. The same spelling can be many
 * words (は is also "tooth"), so an automatic lookup would show wrong meanings.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { Meaning } from '../src/meaning.ts'

const LATEST = 'https://api.github.com/repos/scriptin/jmdict-simplified/releases/latest'
const MAX_GLOSSES = 3
const content = resolve(process.env.CONTENT ?? 'content')
const choices: Record<string, { entry: string; sense: number }> = JSON.parse(readFileSync(join(content, 'words.json'), 'utf8'))

interface Entry {
  id: string
  kanji: { text: string }[]
  kana: { text: string }[]
  sense: { info: string[]; gloss: { text: string }[] }[]
}

interface Dictionary {
  dictDate: string
  words: Entry[]
}

async function fetchOk(url: string): Promise<Response> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  return response
}

async function downloadLatest(): Promise<Dictionary> {
  const release = (await (await fetchOk(LATEST)).json()) as { assets: { name: string; browser_download_url: string }[] }
  const asset = release.assets.find(({ name }) => /^jmdict-eng-\d.*\.tgz$/.test(name))
  if (!asset) throw new Error('The latest release has no English JMdict file')

  const folder = mkdtempSync(join(tmpdir(), 'jmdict-'))
  try {
    const archive = join(folder, 'jmdict.tgz')
    writeFileSync(archive, Buffer.from(await (await fetchOk(asset.browser_download_url)).arrayBuffer()))
    execFileSync('tar', ['-xzf', archive, '-C', folder])
    const file = readdirSync(folder).find((name) => name.endsWith('.json'))
    if (!file) throw new Error(`${asset.name} has no JSON file in it`)
    return JSON.parse(readFileSync(join(folder, file), 'utf8'))
  } finally {
    rmSync(folder, { recursive: true })
  }
}

function meaningOf(key: string, entry: Entry | undefined, senseNumber: number): Meaning {
  const spelling = key.replace(/^〜/, '').replace(/#\d+$/, '')
  const forms = [...(entry?.kanji ?? []), ...(entry?.kana ?? [])].map(({ text }) => text)
  const sense = entry?.sense[senseNumber - 1]
  if (!entry || !sense || !forms.includes(spelling)) {
    throw new Error(`words.json: "${key}" does not match its JMdict entry and sense`)
  }
  return {
    ...(/\p{Script=Han}/u.test(spelling) && { reading: entry.kana[0]!.text }),
    meaning: sense.gloss.slice(0, MAX_GLOSSES).map(({ text }) => text).join('; '),
    ...(sense.info.length > 0 && { note: sense.info.join('; ') }),
  }
}

const localFile = process.argv[2]
const dictionary: Dictionary = localFile ? JSON.parse(readFileSync(localFile, 'utf8')) : await downloadLatest()
const entries = new Map(dictionary.words.map((entry) => [entry.id, entry]))

const words = Object.fromEntries(
  Object.entries(choices).map(([key, { entry, sense }]) => [key, meaningOf(key, entries.get(entry), sense)]),
)
const glossary = {
  source: 'JMdict, © Electronic Dictionary Research and Development Group (https://www.edrdg.org/)',
  licence: 'CC BY-SA 4.0. This applies to this file, not to the code. https://www.edrdg.org/edrdg/licence.html',
  dictionaryDate: dictionary.dictDate,
  words,
}
writeFileSync(join(content, 'glossary.json'), `${JSON.stringify(glossary, null, 2)}\n`)
console.log(`${Object.keys(words).length} words from JMdict ${dictionary.dictDate}`)
