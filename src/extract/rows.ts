import type { ExtractedBloc } from './model'
import { splitNotes, templateEnd } from './markup'

/**
 * The rows of a composition field, with whatever is nested under them set aside.
 *
 * A composition is a list of blocs, and an editor who wants to say what a bloc
 * is made of has three places to put it: a footnote hung on the row, a
 * collapsed list whose title IS the row, or a deeper bullet. In all three the
 * seats inside were already counted by the row outside, and a model asked to
 * notice that does so most of the time, which is not often enough. Latvia
 * published 141 seats in a chamber of 100.
 *
 * So the separation is made here, from the markup's own structure, before a
 * model sees anything. Nothing in this file compares a total with the size of
 * the chamber: DECISIONS.md records what happened when a rule did that.
 */

export interface SeatRow {
  name: string
  /** The wikilink target, when the row links one. */
  article?: string
  seats: number
}

/** A bloc that is seated, and the parties its seats belong to. */
export interface Detail {
  parent: SeatRow
  members: SeatRow[]
}

/** A named group whose member parties are what is seated. */
export interface Group {
  name: string
  members: SeatRow[]
}

export interface SeparatedRows {
  /** The field with only its own rows left in it: what the model reads. */
  text: string
  details: Detail[]
  groups: Group[]
}

/** `(41)`, or `([[Andris Skride|1]])` where a lone member is linked by name. */
const COUNT = /\(\s*(?:\[\[[^\]|]*\|)?\s*(?!\d{4}\s*(?:\]\])?\s*\))(\d[\d,]*)\s*(?:\]\])?\s*\)/g

/** A side of the chamber, which is a header however it is marked up. */
const SIDE =
  /^(?:the\s+)?(?:(?:governing|ruling|government|opposition|majority|minority|parliamentary)\b|cabinet\b|confidence\b|support(?:ed|ing)?\b|supply\b|backing\b|cross-?bench|neutral\b)|(?<![-–])\b(?:cabinet|government|coalition government|opposition)$/i

/** What an inline template prints, for the few that sit inside a row's name. */
const printed = (template: string): string => {
  const [name = '', ...args] = template.split('|').map(part => part.trim())
  const plain = args.filter(arg => !/^\w+\s*=/.test(arg))
  if (/^(?:nowrap|nobr|small|abbr|party index link)$/i.test(name)) return plain[0] ?? ''
  if (/^lang$/i.test(name)) return plain[1] ?? ''
  if (/^(?:interlanguage link|ill)$/i.test(name)) {
    return args.find(arg => /^lt\s*=/.test(arg))?.replace(/^lt\s*=\s*/, '') ?? plain[0] ?? ''
  }
  // Colour boxes, legends and flags are decoration.
  return ' '
}

const flatten = (text: string): string => {
  let flat = text.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
  for (let before = ''; before !== flat; ) {
    before = flat
    flat = flat.replace(/\{\{([^{}]*)\}\}/g, (_match, inner: string) => printed(inner))
  }
  return flat
    // `{{nowrap|Name (15)}}` was cut at the count, so its opening is left over.
    .replace(/\{\{\s*\w+\s*\|/g, ' ')
    .replace(/'{2,}/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

interface Line {
  depth: number
  row?: SeatRow
  /** Where the count sits in the raw line, so it can be taken off. */
  count?: { from: number; to: number }
}

const readLine = (raw: string): Line => {
  const prefix = /^\s*(?:\|\s*(?:title\s*=)?\s*)?([*:#]*)\s*/.exec(raw)!
  const depth = prefix[1]!.length
  const body = raw.slice(prefix[0].length)
  const found = [...body.matchAll(COUNT)].at(-1)
  if (!found) return { depth }

  const label = body.slice(0, found.index)
  const name = flatten(label).replace(/[\s:–—-]+$/, '')
  if (!name) return { depth }
  // `;Opposition`, `'''Opposition'''` and a bare "Opposition" are all headers.
  const bold = /^(?:\{\{[^{}]*\}\}\s*)*'''/.test(body)
  if (/^\s*;/.test(raw) || bold || SIDE.test(name)) return { depth }

  const article = (
    /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/.exec(label) ??
    /\{\{\s*party index link\s*\|\s*([^{}|]+)/i.exec(label)
  )?.[1]?.trim()
  const from = prefix[0].length + found.index
  return {
    depth,
    row: { name, ...(article ? { article } : {}), seats: Number(found[1]!.replace(/,/g, '')) },
    count: { from, to: from + found[0].length },
  }
}

/** Every bloc a stretch of markup lists with a seat count, headers excluded. */
export const seatRows = (markup: string): SeatRow[] =>
  markup.split('\n').flatMap(line => readLine(line).row ?? [])

const total = (rows: SeatRow[]): number => rows.reduce((sum, row) => sum + row.seats, 0)

const sameBloc = (a: SeatRow, b: SeatRow): boolean =>
  a.name === b.name || (!!a.article && a.article === b.article)

const lineAt = (text: string, at: number): string => {
  const from = text.lastIndexOf('\n', at - 1) + 1
  const to = text.indexOf('\n', at)
  return text.slice(from, to < 0 ? undefined : to)
}

/** The bulleted rows of a footnote. A sentence with a number in it is not one. */
const footnoteMembers = (parent: SeatRow, body: string): SeatRow[] => {
  const { text, notes } = splitNotes(body)
  const own = text
    .split('\n')
    .filter(line => /^\s*[*:]/.test(line))
    .flatMap(line => readLine(line).row ?? [])
    // Italy's footnote opens by restating the row it hangs on.
    .filter(row => !(sameBloc(row, parent) && row.seats === parent.seats))
  const deeper = notes.flatMap(note => {
    const holder = readLine(lineAt(text, note.at)).row
    return holder && sameBloc(holder, parent) && holder.seats === parent.seats
      ? footnoteMembers(parent, note.body)
      : []
  })
  return [...own, ...deeper]
}

/** Split a template's arguments at its own pipes, not at those nested in it. */
const argumentsOf = (template: string): string[] => {
  const inner = template.slice(2, -2)
  const parts: string[] = []
  let depth = 0
  let from = 0
  for (let index = 0; index < inner.length; index++) {
    const pair = inner.slice(index, index + 2)
    if (pair === '{{' || pair === '[[') {
      depth++
      index++
    } else if (pair === '}}' || pair === ']]') {
      depth--
      index++
    } else if (inner[index] === '|' && depth === 0) {
      parts.push(inner.slice(from, index))
      from = index + 1
    }
  }
  return [...parts, inner.slice(from)].slice(1)
}

/** A heading that says how small its parties are, which is no organisation. */
const TALLY = /^(?:others?$|(?:other|minor|small(?:er)?) parties\b|parties with\b)|\bseats each\b/i

/** `{{Collapsible list}}` whose title is itself a bloc with a count. */
const openCollapsed = (source: string, details: Detail[]): string => {
  const opener = /\{\{\s*collapsible list\s*(?=\|)/gi
  let text = ''
  let cursor = 0
  for (let match = opener.exec(source); match; match = opener.exec(source)) {
    const end = templateEnd(source, match.index)
    const parts = argumentsOf(source.slice(match.index, end))
    const title = parts.find(part => /^\s*title\s*=/i.test(part))?.replace(/^\s*title\s*=\s*/i, '')
    const parent = title ? readLine(title.trim()).row : undefined
    if (!title || !parent) continue
    const inside = parts.filter(part => !/^\s*[\w ]+=/.test(part))
    const members = inside.flatMap(seatRows)
    // Only where the list is complete: otherwise the heading holds the rest.
    if (TALLY.test(parent.name) && total(members) === parent.seats) {
      text += `${source.slice(cursor, match.index)}${inside.join('\n').trim()}`
      cursor = end
      opener.lastIndex = end
      continue
    }
    text += `${source.slice(cursor, match.index)}* ${title.trim()}`
    if (members.length) details.push({ parent, members })
    cursor = end
    opener.lastIndex = end
  }
  return text + source.slice(cursor)
}

/**
 * Bullets nested under a bloc's own bullet.
 *
 * Where they list what it is made of, the parties are seated and the group is
 * their heading, which is the choice already made for Kenya's alliances. Where
 * they only remark on a corner of it, they cannot stand in for it: Kyrgyzstan
 * says two of Eldik's seventeen belong to another party, and seating the two
 * in place of the seventeen would lose fifteen people.
 *
 * Half is the line between a list and a remark, and not "exactly equal",
 * because group totals are kept by hand: Kenya's two alliances are given as 179
 * and 158 over parties that sum to 176 and 161, and it is the parties that add
 * up to the 337 in the header above them.
 */
const openNested = (source: string, details: Detail[], groups: Group[]): string => {
  const raw = source.split('\n')
  const lines = raw.map(readLine)
  const out: string[] = []
  for (let index = 0; index < raw.length; index++) {
    const { depth, row, count } = lines[index]!
    let end = index + 1
    while (end < raw.length && (lines[end]!.depth > depth || !raw[end]!.trim())) end++
    const nested = lines.slice(index + 1, end).filter(line => line.depth > depth)
    const shallowest = Math.min(...nested.map(line => line.depth))
    const members = nested.flatMap(line => (line.depth === shallowest && line.row) || [])
    if (depth === 0 || !row || !count || !members.length) {
      out.push(raw[index]!)
      continue
    }
    if (total(members) >= row.seats / 2) {
      groups.push({ name: row.name, members })
      out.push(`${raw[index]!.slice(0, count.from)}${raw[index]!.slice(count.to)}`.trimEnd())
      continue
    }
    details.push({ parent: row, members })
    out.push(raw[index]!)
    index = end - 1
  }
  return out.join('\n')
}

const asBullet = ({ name, article, seats }: SeatRow): string =>
  `* ${article ? `[[${article}|${name}]]` : name} (${seats})`

export const separateDetail = (field: string): SeparatedRows => {
  const details: Detail[] = []
  const groups: Group[] = []
  const { text, notes } = splitNotes(field)
  /** Headings whose footnote is the list itself. */
  const opened: { line: string; members: SeatRow[] }[] = []
  for (const note of notes) {
    const parent = readLine(lineAt(text, note.at)).row
    if (!parent) continue
    const members = footnoteMembers(parent, note.body)
    if (TALLY.test(parent.name) && total(members) === parent.seats) {
      opened.push({ line: lineAt(text, note.at), members })
      continue
    }
    // More seats than the row it explains is not a breakdown of that row.
    if (members.length && total(members) <= parent.seats) details.push({ parent, members })
  }
  const listed = text
    .split('\n')
    .map(line => opened.find(heading => heading.line === line)?.members.map(asBullet).join('\n') ?? line)
    .join('\n')
  return { text: openNested(openCollapsed(listed, details), details, groups), details, groups }
}

export interface DetailedBloc extends ExtractedBloc {
  members?: SeatRow[]
}

/**
 * Put the set-aside parties back on the blocs the model returned.
 *
 * Matched on the seat count as well as the name, because one chamber can list
 * "Independent" on both sides of the house.
 */
export const attachDetail = (
  blocs: ExtractedBloc[],
  { details, groups }: Pick<SeparatedRows, 'details' | 'groups'>
): DetailedBloc[] => {
  const matches = (bloc: ExtractedBloc, row: SeatRow) =>
    bloc.seats === row.seats && sameBloc(bloc, row)
  return blocs.map(bloc => {
    const members = details.filter(detail => matches(bloc, detail.parent)).flatMap(d => d.members)
    const group = groups.find(({ members: rows }) => rows.some(row => matches(bloc, row)))
    return {
      ...bloc,
      ...(group && !bloc.alliance ? { alliance: group.name } : {}),
      ...(members.length ? { members } : {}),
    }
  })
}

const STATES_SIDE =
  /\b(?:govern\w*|ruling|cabinet|coalition|opposition|majority|minority|confidence|supply|support\w*|backing|cross-?bench\w*)\b/i
const OTHERS = /^others?\b/i

/**
 * Leave a bloc on a side only where the source put it on one.
 *
 * Asked for a standing, the model supplies one, and where the markup is a plain
 * list it supplies what it believes. Serbia's two rival lists were both
 * published as the government. A party with "Opposition" in its name says
 * nothing about where it sits, so only lines that are not rows are read.
 */
export const onStatedSides = <Bloc extends ExtractedBloc>(
  blocs: Bloc[],
  text: string,
  /** In a one-party state a plain list still says who governs. */
  oneParty = false
): Bloc[] => {
  let stated = oneParty
  let others = false
  const sideless: SeatRow[] = []
  for (const raw of text.split('\n')) {
    // The infobox's own next fields follow the rows.
    if (/^\s*\|\s*\w+\s*=/.test(raw)) continue
    const { row } = readLine(raw)
    if (row) {
      if (others) sideless.push(row)
      continue
    }
    // Tuvalu's two sides are legends, which `flatten` takes for decoration. A
    // colour lookup is one, and names parties, so those still go.
    const heading = flatten(
      raw
        .replace(/\{\{\s*party color\s*\|[^{}]*\}\}/gi, '')
        .replace(/\{\{\s*legend\s*\|[^|{}]*\|/gi, '')
    ).replace(/^[\s*:;#|]+/, '')
    if (STATES_SIDE.test(heading)) {
      stated = true
      others = false
    } else if (OTHERS.test(heading)) others = true
  }
  return blocs.map(bloc => {
    if (!['government', 'backing', 'opposition'].includes(bloc.standing)) return bloc
    const unplaced =
      !stated || sideless.some(row => row.seats === bloc.seats && sameBloc(row, bloc))
    return unplaced ? { ...bloc, standing: 'non_attached' } : bloc
  })
}
