import { parseFurigana } from './furigana.ts'
import { parsePhrases, toKana } from './phrases.ts'

/** Small words written apart from the word before them. The longer ones come first. */
const PARTICLES: Record<string, string> = {
  じゃない: ' janai', だろう: ' darou', でした: ' deshita', んです: ' n desu', んだ: ' n da', です: ' desu', から: ' kara', だけ: ' dake', って: ' tte', かな: ' kana', さん: '-san',
  は: ' wa', へ: ' e', が: ' ga', を: ' o', に: ' ni', で: ' de', と: ' to', も: ' mo', の: ' no', か: ' ka', よ: ' yo', ね: ' ne', な: ' na', だ: ' da',
}

const WHOLE_WORDS: Record<string, string> = {
  こんにちは: 'konnichiwa',
  ありがとうございます: 'arigatou gozaimasu',
  ありがとうございました: 'arigatou gozaimashita',
}

const PUNCTUATION: Record<string, string> = { '。': '.', '、': ',', '？': '?', '！': '!', '「': '“', '」': '”', '『': '“', '』': '”' }

const KANA: Record<string, string> = {}
const addRow = (kana: string, romaji: string) => romaji.split(' ').forEach((sound, index) => (KANA[[...kana][index]!] = sound))
addRow('あいうえお', 'a i u e o')
addRow('かきくけこがぎぐげご', 'ka ki ku ke ko ga gi gu ge go')
addRow('さしすせそざじずぜぞ', 'sa shi su se so za ji zu ze zo')
addRow('たちつてとだぢづでど', 'ta chi tsu te to da ji zu de do')
addRow('なにぬねのまみむめも', 'na ni nu ne no ma mi mu me mo')
addRow('はひふへほばびぶべぼぱぴぷぺぽ', 'ha hi fu he ho ba bi bu be bo pa pi pu pe po')
addRow('らりるれろやゆよわをんゔ', 'ra ri ru re ro ya yu yo wa o n vu')
addRow('ぁぃぅぇぉゃゅょ', 'a i u e o ya yu yo')

const toHiragana = (text: string) => text.replace(/[ァ-ヴ]/g, (kana) => String.fromCharCode(kana.charCodeAt(0) - 0x60))

/**
 * Long vowels keep their kana spelling: きょう is "kyou" and コーヒー is "koohii".
 * は and へ are read as particles only by toRomaji, which knows the words.
 */
export function spell(kana: string): string {
  const letters = [...toHiragana(kana)]
  let romaji = ''
  let doubled = false
  letters.forEach((letter, index) => {
    if (letter === 'っ') {
      doubled = true
      return
    }
    if (letter === 'ー') {
      romaji += romaji.at(-1) ?? ''
      return
    }
    let sound = KANA[letter] ?? PUNCTUATION[letter] ?? letter
    if (/[ゃゅょ]/.test(letter)) {
      // き + ゃ is "kya", but し + ゃ is "sha".
      const start = romaji.slice(0, -1)
      romaji = start
      sound = /(sh|ch|j)$/.test(start) ? sound.slice(1) : sound
    } else if (/[ぁぃぅぇぉ]/.test(letter) && index > 0) {
      // ふ + ぁ is "fa" and て + ぃ is "ti".
      romaji = romaji.slice(0, -1)
    }
    if (letter === 'ん' && /[あいうえおやゆよ]/.test(letters[index + 1] ?? '')) sound = "n'"
    if (doubled && /^[a-z]/.test(sound)) sound = (sound.startsWith('ch') ? 't' : sound[0]!) + sound
    doubled = false
    romaji += sound
  })
  return romaji
}

/** One written word. The words of its phrase tell a particle from the same kana inside a word. */
function spellWord(markup: string, words: string[]): string {
  const [, opening, inside, closing] = markup.match(/^([「『]?)(.*?)([」』]?)$/)!
  let rest = toKana(inside!)
  const last = parseFurigana(inside!).at(-1)
  // A particle is never part of a kanji's reading: 人 ends in と too.
  const kanjiEnd = rest.length - (last && !last.reading ? last.text.length : 0)
  let particles = ''
  for (;;) {
    const particle = words.includes(rest) ? undefined : words.find((word) => word in PARTICLES && rest.endsWith(word) && rest !== word && rest.length - word.length >= kanjiEnd)
    if (!particle) break
    rest = rest.slice(0, -particle.length)
    particles = PARTICLES[particle] + particles
  }
  const start = rest in PARTICLES && words.includes(rest) ? PARTICLES[rest]!.trim() : (WHOLE_WORDS[rest] ?? spell(rest))
  return spell(opening!) + start + particles + spell(closing!)
}

/** The line in the same numbered phrases, so it can be coloured like the Japanese. */
export function toRomaji(markup: string, words: string[]): string {
  return parsePhrases(markup)
    .map(({ id, markup: phrase }) => {
      if (id === undefined) return spell(toKana(phrase)).replace(/(?<=[a-z])san(?=\W|$)/, '-san')
      const inPhrase = (words[id - 1] ?? '').split(' ').map((key) => key.replace(/#\d+$/, ''))
      if (inPhrase.includes('です') && inPhrase.includes('た')) inPhrase.unshift('でした')
      const spelled = phrase.split(' ').map((word) => spellWord(word, inPhrase))
      return `[${id}:${spelled.join(' ')}]`
    })
    .join('')
    .replace(/([.,?!”])(?=\[|[“a-z])/g, '$1 ')
    .replace(/(?<=[a-z\]])“/g, ' “')
}
