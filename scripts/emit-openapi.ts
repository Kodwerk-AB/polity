import { writeFileSync, mkdirSync } from 'node:fs'
import { V1_SCHEMA_VERSION } from '../src/publish/v1'
import {
  AUTHORITIES,
  BLOC_KINDS,
  EXECUTIVE_POWERS,
  RECOGNITION,
  IDEOLOGY_FAMILIES,
  LEADER_ROLES,
  CHAMBER_ROLES,
  CONFIDENCE,
  CONTESTATION,
  DERIVATIONS,
  GOVERNMENT_FORMS,
  REPRESENTATION,
  SELECTION_METHODS,
  SOURCE_KINDS,
  IMAGE_HOSTS,
  IMAGE_RESTRICTIONS,
  MANDATE_STATES,
  SPECTRUM_BANDS,
  STANDINGS,
} from '../src/types/enums'

/**
 * The OpenAPI schema, generated from the enums rather than written beside them.
 *
 * A hand-written spec is a second declaration of the same vocabulary and drifts
 * from the first the moment either changes. The enums are `as const` arrays
 * precisely so they can be read at runtime and emitted here — add a standing
 * and the published schema gains it without anyone remembering to.
 */

const enumOf = (values: readonly string[], description: string) => ({
  type: 'string',
  enum: [...values],
  description,
})

const entity = {
  type: 'object',
  required: ['qid'],
  properties: {
    qid: { type: 'string', pattern: '^Q[0-9]+$', description: 'Wikidata entity id.' },
    label: { type: 'string', description: 'English label. May be absent.' },
  },
} as const

const provenance = {
  type: 'object',
  required: ['kind', 'derivation', 'retrieved_at'],
  properties: {
    kind: enumOf(SOURCE_KINDS, 'Which source the value came from.'),
    derivation: enumOf(
      DERIVATIONS,
      'How much interpretation stands between the source and the field. `extracted` means a language model read it from prose or markup and the result was checked by arithmetic.'
    ),
    qid: { type: 'string', pattern: '^Q[0-9]+$' },
    article: { type: 'string' },
    revid: {
      minimum: 1,
      type: 'integer',
      description: 'The exact Wikipedia revision read. The audit trail — a disagreement can be settled by fetching it.',
    },
    retrieved_at: { type: 'string', format: 'date' },
    model: { type: 'string' },
  },
} as const

const imageRef = {
  type: 'object',
  required: ['file', 'url', 'host', 'non_free'],
  description:
    'A pointer to an image, never a re-hosted copy. The licence facts travel with it so each consumer applies its own policy.',
  properties: {
    file: { type: 'string', description: 'Commons/Wikipedia filename, without the File: prefix.' },
    url: { type: 'string', format: 'uri', description: 'Special:FilePath URL. Serves CORS `*`.' },
    host: { type: 'string', enum: [...IMAGE_HOSTS] },
    license: {
      type: 'string',
      description:
        'Folded to one name per licence: "Public domain", "CC0", "CC BY-SA 4.0", "Fair use". Versions are kept apart because their terms differ; jurisdiction ports and alternate spellings are not.',
    },
    non_free: { type: 'boolean', description: 'The host serves it under fair use, not a licence grant.' },
    restrictions: {
      type: 'array',
      items: { type: 'string', enum: [...IMAGE_RESTRICTIONS] },
      description:
        "Re-use limits beyond the licence. A file can be freely licensed and still constrained — a party logo is usually a trademark, and several countries restrict communist insignia. Commons joins these with a pipe; this is the split, sorted list.",
    },
    credit: { type: 'string' },
  },
} as const

const officeHolder = {
  type: 'object',
  required: ['person', 'name', 'party', 'represents', 'provenance'],
  properties: {
    person: {
      ...entity,
      required: [],
      description:
        "qid is absent when the name was read from an article that links no identifiable person. It is never the predecessor's.",
    },
    name: { type: 'string' },
    superseded: {
      type: 'boolean',
      description:
        "The name came from the country's article because the structured record named somebody who has left. The name is current; the dates, portrait and party that would describe them are absent, because those belonged to the previous holder.",
    },
    contested_by: {
      type: 'array',
      description: 'Rival claimants to this office, with the authority they claim it under.',
      items: {
        type: 'object',
        required: ['name'],
        properties: { name: { type: 'string' }, authority: { type: 'string' } },
      },
    },
    co_holders: {
      type: 'array',
      description:
        "Others who hold this same office equally — San Marino's second captain regent, Andorra's other co-prince. This record describes the first holder the source lists; the order carries no rank. Never a deputy, and never a rival (see contested_by).",
      items: {
        type: 'object',
        required: ['name'],
        properties: { name: { type: 'string' }, qid: { type: 'string', pattern: '^Q[0-9]+$' } },
      },
    },
    office: entity,
    office_local: {
      type: 'string',
      description:
        "The office in its own language — Bundeskanzler, Statsminister, Taoiseach. Frequently the only name anyone in the country says.",
    },
    party: {
      oneOf: [entity, { type: 'null' }],
      description: 'Null when genuinely independent — several heads of state suspend party membership.',
    },
    since: { type: 'string', format: 'date', description: 'Day precision, or absent. Never padded.' },
    born_year: { type: 'integer', minimum: 1900, maximum: 2100 },
    description: {
      type: 'string',
      description:
        "Wikidata's own one-line gloss on the person. Free text maintained by anyone — a description, not a claim this dataset makes, and nothing here is derived from it.",
    },
    portrait: imageRef,
    represents: enumOf(
      REPRESENTATION,
      'Whether this office speaks politically or ceremonially for the state.'
    ),
    provenance,
  },
} as const

const party = {
  type: 'object',
  required: ['entity', 'name', 'kind', 'ideologies', 'groupings', 'colors', 'provenance'],
  properties: {
    entity,
    name: { type: 'string' },
    endonym: { type: 'string' },
    abbreviation: { type: 'string' },
    kind: enumOf(
      BLOC_KINDS,
      'An electoral alliance is not a party. "Which party governs?" has no honest answer when the answer is an alliance of five.'
    ),
    alignment: enumOf(SPECTRUM_BANDS, 'The five-band fold of Wikidata P1387.'),
    alignment_raw: { type: 'string', description: "Wikidata's own label, unfolded." },
    ideology_families: {
      type: 'array',
      items: { type: 'string', enum: [...IDEOLOGY_FAMILIES] },
      description:
        'Broad traditions the ideologies belong to. Sits alongside the raw labels rather than replacing them: 409 distinct ideologies occur across these parties and 222 appear exactly once, and that tail is the useful part. Comparison across countries needs a closed vocabulary; describing one party needs the specific label.',
    },
    ideologies: { type: 'array', items: entity },
    groupings: {
      type: 'array',
      items: entity,
      description:
        'Transnational families (EPP, Progressive Alliance). Open statements only — an ended membership is not membership.',
    },
    members: {
      type: 'array',
      items: entity,
      description:
        'The parties a coalition or parliamentary group is composed of, from P527. Present only on blocs that have parts. This is what joins a leader to the bench they sit on: France seats "Together for the Republic group" while Macron leads Renaissance, and nothing else in the record connects the two.',
    },
    colors: { type: 'array', items: { type: 'string', pattern: '^#[0-9a-f]{6}$' } },
    founded_year: { type: 'integer', minimum: 1000, maximum: 2100 },
    dissolved_year: { type: 'integer', minimum: 1000, maximum: 2100 },
    logo: imageRef,
    provenance,
  },
} as const

const seating = {
  type: 'object',
  required: ['party', 'name', 'seats', 'share', 'standing'],
  properties: {
    party: {
      oneOf: [{ type: 'string', pattern: '^Q[0-9]+$' }, { type: 'null' }],
      description: 'Reference into the country`s party registry. Null for residual rows, which keep their name.',
    },
    name: { type: 'string' },
    seats: { type: 'integer', minimum: 0 },
    share: { type: 'number', minimum: 0, maximum: 1 },
    standing: enumOf(
      STANDINGS,
      'Confidence-and-supply is why this is not a boolean: a party holding no ministries that supplies the majority is neither government nor opposition.'
    ),
    alliance: { type: 'string' },
    members: {
      type: 'array',
      description:
        'The parties this row`s own seats belong to, where the source breaks it down. Detail, never additional seats: summing these on top of `seats` counts the same people twice. May cover only part of the row.',
      items: {
        type: 'object',
        required: ['name', 'seats'],
        properties: {
          name: { type: 'string' },
          seats: { type: 'integer', minimum: 0 },
          qid: { type: 'string', pattern: '^Q[0-9]+$' },
        },
      },
    },
    vote_share: { type: 'number', minimum: 0, maximum: 1 },
  },
} as const

const chamber = {
  type: 'object',
  required: [
    'entity',
    'role',
    'name',
    'seats_total',
    'selection',
    'contestation',
    'composition',
    'as_of',
    'retrieved_at',
    'confidence',
    'provenance',
    'source_hash',
  ],
  properties: {
    entity,
    role: enumOf(CHAMBER_ROLES, 'Resolved by walking Wikidata P279 upward, never by exact class.'),
    name: { type: 'string' },
    name_local: { type: 'string' },
    seats_total: {
      type: 'integer',
      minimum: 1,
      maximum: 4000,
      description:
        'No national chamber is smaller than a handful or larger than China\u2019s ~3000.',
    },
    selection: { type: 'array', items: enumOf(SELECTION_METHODS, 'How members arrive.') },
    contestation: enumOf(
      CONTESTATION,
      'How real the contest is. Orthogonal to structure: a chamber can be bicameral, directly elected AND uncontested.'
    ),
    seats_contested: { type: 'integer', minimum: 0, maximum: 4000 },
    composition: { type: 'array', items: seating },
    last_election: {
      type: 'string',
      pattern: '^\\d{4}(-\\d{2}-\\d{2})?$',
      description:
        'ISO date, or a bare YEAR where the source gives only that. Never padded to a fabricated day — a year padded to 1 July made a September election read as already past.',
    },
    next_election: {
      type: 'string',
      pattern: '^\\d{4}(-\\d{2}-\\d{2})?$',
      description:
        'ISO date, or a bare YEAR where the source gives only that. Never padded to a fabricated day — a year padded to 1 July made a September election read as already past.',
    },
    term_years: {
      type: 'number',
      description:
        "The constitutional term. What makes a missing next_election usable: a chamber elected five years ago under a four-year term is overdue whether or not a date was recorded.",
    },
    mandate: {
      type: 'object',
      description:
        'Where the chamber stands in its electoral cycle — the early warning that a composition may be about to go out of date. Entirely derived; absent when nothing is known.',
      required: ['state', 'inferred'],
      properties: {
        expected_end: {
          type: 'string',
          format: 'date',
          description:
            'When the mandate is expected to end. An ABSOLUTE date on purpose — a "days remaining" count would be wrong the morning after it was written, since the file is rebuilt weekly. Compute the difference against your own clock.',
        },
        inferred: {
          type: 'boolean',
          description: 'True when expected_end came from term_years rather than a scheduled date.',
        },
        state: {
          type: 'string',
          enum: [...MANDATE_STATES],
          description:
            '`overdue` is a signal to re-check the source, not an accusation — a term can be legally extended.',
        },
      },
    },
    as_of: {
      type: 'string',
      pattern: '^\\d{4}(-\\d{2}-\\d{2})?$',
      description:
        'The vintage of the composition — the election it describes, NOT the day the pipeline ran. Year precision where the source gives only a year. Falls back to the retrieval date only when no election date is known, and sets as_of_is_fallback when it does.',
    },
    as_of_is_fallback: {
      type: 'boolean',
      enum: [true],
      description:
        'as_of carries the retrieval date because no election date could be read — a data gap, not an observation. It says the chamber was read today, never that its composition was current today. Absent, not false, where as_of is a real election date.',
    },
    retrieved_at: {
      type: 'string',
      format: 'date',
      description: 'When the source was last read. Distinct from as_of.',
    },
    superseded_by_election: {
      type: 'object',
      description:
        'An election has been held that this composition does not describe. Found by checking whether the election article exists — it says the seats are out of date and names what supersedes them, not what the result was.',
      required: ['article', 'year'],
      properties: { article: { type: 'string' }, year: { type: 'integer' } },
    },
    confidence: enumOf(CONFIDENCE, 'In the data, not a log: a consumer must tell a verified row from a guessed one.'),
    provenance,
    source_hash: {
      type: 'string',
      description:
        'Hash of the source field the composition was read from — the change-detection key, and what makes a re-extraction happen only on a real change.',
    },
  },
} as const

const government = {
  type: 'object',
  required: ['governing', 'backing', 'seats', 'minority', 'authority', 'confidence', 'provenance'],
  properties: {
    governing: { type: 'array', items: { type: 'string', pattern: '^Q[0-9]+$' } },
    backing: { type: 'array', items: { type: 'string', pattern: '^Q[0-9]+$' } },
    cabinet: entity,
    seats: { type: 'integer', minimum: 0, maximum: 4000 },
    seats_with_backing: { type: 'integer', minimum: 0, maximum: 4000 },
    authority: {
      type: 'string',
      enum: [...AUTHORITIES],
      description:
        "How firmly this government holds the state. Distinct from a chamber's `contestation`, which is about elections: a country can hold competitive elections in the territory it controls while a rival government runs the rest.",
    },
    minority: {
      type: 'boolean',
      description:
        'Computed from seats, never from "has backers" — Denmark and Spain govern in a minority with no supply deal at all.',
    },
    description: { type: 'string' },
    formed: { type: 'string', format: 'date' },
    confidence: enumOf(CONFIDENCE, ''),
    provenance,
  },
} as const

const democracyIndex = {
  type: 'object',
  required: ['score', 'year', 'source'],
  properties: {
    score: {
      type: 'number',
      minimum: 0,
      maximum: 1,
      description: 'Higher is a freer contest. Barbados 0.797; Turkmenistan 0.148.',
    },
    year: { type: 'integer', description: 'The year scored. Annual data.' },
    source: { type: 'string', enum: ['vdem'] },
  },
} as const

const polity = {
  type: 'object',
  required: [
    'iso',
    'entity',
    'name',
    'form',
    'form_raw',
    'head_of_state',
    'head_of_government',
    'executive_power',
    'parties',
    'chambers',
    'government',
    'sources',
    'updated_at',
  ],
  properties: {
    iso: { type: 'string', pattern: '^[A-Z]{2}$' },
    entity,
    name: { type: 'string' },
    recognition: enumOf(
      RECOGNITION,
      'Set only for a state with no UN seat — absent means a UN member, which is 193 of the 197 carried. Filter on its absence to get exactly the UN membership.'
    ),
    executive_power: enumOf(
      EXECUTIVE_POWERS,
      'Which office actually runs the government — the field to read when asking who leads a country. Protocol rank does not settle it and neither does `represents`: a semi-presidential label covers France, where the president governs, and Austria, where the chancellor does. Read the named officeholder from this; expect neither where it says `collective`.'
    ),
    form: enumOf(GOVERNMENT_FORMS, 'Folded from Wikidata P122 at preferred rank.'),
    form_raw: { type: 'array', items: { type: 'string' } },
    head_of_state: {
      oneOf: [officeHolder, { type: 'null' }],
      description:
        'Null when nobody holds the office (listed in vacant_offices) or, rarely, when nobody could be resolved (not listed there).',
    },
    vacant_offices: {
      type: 'array',
      items: { type: 'string', enum: [...LEADER_ROLES] },
      description:
        'Offices that exist and stand empty, as the country`s article states. Absent when none does. This is what separates a vacant premiership from one person holding both offices.',
    },
    head_of_government: {
      oneOf: [officeHolder, { type: 'null' }],
      description:
        'Null when the SAME PERSON holds both offices — explicitly, so "one person does both jobs" is distinguishable from "we only found one".',
    },
    parties: { type: 'object', additionalProperties: party },
    chambers: {
      type: 'array',
      items: chamber,
      description:
        'One entry for unicameral, two for bicameral. The shape never changes, so a consumer writes one code path. Pick by role, never by index. Empty only where `legislature.state` is `unresolved`.',
    },
    legislature: {
      type: 'object',
      required: ['state'],
      description:
        'Present only when no legislature is sitting. `suspended`: dissolved with nothing elected since, and `chambers` holds what the country had. `unresolved`: the source names no legislature and `chambers` is EMPTY, which does not mean the country has none.',
      properties: {
        state: { type: 'string', enum: ['suspended', 'unresolved'] },
        ended: { type: 'string', description: 'YYYY, YYYY-MM or YYYY-MM-DD.' },
        replaced_by: entity,
      },
    },
    government,
    democracy: {
      ...democracyIndex,
      description:
        "V-Dem's electoral democracy index for the country. Absent for the 17 UN members V-Dem does not cover — mostly small states. Absence says nothing about the country and must never be read as a low score.",
    },
    sources: { type: 'array', items: provenance },
    updated_at: { type: 'string', format: 'date' },
  },
} as const

/**
 * What /v1/ promised: a head of state with a Q-id, and at least one chamber.
 * `src/publish/v1.ts` makes the data fit; this is what it is checked against.
 */
const officeHolderV1 = {
  ...officeHolder,
  properties: { ...officeHolder.properties, person: entity },
}
const polityV1 = {
  ...polity,
  properties: {
    ...polity.properties,
    head_of_state: officeHolderV1,
    head_of_government: {
      ...polity.properties.head_of_government,
      oneOf: [officeHolderV1, { type: 'null' }],
    },
    chambers: {
      ...polity.properties.chambers,
      minItems: 1,
      description:
        'One entry for unicameral, two for bicameral. The shape never changes, so a consumer writes one code path. Pick by role, never by index.',
    },
    legislature: {
      ...polity.properties.legislature,
      description:
        'Present only when no legislature is sitting: it was dissolved and nothing has been elected since. `chambers` holds what the country had.',
      properties: {
        ...polity.properties.legislature.properties,
        state: { type: 'string', enum: ['suspended'] },
      },
    },
  },
}

const specFor = (version: string, officeHolder: object, polity: object) => ({
  openapi: '3.1.0',
  info: {
    title: 'polity',
    version,
    description:
      "Every country's government, parliament and parties — as structured, typed, verifiable data. Generated from Wikidata and Wikipedia, rebuilt on a schedule, published as static JSON.",
    license: { name: 'ODbL-1.0', url: 'https://opendatacommons.org/licenses/odbl/1-0/' },
  },
  paths: {
    '/polity.json': {
      get: {
        summary: 'The whole dataset.',
        responses: {
          '200': {
            description: 'Every country, keyed by ISO 3166-1 alpha-2.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/PolityDataset' } } },
          },
        },
      },
    },
  },
  components: {
    schemas: {
      Entity: entity,
      Provenance: provenance,
      ImageRef: imageRef,
      OfficeHolder: officeHolder,
      Party: party,
      Seating: seating,
      Chamber: chamber,
      Government: government,
      DemocracyIndex: democracyIndex,
      Polity: polity,
      PolityDataset: {
        type: 'object',
        additionalProperties: false,
        required: ['schema_version', 'generated_at', 'countries', 'omissions'],
        properties: {
          schema_version: { type: 'string' },
          generated_at: { type: 'string', format: 'date-time' },
          countries: { type: 'object', additionalProperties: polity },
          omissions: {
            type: 'array',
            description: 'What did not make it in, and why — published, not logged.',
            items: {
              type: 'object',
              required: ['iso', 'reason'],
              properties: { iso: { type: 'string' }, reason: { type: 'string' } },
            },
          },
        },
      },
    },
  },
})

mkdirSync('schema', { recursive: true })
/**
 * Refuse anything the schema does not describe.
 *
 * Applied here rather than written onto each object by hand, so a new type
 * cannot be added without it and a nested object cannot be missed. An unknown
 * key in this dataset is a generator bug — a renamed field, a value written to
 * the wrong level — and a schema that silently accepts it is a schema that
 * cannot catch the one class of error a consumer has no other defence against.
 */
const sealed = (node: unknown): unknown => {
  if (Array.isArray(node)) return node.map(sealed)
  if (!node || typeof node !== 'object') return node
  const object = node as Record<string, unknown>
  const copy: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(object)) {
    // `enum` holds data, not sub-schemas; recursing into it would be wrong.
    copy[key] = key === 'enum' ? value : sealed(value)
  }
  if (object.type === 'object' && object.properties && copy.additionalProperties === undefined) {
    copy.additionalProperties = false
  }
  return copy
}

const enumValues = [STANDINGS, CHAMBER_ROLES, CONTESTATION, GOVERNMENT_FORMS, SPECTRUM_BANDS, BLOC_KINDS, CONFIDENCE, DERIVATIONS, SOURCE_KINDS, SELECTION_METHODS, REPRESENTATION, AUTHORITIES, MANDATE_STATES, IMAGE_HOSTS, IMAGE_RESTRICTIONS, IDEOLOGY_FAMILIES, RECOGNITION, EXECUTIVE_POWERS].reduce((total, list) => total + list.length, 0)
for (const [path, spec] of [
  ['schema/openapi.json', specFor(V1_SCHEMA_VERSION, officeHolderV1, polityV1)],
  ['schema/openapi.v2.json', specFor('2.0.0', officeHolder, polity)],
] as const) {
  writeFileSync(path, `${JSON.stringify(sealed(spec), null, 2)}\n`)
  console.log(
    `wrote ${path} — ${Object.keys(spec.components.schemas).length} schemas, ${enumValues} enum values`
  )
}
