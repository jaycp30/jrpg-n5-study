import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Actor, FACES, Leaves, Prop, Puffs, windAt } from '../src/acting.ts'
import { allLines } from '../src/conversation.ts'
import { HAIR_STYLES, hairGeometry } from '../src/hair.ts'
import { makePerson } from '../src/models.ts'
import { contentFolders, conversationsIn, readJson } from './folders.ts'

const FRAME = 1 / 30
const run = (thing: { update(seconds: number, still: boolean): boolean }, seconds: number, still = false) =>
  Array.from({ length: Math.round(seconds / FRAME) }, () => thing.update(FRAME, still)).filter(Boolean).length
const person = () => makePerson({ clothes: 0xffffff, hair: 0x000000, hairStyle: 'bob' })
const faceOf = (someone: THREE.Object3D) => FACES.filter((face) => someone.getObjectByName(face)!.visible)

describe('a person', () => {
  it('shows one face at a time and goes back to the usual one', () => {
    const someone = person()
    const actor = new Actor(someone, 'sad')
    expect(faceOf(someone)).toEqual(['sad'])
    actor.act('happy')
    expect(faceOf(someone)).toEqual(['happy'])
    actor.rest()
    expect(faceOf(someone)).toEqual(['sad'])
  })

  it('blinks now and then, and needs only a few drawings for it', () => {
    const drawings = run(new Actor(person()), 60)
    expect(drawings).toBeGreaterThan(10)
    expect(drawings).toBeLessThan(80)
  })

  it('ends a gesture in the position it started from', () => {
    const someone = person()
    const actor = new Actor(someone)
    const pose = () => [someone.getObjectByName('head')!, ...someone.getObjectsByProperty('name', 'arm')].flatMap(({ rotation }) => [rotation.x, rotation.z])
    const before = pose()
    for (const isQuestion of [true, false, true, false]) {
      actor.talk(isQuestion)
      run(actor, 0.5)
      expect(pose()).not.toEqual(before)
      run(actor, 1.5)
      pose().forEach((angle, index) => expect(angle).toBeCloseTo(before[index]!))
    }
  })

  it('does not blink or gesture when less motion is wanted', () => {
    const actor = new Actor(person())
    actor.update(FRAME, true)
    actor.talk(false)
    expect(run(actor, 20, true)).toBe(0)
  })
})

it.each(HAIR_STYLES)('%s hair is one closed shape around the head', (hairStyle) => {
  const hair = hairGeometry(hairStyle)
  hair.computeBoundingBox()
  const { min, max } = hair.boundingBox!
  expect([...min.toArray(), ...max.toArray()].every(Number.isFinite)).toBe(true)
  expect(max.y).toBeGreaterThan(0.45)
  // In front of this, a lock would cover the eyes.
  expect(max.z).toBeLessThan(0.45)
})

describe('a thing', () => {
  it('comes back to its place after it was shown and shaken', () => {
    const thing = new THREE.Group()
    thing.position.set(1, 2, 3)
    thing.userData.showing = { lift: 1, grow: 2 }
    const prop = new Prop(thing)
    prop.act('show')
    prop.act('shake')
    run(prop, 2)
    expect(thing.position.y).toBeCloseTo(3)
    expect(thing.scale.x).toBeCloseTo(2)
    prop.rest()
    run(prop, 2)
    expect(thing.position.toArray()).toEqual([1, 2, 3])
    expect(thing.scale.x).toBe(1)
    expect(thing.rotation.z).toBeCloseTo(0)
    expect(run(prop, 1)).toBe(0)
  })

  it('refuses a move it cannot do', () => {
    expect(() => new Prop(new THREE.Group()).act('happy')).toThrow()
    expect(() => new Actor(person()).act('open')).toThrow()
  })
})

it('moves smoke in about 12 steps a second', () => {
  const smoke = new Puffs([new THREE.Object3D(), new THREE.Object3D()], 1)
  expect(run(smoke, 10)).toBeGreaterThan(80)
  expect(run(smoke, 10)).toBeLessThan(125)
})

describe.each(contentFolders.filter((folder) => folder !== 'content'))('moves in %s', (folder) => {
  const { scenes } = readJson(folder, 'story.json') as { scenes: { spots: Record<string, { look?: { hairStyle: string } }>; steps: { conversation: string }[] }[] }
  const conversations = new Map(conversationsIn(folder).map(({ name, conversation }) => [name, conversation]))

  it('give every person a hairstyle that exists', () => {
    for (const { spots } of scenes) for (const { look } of Object.values(spots)) if (look) expect(HAIR_STYLES).toContain(look.hairStyle)
  })

  it('only name people and things in that scene, with moves they can do', () => {
    for (const { spots, steps } of scenes) {
      const isPerson = new Map<string, boolean>([['player', true], ['door', false], ['board', false], ['coffee', false]])
      for (const [name, { look }] of Object.entries(spots)) isPerson.set(name, look !== undefined)
      for (const { conversation } of steps) {
        for (const { moves = {}, text } of allLines(conversations.get(conversation)!)) {
          for (const [name, move] of Object.entries(moves)) {
            expect(isPerson.has(name), `${name} in ${text}`).toBe(true)
            expect((FACES as readonly string[]).includes(move), `${name}: ${move} in ${text}`).toBe(isPerson.get(name))
          }
        }
      }
    }
  })
})

describe('the wind', () => {
  it('is calm most of the time and reaches things on the left first', () => {
    const moments = Array.from({ length: 900 }, (_, i) => windAt(i / 100, 0))
    expect(moments.filter((wind) => wind === 0).length).toBeGreaterThan(550)
    expect(Math.max(...moments)).toBeCloseTo(1)
    expect(windAt(2, -5)).toBeGreaterThan(windAt(2, 5))
  })

  it('moves leaves in a gust and puts them back after it', () => {
    const clump = new THREE.Object3D()
    clump.position.set(0.5, 2, 0)
    const leaves = new Leaves([clump])
    run(leaves, 3)
    expect(clump.position.x).toBeGreaterThan(0.5)
    run(leaves, 3)
    expect(clump.position.toArray()).toEqual([0.5, 2, 0])
    expect(clump.rotation.z).toBeCloseTo(0)
    expect(run(leaves, 2)).toBe(0)
  })

  it('leaves everything still when the player asked for less movement', () => {
    expect(run(new Leaves([new THREE.Object3D()]), 9, true)).toBe(0)
  })
})
