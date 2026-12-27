import { describe, expect, it } from 'vitest'
import { executivePowerOf } from './leaders'
import { reconcileLeaders, type ArticleReading } from './reconcile'
import type { LeaderField } from '../extract/leaders'
import type { ExtractedLeaders } from '../extract/model'
import type { OfficeHolder, QID } from '../types/polity'

const held = (name: string, qid: QID, extra: Partial<OfficeHolder> = {}): OfficeHolder => ({
  person: { qid, label: name },
  name,
  party: { qid: 'Q1', label: 'Some Party' },
  since: '2021-05-24',
  born_year: 1957,
  description: `${name}, described`,
  portrait: { file: 'x.jpg', url: 'https://x', host: 'commons', non_free: false },
  represents: 'political',
  provenance: { kind: 'wikidata', derivation: 'structured', qid: 'Q2', retrieved_at: '2026-12-26' },
  ...extra,
})

const field = (title: string, name?: string): LeaderField => ({
  title,
  names: name ? [{ name, article: name }] : [],
  vacant: !name,
})

const read = (
  fields: LeaderField[],
  named: Partial<ExtractedLeaders>,
  people: Record<string, QID> = {}
): ArticleReading => ({
  fields,
  named: { same_person: false, disputed: false, ...named },
  people: new Map(Object.entries(people)),
  article: 'Some Country',
  revid: 7,
  retrieved: '2026-12-26',
})

describe('reconcileLeaders: a title with nobody beside it', () => {
  it('keeps the structured prime minister', () => {
    // The office is listed, so it exists; only the name is missing.
    const premier = held('Judith Suminwa', 'Q125369037')
    const settled = reconcileLeaders(
      'semi_presidential_republic',
      { head_of_state: held('Félix Tshisekedi', 'Q1'), head_of_government: premier },
      read(
        [
          field('President', 'Félix Tshisekedi'),
          { title: 'Prime Minister', names: [], vacant: false },
        ],
        // The model's own rule for a country with no separate premier.
        { head_of_state: 'Félix Tshisekedi', head_of_government: 'Félix Tshisekedi', same_person: true }
      )
    )
    expect(settled.head_of_government).toBe(premier)
    expect(settled.vacant_offices).toEqual([])
  })
})

describe('reconcileLeaders: filling an office', () => {
  it('creates a prime minister only the article names', () => {
    // Uzbekistan: no structured head of government, so Aripov was dropped.
    const { head_of_government: premier } = reconcileLeaders(
      'semi_presidential_republic',
      { head_of_state: held('Shavkat Mirziyoyev', 'Q57808'), head_of_government: null },
      read(
        [field('President', 'Shavkat Mirziyoyev'), field('Prime Minister', 'Abdulla Aripov')],
        { head_of_state: 'Shavkat Mirziyoyev', head_of_government: 'Abdulla Aripov' }
      )
    )
    expect(premier).toEqual({
      person: { label: 'Abdulla Aripov' },
      name: 'Abdulla Aripov',
      party: null,
      represents: 'political',
      provenance: {
        kind: 'wikipedia',
        derivation: 'extracted',
        article: 'Some Country',
        revid: 7,
        retrieved_at: '2026-12-26',
        model: 'claude-haiku-4-5',
      },
    })
  })

  it('carries the Q-id when the linked article is a person', () => {
    const { head_of_government: premier } = reconcileLeaders(
      'presidential_republic',
      { head_of_state: held('Mahamat Déby', 'Q16206405'), head_of_government: null },
      read(
        [field('President', 'Mahamat Déby'), field('Prime Minister', 'Allamaye Halina')],
        { head_of_state: 'Mahamat Déby', head_of_government: 'Allamaye Halina' },
        { 'Allamaye Halina': 'Q126195632' }
      )
    )
    expect(premier!.person).toEqual({ qid: 'Q126195632', label: 'Allamaye Halina' })
  })

  it('makes the crown ceremonial once a prime minister is found', () => {
    const { head_of_state: king } = reconcileLeaders(
      'constitutional_monarchy',
      { head_of_state: held('A King', 'Q10'), head_of_government: null },
      read([field('Monarch', 'A King'), field('Prime Minister', 'A Premier')], {
        head_of_state: 'A King',
        head_of_government: 'A Premier',
      })
    )
    expect(king!.represents).toBe('ceremonial')
  })

  it('does not invent a second person where one holds both offices', () => {
    const state = { head_of_state: held('A President', 'Q10'), head_of_government: null }
    const both = { head_of_state: 'A President', head_of_government: 'A President' }
    const fields = [field('President', 'A President')]
    for (const same_person of [true, false]) {
      expect(
        reconcileLeaders('presidential_republic', state, read(fields, { ...both, same_person }))
          .head_of_government
      ).toBeNull()
    }
  })

  it('refuses a description in place of a name', () => {
    expect(
      reconcileLeaders(
        'constitutional_monarchy',
        { head_of_state: null, head_of_government: held('A Premier', 'Q11') },
        read([field('Prime Minister', 'A Premier')], {
          head_of_state: 'Current Canadian monarch',
          head_of_government: 'A Premier',
        })
      ).head_of_state
    ).toBeNull()
  })
})

describe('reconcileLeaders: replacing a holder', () => {
  const samoa = () => ({
    head_of_state: held('Tuimalealiʻifano Vaʻaletoʻa Sualauvi II', 'Q32014514'),
    head_of_government: held('Fiamē Naomi Mataʻafa', 'Q5446290'),
  })
  const fields = [
    field('O le Ao o le Malo', 'Tuimalealiʻifano Vaʻaletoʻa Sualauvi II'),
    field('Prime Minister', 'Laʻauli Leuatea Schmidt'),
  ]
  const named = {
    head_of_state: 'Tuimalealiʻifano Vaʻaletoʻa Sualauvi II',
    head_of_government: 'Laʻauli Leuatea Schmidt',
  }

  it('leaves nothing of the predecessor behind, least of all the Q-id', () => {
    const { head_of_government: premier } = reconcileLeaders(
      'parliamentary_republic', samoa(), read(fields, named)
    )
    expect(premier!.name).toBe('Laʻauli Leuatea Schmidt')
    expect(premier!.person).toEqual({ label: 'Laʻauli Leuatea Schmidt' })
    expect(premier!.superseded).toBe(true)
    expect(premier!.party).toBeNull()
    for (const key of ['since', 'born_year', 'portrait', 'description']) {
      expect(premier, key).not.toHaveProperty(key)
    }
  })

  it('keeps a full record where the article names the same person', () => {
    const before = samoa()
    expect(
      reconcileLeaders('parliamentary_republic', before, read(fields, named)).head_of_state
    ).toEqual(before.head_of_state)
  })

  it('lets the Q-id settle what the spelling cannot', () => {
    // Same item, names that no comparison would match...
    const tiani = held('Omar Tiani', 'Q120965176')
    expect(
      reconcileLeaders(
        'military_junta',
        { head_of_state: tiani, head_of_government: null },
        read([field('President', 'Abdourahamane Tchiani')], {
          head_of_state: 'Abdourahamane Tchiani', same_person: true,
        }, { 'Abdourahamane Tchiani': 'Q120965176' })
      ).head_of_state
    ).toEqual(tiani)
    // ...and a namesake with another item is somebody else.
    expect(
      reconcileLeaders(
        'presidential_republic',
        { head_of_state: held('George Bush', 'Q23505'), head_of_government: null },
        read([field('President', 'George Bush')], {
          head_of_state: 'George Bush', same_person: true,
        }, { 'George Bush': 'Q207' })
      ).head_of_state!.person.qid
    ).toBe('Q207')
  })
})

describe('reconcileLeaders: emptying an office', () => {
  const haiti = () => ({
    head_of_state: held('Transitional Presidential Council', 'Q124846311'),
    head_of_government: held('Alix Didier Fils-Aimé', 'Q131140314'),
  })
  const fields = [field('President'), field('Prime Minister', 'Alix Didier Fils-Aimé')]

  it('records a vacancy instead of the body that was dissolved', () => {
    const result = reconcileLeaders(
      'semi_presidential_republic', haiti(),
      read(fields, { head_of_government: 'Alix Didier Fils-Aimé' })
    )
    expect(result.head_of_state).toBeNull()
    expect(result.head_of_government!.name).toBe('Alix Didier Fils-Aimé')
    expect(result.vacant_offices).toEqual(['head_of_state'])
  })

  it('does not let the model fill a presidency the article calls vacant', () => {
    const result = reconcileLeaders(
      'semi_presidential_republic', haiti(),
      read(fields, {
        head_of_state: 'Alix Didier Fils-Aimé',
        head_of_government: 'Alix Didier Fils-Aimé',
        same_person: true,
      })
    )
    expect(result.head_of_state).toBeNull()
    expect(result.head_of_government!.name).toBe('Alix Didier Fils-Aimé')
  })

  it('ignores a vacant vice presidency', () => {
    const result = reconcileLeaders(
      'presidential_republic',
      { head_of_state: held('A President', 'Q10'), head_of_government: null },
      read([field('President', 'A President'), field('Vice President')], {
        head_of_state: 'A President', head_of_government: 'A President', same_person: true,
      })
    )
    expect(result.head_of_state!.name).toBe('A President')
    expect(result.vacant_offices).toEqual([])
  })

  it('distinguishes an office that does not exist from one standing empty', () => {
    const ghana = {
      head_of_state: held('John Mahama', 'Q10'),
      head_of_government: held('Nana Akufo-Addo', 'Q11'),
    }
    const none = reconcileLeaders(
      'presidential_republic', ghana,
      read([field('President', 'John Mahama')], { head_of_state: 'John Mahama' })
    )
    expect(none.head_of_government).toBeNull()
    expect(none.vacant_offices).toEqual([])
    // Listed but unreadable: the structured record is all there is, so it stays.
    const unreadable = reconcileLeaders(
      'presidential_republic', ghana,
      read([field('President', 'John Mahama')], {
        head_of_state: 'John Mahama', unreadable: ['head_of_government'],
      })
    )
    expect(unreadable.head_of_government!.name).toBe('Nana Akufo-Addo')
    const described = reconcileLeaders(
      'presidential_republic', ghana,
      read([field('President', 'John Mahama')], {
        head_of_state: 'John Mahama', head_of_government: 'Prime Minister of Ghana',
      })
    )
    expect(described.head_of_government!.name).toBe('Nana Akufo-Addo')
  })
})

describe('reconcileLeaders: joint heads of state', () => {
  it('names both regents and identifies them', () => {
    const { head_of_state: regent } = reconcileLeaders(
      'parliamentary_republic',
      { head_of_state: held('Denise Bronzetti', 'Q57546'), head_of_government: null },
      read(
        [
          {
            title: 'Captains Regent',
            names: ['Gerardo Giovagnoli', 'William Casali'].map(name => ({ name, article: name })),
            vacant: false,
          },
        ],
        { head_of_state: 'Gerardo Giovagnoli', same_person: true },
        { 'Gerardo Giovagnoli': 'Q100', 'William Casali': 'Q101' }
      )
    )
    expect(regent!.name).toBe('Gerardo Giovagnoli')
    expect(regent!.person.qid).toBe('Q100')
    expect(regent).not.toHaveProperty('since')
    expect(regent!.co_holders).toEqual([{ name: 'William Casali', qid: 'Q101' }])
  })
})

describe('executivePowerOf: a vacant office', () => {
  it('passes to the office somebody actually holds', () => {
    const at = (vacant: ('head_of_state' | 'head_of_government')[], hog: boolean) =>
      executivePowerOf('semi_presidential_republic', [], hog, '', vacant)
    expect(at([], true)).toBe('head_of_state')
    // Haiti: no president, and the prime minister governs.
    expect(at(['head_of_state'], true)).toBe('head_of_government')
    // Both empty: the form's answer stands and names nobody.
    expect(at(['head_of_state', 'head_of_government'], false)).toBe('head_of_state')
  })
})

describe('reconcileLeaders: which Q-id', () => {
  it('prefers the person written exactly so over one who merely resembles them', () => {
    const { head_of_government: premier } = reconcileLeaders(
      'presidential_republic',
      { head_of_state: held('Daniel Ortega', 'Q1'), head_of_government: null },
      read(
        [field('President', 'Ortega'), field('Prime Minister', 'Maria Ortega')],
        { head_of_state: 'Daniel Ortega', head_of_government: 'Maria Ortega' },
        { Ortega: 'Q1', 'Maria Ortega': 'Q2' }
      )
    )
    expect(premier!.person.qid).toBe('Q2')
  })
})

describe('reconcileLeaders: an office is filled only from a title that is one', () => {
  const fill = (title: string) =>
    reconcileLeaders(
      'presidential_republic',
      { head_of_state: held('A President', 'Q1'), head_of_government: null },
      read([field('President', 'A President'), field(title, 'Second Person')], {
        head_of_state: 'A President',
        head_of_government: 'Second Person',
      })
    ).head_of_government?.name

  // The model reads each of these as a head of government. Their presidents
  // head the government, or in San Marino the captains regent do.
  it.each([
    'Chief of the Cabinet of Ministers',
    'Chief Minister',
    'Deputy Chairman of the Cabinet of Ministers',
    'Secretary of State for Foreign and Political Affairs',
    'Deputy Prime Minister',
  ])('not from "%s"', title => expect(fill(title)).toBeUndefined())

  it.each(['Prime Minister', 'Crown Prince and Prime Minister', 'Head of government', 'Premier'])(
    'from "%s"',
    title => expect(fill(title)).toBe('Second Person')
  )

  it('does not call a deputy an equal', () => {
    const { head_of_state } = reconcileLeaders(
      'absolute_monarchy',
      { head_of_state: held('Haitham bin Tarik', 'Q1'), head_of_government: null },
      read(
        [
          field('Sultan', 'Haitham bin Tariq'),
          {
            title: 'Deputy Prime Minister',
            names: [{ name: 'Haitham bin Tariq' }, { name: 'Shihab bin Tariq' }],
            vacant: false,
          },
        ],
        { head_of_state: 'Haitham bin Tariq', same_person: true }
      )
    )
    expect(head_of_state!.co_holders).toBeUndefined()
  })
})
