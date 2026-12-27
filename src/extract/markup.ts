/**
 * The two kinds of footnote, taken out of wikitext without losing either.
 *
 * A `<ref>` is a citation: it says where a claim came from and never what the
 * claim is, so it is removed. An `{{efn}}` is a sentence, or a list, that an
 * editor moved out of the way, and it can carry the most important fact on the
 * line. So it is separated and handed back rather than deleted.
 */

/** Where a `{{…}}` opened at `from` ends, just past its closing braces. */
export const templateEnd = (text: string, from: number): number => {
  let depth = 0
  for (let index = from; index < text.length - 1; index++) {
    const pair = text.slice(index, index + 2)
    if (pair === '{{') {
      depth++
      index++
    } else if (pair === '}}') {
      depth--
      index++
      if (depth === 0) return index + 1
    }
  }
  return text.length
}

export const withoutCitations = (text: string): string =>
  text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<ref\b[^>]*\/>/gi, '')
    .replace(/<ref\b[^>]*>[\s\S]*?<\/ref>/gi, '')

const NOTE = /\{\{\s*(?:efn(?:-[a-z]+)?|refn|notetag|ref label)\s*(?=[|}])/gi

/** The body of a note template: its unnamed argument, without `name=` parts. */
const bodyOf = (template: string): string =>
  template
    .replace(/^\{\{[^|}]*\|?/, '')
    .replace(/\}\}$/, '')
    .replace(/^(?:\s*(?:name|group)\s*=\s*[^|{}]*(?:\||$))+/i, '')
    .replace(/\|\s*(?:name|group)\s*=\s*[^|{}]*$/i, '')
    .replace(/^\s*1\s*=/, '')

export interface Note {
  /** Where in the returned `text` the note was attached. */
  at: number
  body: string
}

/** Split a value into its own text and the notes hanging off it. */
export const splitNotes = (value: string): { text: string; notes: Note[] } => {
  const source = withoutCitations(value)
  const notes: Note[] = []
  let text = ''
  let cursor = 0
  NOTE.lastIndex = 0
  for (let match = NOTE.exec(source); match; match = NOTE.exec(source)) {
    text += source.slice(cursor, match.index)
    cursor = templateEnd(source, match.index)
    const body = bodyOf(source.slice(match.index, cursor))
    // `{{efn|name=x}}` only repeats a note defined elsewhere.
    if (body.trim()) notes.push({ at: text.length, body })
    NOTE.lastIndex = cursor
  }
  return { text: text + source.slice(cursor), notes }
}
