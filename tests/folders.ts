import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { Conversation } from '../src/conversation.ts'

/** content/, and the private story on a computer that has one. */
export const contentFolders = ['content', 'private/story'].filter((folder) => existsSync(folder))

export const readJson = (...path: string[]) => JSON.parse(readFileSync(join(...path), 'utf8'))

export const conversationsIn = (folder: string): { name: string; conversation: Conversation }[] =>
  readdirSync(join(folder, 'dialogue')).map((file) => ({ name: basename(file, '.json'), conversation: readJson(folder, 'dialogue', file) }))
