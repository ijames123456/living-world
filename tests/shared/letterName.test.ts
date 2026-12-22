import { describe, expect, it } from 'vitest'
import { letterName } from '../../src/shared/utils/letterName'

describe('letterName', () => {
  it('counts like spreadsheet columns', () => {
    const numbers = [1, 26, 27, 52, 53, 702, 703]
    expect(numbers.map(letterName)).toEqual(['A', 'Z', 'AA', 'AZ', 'BA', 'ZZ', 'AAA'])
  })
})
