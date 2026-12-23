import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadLocale, saveLocale } from '../../src/app/locale'

/** A `localStorage` over a map. */
function memoryStorage() {
  const map = new Map<string, string>()
  return { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value) }
}

const blocked = () => {
  throw new Error('blocked')
}

describe('the chosen language', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('is Thai until one is chosen, then the chosen one', () => {
    vi.stubGlobal('localStorage', memoryStorage())
    expect(loadLocale()).toBe('th')
    saveLocale('en')
    expect(loadLocale()).toBe('en')
  })

  it('ignores a stored value that is not a language', () => {
    const storage = memoryStorage()
    storage.setItem('living-world:locale', 'fr')
    vi.stubGlobal('localStorage', storage)
    expect(loadLocale()).toBe('th')
  })

  it('stays usable when storage is blocked', () => {
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(loadLocale()).toBe('th')
    expect(() => saveLocale('en')).not.toThrow()
    expect(warn).toHaveBeenCalledOnce()
  })
})
