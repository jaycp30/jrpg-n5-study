import { describe, expect, it } from 'vitest'
import { allLines } from '../src/conversation.ts'
import { spell, toRomaji } from '../src/romaji.ts'
import { contentFolders, conversationsIn } from './folders.ts'

describe('spell', () => {
  it.each([
    ['きょう', 'kyou'],
    ['コーヒー', 'koohii'],
    ['しゃしん', 'shashin'],
    ['じゃあ', 'jaa'],
    ['カフェ', 'kafe'],
    ['ちょっと', 'chotto'],
    ['こっち', 'kotchi'],
    ['あっ', 'a'],
    ['さんぷんあと', "sanpun'ato"],
  ])('%s is %s', (kana, romaji) => expect(spell(kana)).toBe(romaji))
})

describe('toRomaji', () => {
  it.each([
    ['[1:{私|わたし}は] [2:{紙|かみ}を] [3:{見|み}た]。', ['私 は', '紙 を', '見る た'], '[1:watashi wa] [2:kami o] [3:mita].'],
    ['[1:こんにちは]。', ['こんにちは'], '[1:konnichiwa].'],
    ['ハルさん、[1:はい]。', ['はい'], 'haru-san, [1:hai].'],
    ['[1:いい {人|ひと}だと] [2:{思|おも}った]。', ['いい 人 だ と', '思う た'], '[1:ii hito da to] [2:omotta].'],
    ['「[1:も]」？ [2:まあ]。', ['も', 'まあ'], '“[1:mo]”? [2:maa].'],
  ])('%s', (markup, words, romaji) => expect(toRomaji(markup, words)).toBe(romaji))

  it.each(contentFolders)('spells every line in %s without leaving any Japanese', (folder) => {
    for (const { conversation } of conversationsIn(folder)) {
      for (const { text, words } of allLines(conversation)) {
        expect(toRomaji(text, words)).not.toMatch(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー、。？！「」『』]/u)
      }
    }
  })
})
