import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { saysTheyLeft, validateDataset } from './dataset'
import type { Polity, PolityDataset } from '../types/polity'

/** Sweden from the committed dataset: a real record every rule already passes. */
const published = JSON.parse(readFileSync('data/polity.json', 'utf8')) as PolityDataset
const country = (change: (polity: Polity) => void): PolityDataset => {
  const polity = structuredClone(published.countries.SE!)
  change(polity)
  return { schema_version: '1', generated_at: '2026-12-26', countries: { SE: polity }, omissions: [] }
}
const issuesOf = (change: (polity: Polity) => void) => validateDataset(country(change))

describe('validateDataset: offices', () => {
  it('accepts a head of state the source calls vacant', () => {
    expect(
      issuesOf(polity => {
        polity.head_of_state = null
        polity.vacant_offices = ['head_of_state']
      }).filter(issue => /head of state/.test(issue.message))
    ).toEqual([])
  })

  it('warns, without blocking the build, where one could not be resolved', () => {
    expect(
      issuesOf(polity => {
        polity.head_of_state = null
      })
    ).toContainEqual({ iso: 'SE', severity: 'warning', message: 'no head of state resolved' })
  })

  it('does not call two people without a Q-id the same person', () => {
    expect(
      issuesOf(polity => {
        polity.head_of_state!.person = { label: 'One' }
        polity.head_of_government!.person = { label: 'Another' }
      }).filter(issue => issue.severity === 'error')
    ).toEqual([])
  })
})

describe('validateDataset: a country with no legislature', () => {
  it('accepts one that says so', () => {
    const issues = issuesOf(polity => {
      polity.chambers = []
      polity.legislature = { state: 'unresolved' }
    })
    expect(issues.filter(issue => issue.severity === 'error')).toEqual([])
    expect(issues).toContainEqual({
      iso: 'SE', severity: 'warning', message: 'no legislature resolved',
    })
  })

  it('still refuses one that does not', () => {
    expect(
      issuesOf(polity => {
        polity.chambers = []
      })
    ).toContainEqual({ iso: 'SE', severity: 'error', message: 'no chambers' })
  })
})

describe('validateDataset: what used to be hidden', () => {
  const warnings = (change: (polity: Polity) => void) =>
    issuesOf(change).map(({ severity, message, chamber }) => ({ severity, message, chamber }))

  it('finds nothing to say about a sound record', () => {
    expect(issuesOf(() => {})).toEqual([])
  })

  it('reports an overfull chamber although it is already flagged', () => {
    // By one seat or by forty: a chamber cannot hold more people than it has.
    expect(
      warnings(polity => {
        polity.chambers[0]!.seats_total = 348
        polity.chambers[0]!.confidence = 'flagged'
      })
    ).toContainEqual({
      severity: 'warning',
      message: 'seats 349 members in a chamber of 348',
      chamber: published.countries.SE!.chambers[0]!.name,
    })
  })

  it('reports an empty composition although it is already flagged', () => {
    const found = warnings(polity => {
      polity.chambers[0]!.composition = []
      polity.chambers[0]!.confidence = 'flagged'
      Object.assign(polity.government, { governing: [], backing: [], seats: 0, minority: true })
    })
    expect(found.map(issue => [issue.severity, issue.message])).toEqual([
      ['warning', 'no composition'],
    ])
  })

  it('separates a replaced leader from one their own record does not confirm', () => {
    expect(
      warnings(polity => {
        polity.head_of_government!.superseded = true
        polity.head_of_government!.provenance.derivation = 'extracted'
      })[0]!.message
    ).toBe('head of government Ulf Kristersson comes from the article: the structured record names somebody else')
    expect(
      warnings(polity => {
        polity.head_of_government!.superseded = true
        polity.head_of_government!.provenance.derivation = 'derived'
      })[0]!.message
    ).toBe('head of government Ulf Kristersson is named, though their own record has no office still open')
  })

  it('reports an omitted country', () => {
    const dataset = country(() => {})
    dataset.omissions = [{ iso: 'BF', reason: 'build failed: x' }]
    expect(validateDataset(dataset)).toEqual([
      { iso: 'BF', severity: 'warning', message: 'omitted: build failed: x' },
    ])
  })

  it('reports a flagged chamber that lists far fewer seats than it has', () => {
    const [first] = warnings(polity => {
      const chamber = polity.chambers[0]!
      chamber.confidence = 'flagged'
      chamber.seats_total = 349
      chamber.composition = [{ ...chamber.composition[0]!, seats: 100 }]
    })
    expect(first).toMatchObject({ severity: 'warning', message: 'lists 100 of 349 seats' })
  })

  it('reports a leader whose own description says they left', () => {
    expect(
      warnings(polity => {
        polity.head_of_government!.description = 'Prime Minister of Samoa from 2021 to 2025'
      })[0]
    ).toMatchObject({
      severity: 'warning',
      message:
        'head of government Ulf Kristersson is described as having left: "Prime Minister of Samoa from 2021 to 2025"',
    })
  })
})

describe('saysTheyLeft', () => {
  // Every one of these is a live description from the 21 December 2026 build.
  it.each([
    ['head_of_government', 'Prime Minister of Samoa from 2021 to 2025'],
    ['head_of_state', '6th President of Fiji (2021-2024)'],
    ['head_of_government', 'Prime Minister of Mauritius from 2017–2024'],
    ['head_of_government', 'former Prime Minister of Saint Vincent and the Grenadines'],
  ] as const)('%s: %s', (office, description) => {
    expect(saysTheyLeft(description, office)).toBe(true)
  })

  it.each([
    ['head_of_state', 'president of Brazil from 2003 to 2011 and since 2023'],
    ['head_of_state', 'President of the United States (2017–2021; since 2025)'],
    ['head_of_government', 'Prime Minister of Fiji from 1992 to 1999 and from 2022-'],
    ['head_of_government', 'Taoiseach (Prime Minister) of Ireland (2020–2022, 2025–present)'],
    ['head_of_state', '12th Governor of Lagos (1999–2007) and President of Nigeria since 2023'],
    ['head_of_state', 'Georgian politician and former footballer, sixth President of Georgia since 2024'],
    ['head_of_state', 'Cape Verdean politician and former prime minister of Cape Verde'],
    ['head_of_government', 'Prime Minister and former President of East Timor'],
    ['head_of_government', '9th President of Iran (2024-) and former Co-Interim Supreme Leader of Iran (in 2026)'],
    ['head_of_state', 'Hungarian jurist and politician, President of Hungary (1952–)'],
    ['head_of_state', 'King of the United Kingdom since 2022 (born 1948)'],
  ] as const)('not %s: %s', (office, description) => {
    expect(saysTheyLeft(description, office)).toBe(false)
  })
})
