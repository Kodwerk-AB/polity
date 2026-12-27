import { expandTemplates, getArticle } from '../net/wiki'
import type { LeaderRole } from '../types/enums'
import { sameHuman } from '../resolve/names'
import { splitNotes } from './markup'

/**
 * The leaders named in a country's OWN article infobox.
 *
 * A third source, and the freshest of the three. Wikidata's country item
 * records who arrived and often never records who left; the office item is
 * maintained for some countries and abandoned for others. The country article
 * is the most-watched page a country has — measured across twelve states
 * including every one that was wrong, it had been edited within four days, and
 * it carried the correct current leader in every case.
 *
 * It is the only source that had Chad's Allamaye Halina and Iraq's Nizar Amidi,
 * both of which the structured routes miss by years.
 *
 * Returned as RAW TEXT for the model to read, not parsed here: the fields are
 * full of the things a human writes and a regex cannot survive — Somalia's
 * carries a stray `quote=`, Sudan's reads "Disputed by Hemedti of the RSF",
 * Burkina Faso lists the same man twice under two titles.
 */
export interface LeaderLines {
  text: string
  /** The same lines, parsed: what a rule can read without a model. */
  fields: LeaderField[]
  article: string
  revid: number
}

/**
 * The country article's own `government_type`, verbatim.
 *
 * The source that answers what Wikidata's P122 cannot. P122 returns NOTHING for
 * 39 countries and a bare "republic" for 21 more, which is why a third of the
 * dataset falls to `form: other`. This field is prose, maintained on the most
 * watched page a country has, and it says the part that matters:
 *
 *   Mali    — "Unitary presidential republic under a military junta"
 *   Eritrea — "one-party presidential republic under a totalitarian dictatorship"
 *   Cameroon— "presidential republic under an authoritarian dictatorship"
 *   Djibouti— "presidential republic under a hereditary dictatorship"
 *
 * Every one of those was `other` on the structured route.
 */
export const governmentTypeLine = async (articleTitle: string): Promise<string | undefined> => {
  const page = await getArticle(articleTitle)
  const raw = /^\s*\|\s*government_type\s*=\s*(.+)$/im.exec(page?.wikitext ?? '')?.[1]
  if (!raw) return undefined
  const text = raw
    .replace(/<ref[\s\S]*$/i, '')
    .replace(/\{\{[^}]*\}\}/g, ' ')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > 3 ? text.slice(0, 200) : undefined
}

const LEADER_FIELDS = /^[ \t]*\|[ \t]*(leader_(title|name)(\d*))[ \t]*=/gim

/**
 * A field's value, following it across newlines until its braces close.
 *
 * A line-anchored read loses any value written as a list. Andorra names its
 * co-princes as `{{plainlist|` with the two names on the LINES BELOW, so
 * taking the first line alone handed the model an empty template and it
 * reported the co-princes' personal representative instead. Switzerland's
 * Federal Council and the UAE's rulers are written the same way.
 *
 * Stops at the next `|` field at the start of a line once braces are balanced,
 * which is where the infobox's next parameter begins.
 */
const valueOf = (wikitext: string, from: number): string => {
  let depth = 0
  for (let index = from; index < wikitext.length; index++) {
    const pair = wikitext.slice(index, index + 2)
    if (pair === '{{' || pair === '[[') {
      depth++
      index++
      continue
    }
    if (pair === '}}' || pair === ']]') {
      depth--
      index++
      continue
    }
    if (depth <= 0 && wikitext[index] === '\n') {
      // The next infobox parameter, or the end of the box.
      const rest = wikitext.slice(index + 1)
      if (/^[ \t]*[|}]/.test(rest)) return wikitext.slice(from, index)
    }
  }
  return wikitext.slice(from)
}

/** One office line of the infobox: its title and whoever is written beside it. */
export interface LeaderField {
  title: string
  /** Everybody named, in the source's order. More than one is a joint office. */
  names: { name: string; article?: string }[]
  /** The source says outright that nobody holds it. */
  vacant: boolean
}

const plainText = (markup: string): string =>
  markup
    .replace(/<span[^>]*>\s*<\/span>/gi, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    // `{{nowrap|X}}` and `{{small|X}}` keep X; the wrapper is decoration.
    .replace(/\{\{\s*[^|{}]*\|/g, '')
    .replace(/\}\}/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/'{2,}/g, '')
    .replace(/\s+/g, ' ')
    .trim()

/** A linked name and the bracket after it, consumed together: the bracket says
 *  what the person is ("Chairwoman", "Vice president") and is not another one. */
const NAMED =
  /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\](?:\s|<[^>]+>|'')*(\((?:\[\[[^\]]*\]\]|[^()])*\))?/g

/** Every leader field with its raw value, footnotes separated out. */
const rawFields = (wikitext: string) => {
  // Comments go first, while line starts still mean something. A field can be
  // inside one, or follow one: Congo's `-->| leader_name2 =` was not seen as a
  // field at all, and its prime minister read as an office the country lacks.
  const source = wikitext.replace(/<!--[\s\S]*?-->/g, '')
  return [...source.matchAll(LEADER_FIELDS)].map(match => {
    const { text, notes } = splitNotes(valueOf(source, match.index! + match[0].length))
    return { opener: match[0].trim(), kind: match[2]!.toLowerCase(), key: match[3]!, text, notes }
  })
}

export const leaderFields = (wikitext: string): LeaderField[] => {
  const raw = rawFields(wikitext)
  return raw
    .filter(field => field.kind === 'title')
    .flatMap(({ key, text: title }) => {
      const value = raw.find(field => field.kind === 'name' && field.key === key)?.text.trim()
      if (!plainText(title)) return []
      // An office listed with nobody beside it still exists.
      if (!value) return [{ title: plainText(title), names: [], vacant: false }]
      const vacant = /^\(?vacant\b/i.test(plainText(value))
      const links = [...value.matchAll(NAMED)]
        .filter(link => !/vice|deput/i.test(link[3] ?? ''))
        .map(link => ({
          name: plainText(link[2] ?? link[1]!),
          article: link[1]!.replace(/&nbsp;/g, ' ').trim(),
        }))
      const unlinked = plainText(value).replace(/\s*\([^)]*\)/g, '')
      const names = vacant
        ? []
        : links.length
          ? links
          : unlinked && !/\{\{/.test(value)
            ? [{ name: unlinked }]
            : []
      return [{ title: plainText(title), names, vacant }]
    })
}

/**
 * Which office a title names, for the plain titles only.
 *
 * Used to decide that an office is EMPTY, so it is strict in one direction: a
 * title it does not recognise is left to the model. Four countries leave the
 * vice presidency vacant, and none of them is without a president.
 */
export const officeOf = (title: string): LeaderRole | undefined => {
  const plain = title.replace(/\s+of the republic$/i, '').trim()
  if (/^(?:transitional |interim |acting )?(?:president|monarch|king|queen|emperor|emir|sultan|supreme leader|head of state)$/i.test(plain)) {
    return 'head_of_state'
  }
  if (/^(?:transitional |interim |acting )?(?:prime minister|premier|chancellor|taoiseach|head of government)$/i.test(plain)) {
    return 'head_of_government'
  }
  return undefined
}

const HEADS_GOVERNMENT =
  /\b(?:prime minister|premier|chancellor|taoiseach|head of (?:the )?government)\b/i
const SECOND = /\b(?:deputy|vice|assistant|former|representatives?)\b/i

/**
 * Whether a title is a head of government's, with anything else beside it.
 *
 * Asked before an office the structured record lacks is FILLED. The model reads
 * a chief of cabinet, a chief minister or a foreign secretary as one, and in
 * Argentina, Sierra Leone, Turkmenistan and San Marino none of them outranks
 * the head of state who runs the government.
 */
export const headsGovernment = (title: string): boolean =>
  HEADS_GOVERNMENT.test(title) && !SECOND.test(title)

/**
 * Whoever holds an office equally with the person named for it.
 *
 * San Marino has two captains regent, Andorra two co-princes, Bosnia a
 * presidency of three. The infobox lists them on one line, and that is the
 * whole test, once the lines that list deputies are left out: Oman's sultan
 * is not one of its three deputy prime ministers.
 */
export const jointHolders = (fields: LeaderField[], holder: string): LeaderField['names'] => {
  const shared = fields.find(
    field =>
      field.names.length > 1 &&
      !SECOND.test(field.title) &&
      field.names.some(person => sameHuman(person.name, holder))
  )
  return shared?.names.filter(person => !sameHuman(person.name, holder)) ?? []
}

/** Longest a line's own text may be, and how much of a footnote comes along. */
const LINE_LIMIT = 260
const NOTE_LIMIT = 200

/**
 * The lines the model reads.
 *
 * Length is judged AFTER the footnotes come off. The limit exists to refuse a
 * field that is really a paragraph, and it was measuring citations: one long
 * `<ref>` deleted Haiti's prime minister and Guinea-Bissau's. A footnote's own
 * words follow in brief, because Sudan, Yemen and Libya name their rival
 * claimants nowhere else.
 */
export const linesFrom = (wikitext: string): string[] =>
  rawFields(wikitext).flatMap(({ opener, text, notes }) => {
    const value = text.replace(/\s+/g, ' ').trim()
    if (value.length >= LINE_LIMIT) return []
    const aside = notes
      .map(note => note.body.replace(/\s+/g, ' ').trim().slice(0, NOTE_LIMIT))
      .join(' ')
      .slice(0, NOTE_LIMIT)
    return [`${opener} ${value}${aside ? ` {{efn|${aside}}}` : ''}`]
  })

/** `{{Current leader|San Marino|Captains Regent}}`, `{{Current Canadian
 *  monarch}}`, `{{Incumbent VPOTUS}}` — a name kept in one shared place. */
const NAME_TEMPLATE = /\{\{\s*(?:current|incumbent)\b[^{}]*\}\}/gi

/**
 * Put the names in where the infobox defers to a template.
 *
 * San Marino's captains regent change every six months and its article never
 * does: it writes `{{current leader|San Marino|Captains Regent}}`, so the 2025
 * regents stayed published. Sixteen countries do the same. An expansion that
 * fails leaves the template in place, which the prompt already treats as
 * unreadable rather than absent.
 */
const withNames = async (wikitext: string): Promise<string> => {
  const templates = [
    ...new Set(
      rawFields(wikitext).flatMap(field => field.text.match(NAME_TEMPLATE) ?? [])
    ),
  ]
  if (!templates.length) return wikitext
  const expanded = await expandTemplates(templates)
  return templates.reduce(
    (text, template, index) =>
      expanded?.[index] ? text.replaceAll(template, expanded[index]!) : text,
    wikitext
  )
}

export const leaderLines = async (articleTitle: string): Promise<LeaderLines | undefined> => {
  const page = await getArticle(articleTitle)
  if (!page) return undefined
  const wikitext = await withNames(page.wikitext)
  const lines = linesFrom(wikitext)
  if (lines.length < 2) return undefined
  return {
    text: lines.slice(0, 14).join('\n'),
    fields: leaderFields(wikitext),
    article: page.title,
    revid: page.revid,
  }
}
