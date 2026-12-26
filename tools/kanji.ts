/** Counts each kanji in content/novel-words.csv, without character names. Run it with "npm run kanji". */
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export function countKanji(csv: string): Record<string, number> {
  const [header, ...rows] = csv.trim().split('\n').map((row) => row.trim().split(','))
  const column = (name: string) => header!.indexOf(name)
  const [word, name, count] = [column('word'), column('name'), column('count')]
  const counts: Record<string, number> = {}
  for (const row of rows) {
    if (row[name]) continue
    for (const kanji of row[word]!.match(/\p{Script=Han}/gu) ?? []) counts[kanji] = (counts[kanji] ?? 0) + Number(row[count])
  }
  return counts
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const content = new URL('../content/', import.meta.url)
  const counts = countKanji(readFileSync(new URL('novel-words.csv', content), 'utf8'))
  writeFileSync(new URL('novel-kanji.json', content), `${JSON.stringify(counts)}\n`)
  console.log(`${Object.keys(counts).length} kanji`)
}
