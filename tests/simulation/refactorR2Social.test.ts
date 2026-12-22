import { beforeAll, describe, expect, it, vi } from 'vitest'
import { createWorld } from '../../src/simulation/engine/createWorld'
import type * as ConversationModule from '../../src/simulation/social/conversation'
import type * as KnowledgeModule from '../../src/simulation/social/knowledge'
import {
  knowledgeWorld,
  MAX_SAMPLES,
  replayCandidates,
  replayConverse,
  replayShare,
  replaySocialize,
  runHashes,
  v22World,
  type ConverseArgs,
  type Fns,
  type Samples,
  type ShareArgs,
  type SocializeArgs,
} from './refactorR2SocialCases'

/**
 * R2-4 (T-046) split `advanceSocialize`, `endConversation`, `factCandidates` and `shareKnowledge`
 * into helpers. These hashes were taken on main at 4548a45, before the split, so they prove it
 * changed no result. Three exported functions are wrapped to keep a copy of some real inputs from
 * running worlds; the copies are replayed in `refactorR2SocialCases.ts`, also with changed inputs,
 * to reach branches no golden run reaches. `endConversation` is private: it is reached through
 * `advanceConversation` and `interruptConversation`.
 * D-089 (letter names) retook the hashes: with number names put back, the old ones still pass.
 */

const store = vi.hoisted(() => ({
  sampling: false,
  calls: { converse: 0 },
  samples: { socialize: [], converse: [], share: [] } as {
    socialize: unknown[]
    converse: unknown[]
    share: unknown[]
  },
}))

vi.mock('../../src/simulation/social/conversation', async (importOriginal) => {
  const actual = await importOriginal<typeof ConversationModule>()
  return {
    ...actual,
    advanceSocialize: (...args: SocializeArgs) => {
      if (store.sampling && store.samples.socialize.length < MAX_SAMPLES) {
        store.samples.socialize.push(structuredClone(args))
      }
      actual.advanceSocialize(...args)
    },
    advanceConversation: (...args: ConverseArgs) => {
      if (store.sampling && store.calls.converse++ % 11 === 0 && store.samples.converse.length < MAX_SAMPLES) {
        store.samples.converse.push(structuredClone(args))
      }
      actual.advanceConversation(...args)
    },
  }
})

vi.mock('../../src/simulation/social/knowledge', async (importOriginal) => {
  const actual = await importOriginal<typeof KnowledgeModule>()
  return {
    ...actual,
    shareKnowledge: (...args: ShareArgs) => {
      if (store.sampling && store.samples.share.length < MAX_SAMPLES) {
        store.samples.share.push(structuredClone(args))
      }
      return actual.shareKnowledge(...args)
    },
  }
})

const conversation = await vi.importActual<typeof ConversationModule>('../../src/simulation/social/conversation')
const knowledge = await vi.importActual<typeof KnowledgeModule>('../../src/simulation/social/knowledge')
const fns: Fns = {
  advanceSocialize: conversation.advanceSocialize,
  advanceConversation: conversation.advanceConversation,
  interruptConversation: conversation.interruptConversation,
  factCandidates: knowledge.factCandidates,
  shareKnowledge: knowledge.shareKnowledge,
}
const samples = store.samples as unknown as Samples

describe('same results after the R2-4 split of the social functions', () => {
  let sampledHashes: string[] = []

  // The sampling runs are here, not in the first test, so every replay test below can run alone.
  beforeAll(() => {
    store.sampling = true
    try {
      sampledHashes = [
        ...runHashes(v22World(1), [1500, 3000]),
        ...runHashes(knowledgeWorld(3), [1500]),
        ...runHashes(createWorld({ seed: 7 }), [1500]),
      ]
    } finally {
      store.sampling = false
    }
  }, 180_000)

  it('gives the same sampled worlds: v2.2 seed 1, heard facts seed 3, default seed 7', () => {
    // The v2.2 seed 1 hash at 3000 is its golden hash (see refactorR2Ai.test.ts): the wrappers change nothing.
    expect(sampledHashes).toEqual(['fb09d9c9', 'e36a6553', '84ef1c0b', 'e6cca58a'])
  })

  it('gives the same worlds with facts told early, seeds 2 and 4', { timeout: 120_000 }, () => {
    expect([...runHashes(knowledgeWorld(2), [800]), ...runHashes(knowledgeWorld(4), [800])]).toEqual(['a37ab840', 'bf33f0a4'])
  })

  it('gives the same default world, seed 11', { timeout: 120_000 }, () => {
    expect(runHashes(createWorld({ seed: 11 }), [1500])).toEqual(['b35bde7b'])
  })

  it('took enough samples', () => {
    expect([samples.socialize.length, samples.converse.length, samples.share.length]).toEqual([21, 36, 12])
  })

  it('gives the same invitations', { timeout: 120_000 }, () => {
    expect(replaySocialize(samples, fns)).toBe('362082a6')
  })

  it('gives the same conversation ends', { timeout: 120_000 }, () => {
    expect(replayConverse(samples, fns)).toBe('1c814d66')
  })

  it('gives the same fact candidates', { timeout: 120_000 }, () => {
    expect(replayCandidates(samples, fns)).toBe('a99638eb')
  })

  it('gives the same fact exchanges', { timeout: 120_000 }, () => {
    expect(replayShare(samples, fns)).toBe('168c8881')
  })
})
