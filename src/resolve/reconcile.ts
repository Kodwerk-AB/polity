import { headsGovernment, jointHolders, officeOf, type LeaderField } from '../extract/leaders'
import type { ExtractedLeaders } from '../extract/model'
import type { GovernmentForm, LeaderRole } from '../types/enums'
import type { OfficeHolder, QID } from '../types/polity'
import { representationOf } from './leaders'
import { nameWords, sameHuman } from './names'

/**
 * Settle who holds each office, from the structured record and the article.
 *
 * The country's article names the officeholder; Wikidata supplies what a name
 * cannot. This used to run only where BOTH had an answer: a prime minister the
 * structured route lacked was dropped, and a presidency the article called
 * vacant kept whoever Wikidata last recorded. So an office can now be filled,
 * replaced or emptied, and each is a different statement in the output.
 */

/** What the country's own article says, read and resolved. */
export interface ArticleReading {
  /** The infobox lines, parsed by rule. */
  fields: LeaderField[]
  /** The model's reading of the same lines. */
  named: ExtractedLeaders
  /** Linked article title to Wikidata item, for PEOPLE only. */
  people: Map<string, QID>
  article: string
  revid: number
  retrieved: string
}

export interface Offices {
  head_of_state: OfficeHolder | null
  head_of_government: OfficeHolder | null
}

export interface ReconciledOffices extends Offices {
  /** Offices the article says exist and nobody holds. */
  vacant_offices: LeaderRole[]
}

/**
 * Text that is a description of an officeholder rather than one.
 *
 * The model is told not to return these, and this is the second line: Canada's
 * infobox holds `{{Current Canadian monarch}}`, and a stripped template reads
 * as the perfectly plausible "Current Canadian monarch". A title standing in
 * for a person is worse than an absent leader, because nothing downstream can
 * tell it is wrong.
 */
const NOT_A_NAME =
  /^\s*$|\{\{|^<|^(current|the |incumbent|reigning|prime minister|president|monarch|king|queen|chancellor|premier|governor|vacant|tbd|none|unknown)\b|\b(monarch|of the united|of canada|unknown)\b/i

const cleanName = (claimed: string | undefined): string | undefined => {
  if (!claimed || NOT_A_NAME.test(claimed.trim())) return undefined
  return claimed.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim() || undefined
}

const qidOf = (name: string, { fields, people }: ArticleReading): QID | undefined => {
  const linked = fields.flatMap(field => field.names).filter(person => person.article)
  // Exactly as written first: a resemblance to somebody listed earlier must not
  // outrank the person's own link.
  const wanted = nameWords(name).join(' ')
  const mention =
    linked.find(person => nameWords(person.name).join(' ') === wanted) ??
    linked.find(person => sameHuman(person.name, name))
  return mention?.article ? people.get(mention.article) : undefined
}

/**
 * The holder of one office, once the article has named somebody.
 *
 * Same person: the structured entry already describes them and is kept whole.
 * Otherwise a NEW record is built rather than the old one edited, so nothing
 * about the predecessor can survive by being forgotten — the Q-id did, and so
 * did the description, which had Fiji's president reading "6th President of
 * Fiji (2021-2024)". Only the office itself carries over.
 */
const holderNamed = (
  held: OfficeHolder | null,
  claimed: string | undefined,
  represents: OfficeHolder['represents'],
  reading: ArticleReading
): OfficeHolder | null => {
  const name = cleanName(claimed)
  if (!name) return held
  const qid = qidOf(name, reading)
  // An identifier outranks a spelling, in both directions.
  const same =
    held && (qid && held.person.qid ? qid === held.person.qid : sameHuman(held.name, name))
  if (same) return held

  return {
    person: { ...(qid ? { qid } : {}), label: name },
    name,
    ...(held?.office ? { office: held.office } : {}),
    ...(held?.office_local ? { office_local: held.office_local } : {}),
    party: null,
    represents: held?.represents ?? represents,
    // Only where somebody was replaced. An office filled from nothing
    // supersedes no one, and `provenance` says where the name came from.
    ...(held ? { superseded: true } : {}),
    provenance: {
      kind: 'wikipedia',
      derivation: 'extracted',
      article: reading.article,
      revid: reading.revid,
      retrieved_at: reading.retrieved,
      model: 'claude-haiku-4-5',
    },
  }
}

/**
 * Whether the article says an office stands empty.
 *
 * Read by rule from an explicit "Vacant" beside a plain title, never inferred
 * from the model's silence, which also means "unreadable". A second line that
 * does name a holder for the same office wins over the vacancy.
 */
const isVacant = (fields: LeaderField[], office: LeaderRole): boolean => {
  const lines = fields.filter(field => officeOf(field.title) === office)
  return lines.some(field => field.vacant) && !lines.some(field => field.names.length)
}

export const reconcileLeaders = (
  form: GovernmentForm,
  offices: Offices,
  reading: ArticleReading
): ReconciledOffices => {
  const { fields, named } = reading
  const vacant_offices = (['head_of_state', 'head_of_government'] as const).filter(office =>
    isVacant(fields, office)
  )

  let head_of_state = vacant_offices.includes('head_of_state')
    ? null
    : holderNamed(offices.head_of_state, named.head_of_state, 'political', reading)

  // The article lists every office a country has, so it settles whether a
  // separate head of government exists at all. Ghana's names a president, a
  // vice-president, a speaker and a chief justice and no prime minister —
  // because the office does not exist — while Wikidata's stale P6 was still
  // filling the slot with a president two years out of office.
  //
  // An office the article LISTS but cannot name readably is not an office the
  // country lacks. Antigua wrote its prime minister as a template, and reading
  // that as "no head of government" dropped Gaston Browne.
  const claimed = cleanName(named.head_of_government)
  // Nor is an office listed with nothing beside it.
  const lines = fields.filter(field => officeOf(field.title) === 'head_of_government')
  const nameless = lines.length > 0 && !lines.some(field => field.names.length || field.vacant)
  const readable =
    !nameless &&
    !named.unreadable?.includes('head_of_government') &&
    // A description where a name belongs is the same thing said worse.
    (!!claimed || !named.head_of_government)
  const separate =
    !!claimed &&
    !nameless &&
    // An office nobody else records needs a title that says what it is.
    (!!offices.head_of_government ||
      fields.some(
        field =>
          headsGovernment(field.title) &&
          field.names.some(person => sameHuman(person.name, claimed))
      )) &&
    // "Same person" cannot hold when one of the two offices is empty.
    (!named.same_person || vacant_offices.includes('head_of_state')) &&
    !(head_of_state && sameHuman(head_of_state.name, claimed))
  const head_of_government = vacant_offices.includes('head_of_government')
    ? null
    : separate
      ? holderNamed(offices.head_of_government, claimed, 'political', reading)
      : readable
        ? null
        : offices.head_of_government

  if (head_of_state) {
    // Filling or emptying the premiership changes what the head of state IS:
    // a crown beside a prime minister is ceremonial, and alone is not.
    const changed = !offices.head_of_state || (!offices.head_of_government && head_of_government)
    if (changed) {
      head_of_state = {
        ...head_of_state,
        represents: representationOf(form, head_of_state, !!head_of_government),
      }
    }
    const equals = jointHolders(fields, head_of_state.name)
    if (equals.length) {
      head_of_state = {
        ...head_of_state,
        co_holders: equals.map(({ name, article }) => {
          const qid = article ? reading.people.get(article) : undefined
          return { name, ...(qid ? { qid } : {}) }
        }),
      }
    }
  }

  return { head_of_state, head_of_government, vacant_offices }
}
