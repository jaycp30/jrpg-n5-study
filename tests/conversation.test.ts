import { describe, expect, it } from 'vitest'
import { allLines, isChoice, Story, type Choice, type Conversation, type Line } from '../src/conversation.ts'
import { contentFolders, conversationsIn, readJson } from './folders.ts'

const line = (text: string): Line => ({ text, words: [], english: '' })
const choice: Choice = {
  replies: [
    { lines: [line('good'), line('smile')] },
    { lines: [line('kind'), line('thanks')] },
    { again: true, lines: [line('confused'), line('explains')] },
  ],
}
const conversation: Conversation = { lines: [line('question'), choice, line('end')] }

/** Plays to the end, taking these replies in order. */
function play(...picks: number[]): string[] {
  const story = new Story(conversation)
  const seen: string[] = []
  while (story.current) {
    const { line: number, of } = story.position
    if (isChoice(story.current)) {
      seen.push(`choose ${number}/${of}`)
      story.choose(story.current.replies[picks.shift()!]!)
    } else {
      seen.push(`${story.current.text} ${number}/${of}`)
      story.next()
    }
  }
  return seen
}

describe('a conversation with a choice', () => {
  it('continues with the reaction to the chosen reply', () => {
    expect(play(0)).toEqual(['question 1/4', 'choose 2/4', 'good 2/4', 'smile 3/4', 'end 4/4'])
    expect(play(1)).toEqual(['question 1/4', 'choose 2/4', 'kind 2/4', 'thanks 3/4', 'end 4/4'])
  })

  it('asks again after a misunderstanding, as often as needed, without changing the count', () => {
    const detour = ['confused 2/4', 'explains 2/4', 'choose 2/4']
    expect(play(2, 2, 0)).toEqual(['question 1/4', 'choose 2/4', ...detour, ...detour, 'good 2/4', 'smile 3/4', 'end 4/4'])
  })

  it('does not change the conversation it was given', () => {
    play(2, 1)
    expect(conversation.lines).toHaveLength(3)
  })

  it('lists every line once for the voices', () => {
    expect(allLines(conversation).map(({ text }) => text)).toEqual(['question', 'good', 'smile', 'kind', 'thanks', 'confused', 'explains', 'end'])
  })
})

const conversations = contentFolders.flatMap((folder) => conversationsIn(folder).map((one) => ({ ...one, folder })))

describe.each(conversations)('choices in $folder/$name', ({ folder, conversation: { lines } }) => {
  const player = folder === 'content' ? 'わたし' : readJson(folder, 'story.json').player.name

  it('follow a line, offer a way forward, and are the same length', () => {
    lines.forEach((step, index) => {
      if (!isChoice(step)) return
      expect(index).toBeGreaterThan(0)
      expect(isChoice(lines[index - 1]!)).toBe(false)
      expect(step.replies.filter(({ again }) => !again).length).toBeGreaterThanOrEqual(2)
      expect(new Set(step.replies.map((reply) => reply.lines.length)).size).toBe(1)
      for (const reply of step.replies) expect(reply.lines[0]!.speaker).toBe(player)
    })
  })
})
