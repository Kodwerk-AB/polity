/**
 * Whether two names are the same person.
 *
 * The question is asked for one purpose: the country's article names somebody,
 * the structured record names somebody, and a wrong "yes" keeps a leader who
 * has left. It used to be answered by ANY word nearly matching ANY other with
 * at least two edits allowed, so "tok" matched "pak" and "de" matched "té".
 */

/** Letters that NFD does not decompose. */
const LETTERS: Record<string, string> = {
  ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i', ß: 'ss', æ: 'ae', œ: 'oe', ə: 'a',
}

/** Connectives and honorifics: they say nothing about who somebody is. */
export const PARTICLES = new Set([
  'al', 'el', 'ul', 'ad', 'as', 'at', 'bin', 'bint', 'ibn', 'ben', 'ould',
  'de', 'del', 'da', 'do', 'dos', 'das', 'di', 'du', 'la', 'le', 'los', 'las',
  'van', 'von', 'der', 'den', 'ter', 'zu', 'y', 'e', 'of', 'the', 'and',
])
const HONORIFICS = new Set([
  'king', 'queen', 'pope', 'emir', 'sultan', 'sheikh', 'prince', 'princess',
  'emperor', 'general', 'dr', 'sir', 'dame',
])

/** "Son of": the name after one is a parent's, not the person's own. */
const FILIAL = new Set(['bin', 'ibn', 'bint', 'binti'])

const ROMAN = /^(?=[ivx])x{0,3}(?:ix|iv|v?i{0,3})$/

/** Unaccented lowercase words. An apostrophe or okina joins; a hyphen splits. */
export const nameWords = (value: string): string[] =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[øłđðþıßæœə]/g, letter => LETTERS[letter]!)
    .replace(/['’‘ʻʼʿʾ`]/g, '')
    .replace(/[^a-z ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)

const distance = (a: string, b: string): number => {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        previous[j]! + 1,
        row[j - 1]! + 1,
        previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)
      )
    }
    previous = row
  }
  return previous[b.length]!
}

/** Edits a word may absorb. None below five letters: there, one edit is
 *  usually a different name — Kim/Kem, Shah/Shaw. */
const budget = (length: number): number =>
  length < 5 ? 0 : length < 6 ? 1 : length < 9 ? 2 : 3

/** The same word, spelled differently: Toqaev/Tokayev, Balen/Balendra. */
export const sameWord = (a: string, b: string): boolean => {
  if (a === b) return true
  const [short, long] = a.length <= b.length ? [a, b] : [b, a]
  if (short.length >= 5 && long.startsWith(short)) return true
  return distance(short, long) <= budget(short.length)
}

/** Consonants only. Romanised Arabic keeps them and varies everything else:
 *  Dabiba and Dbeibeh share fewer than half their letters. */
const skeleton = (word: string): string => word.replace(/[aeiouhwy]/g, '')

const similarity = (a: string, b: string): number =>
  1 - distance(a, b) / Math.max(a.length, b.length)

export const sameHuman = (a: string, b: string): boolean => {
  const parts = (value: string) => {
    // ", Crown Prince of Bahrain" and " of Belgium" are how Wikidata files a
    // royal, not part of what they are called.
    const words = nameWords(value.replace(/,.*$/, '').replace(/(\S)\s+of\s.*$/i, '$1'))
    return {
      // A lone "V" or "X" may be an initial, but only regnal names compare them.
      numeral: words.slice(1).find(word => ROMAN.test(word)),
      /** Whether it ends on a parent's name, as Mohammed bin Salman does. */
      patronymic: FILIAL.has(words.at(-2) ?? ''),
      /** What they themselves are called, where the name goes on to say whose
       *  child they are. */
      given: words.some(word => FILIAL.has(word))
        ? words.find(word => !HONORIFICS.has(word) && !PARTICLES.has(word))
        : undefined,
      words: words.filter(
        (word, index) =>
          !PARTICLES.has(word) && !HONORIFICS.has(word) && !(index > 0 && ROMAN.test(word))
      ),
    }
  }
  const left = parts(a)
  const right = parts(b)
  if (!left.words.length || !right.words.length) return false
  // Charles II is not Charles III.
  if (left.numeral && right.numeral && left.numeral !== right.numeral) return false

  // Brothers share everything after "bin". Asa'ad bin Tariq is not the Sultan.
  if (left.given && right.given && !sameWord(left.given, right.given)) return false

  // Word breaks are the least stable thing about a transliteration.
  if (left.words.join('') === right.words.join('')) return true

  // EVERY word of the shorter name has to find a partner in the longer one.
  // The longer may carry extra names, but a word left over on both sides is
  // what separates Abdel Fattah al-Burhan from Abdel Fattah el-Sisi and a
  // Déby from his father, however well the rest agrees.
  const [short, long] =
    left.words.length <= right.words.length
      ? [left.words, right.words]
      : [right.words, left.words]
  // One name alone is a given name or a surname. Matching it to the middle of
  // the other reads a patronymic as the person: Hamad is not Salman bin Hamad.
  if (short.length === 1 && long.length > 1) {
    const [only] = short
    // With a number it is a regnal name, so it can only be the given one:
    // Frederik X is not Mette Frederiksen.
    const [alone, full] = left.words === short ? [left, right] : [right, left]
    const givenOnly = !!alone.numeral || full.patronymic
    return (
      only!.length >= 5 &&
      (sameWord(only!, long[0]!) || (!givenOnly && sameWord(only!, long.at(-1)!)))
    )
  }
  const free = [...long]
  let anchored = false
  let exact = true
  for (const word of [...short].sort((x, y) => y.length - x.length)) {
    const best = free
      .map((other, index) => ({ other, index, score: similarity(word, other) }))
      .sort(
        (x, y) =>
          Number(sameWord(word, y.other)) - Number(sameWord(word, x.other)) || y.score - x.score
      )[0]
    if (!best) return false
    const strict = sameWord(word, best.other)
    // More may differ in a secondary word (Qasym/Kassym), but only in the
    // company of an anchor below. Half of it may where two other words agree
    // (Anura Kumara/Kurankan Dissanayake); with one, Iskandar became Anwar.
    const consonants = skeleton(word)
    const loose =
      best.score >= (short.length > 2 ? 0.5 : 0.6) || (consonants.length >= 3 && consonants === skeleton(best.other))
    if (!strict && !loose) return false
    if (strict && Math.min(word.length, best.other.length) >= 5) anchored = true
    if (word !== best.other) exact = false
    free.splice(best.index, 1)
  }
  // One short word never decides. Either a substantial word agrees, or the
  // names agree letter for letter across at least two words (To Lam).
  return anchored || (exact && short.length >= 2)
}
