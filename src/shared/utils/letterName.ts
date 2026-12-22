const LETTERS = 26
const CODE_A = 65

/**
 * Turns a person number into a letter name, like spreadsheet columns: A..Z, AA..ZZ, AAA...
 * @param number whole number, 1 or more.
 * @returns the letter name, unique for each number.
 */
export function letterName(number: number): string {
  let rest = number
  let name = ''
  while (rest > 0) {
    const digit = (rest - 1) % LETTERS
    name = String.fromCodePoint(CODE_A + digit) + name
    rest = Math.trunc((rest - 1) / LETTERS)
  }
  return name
}
