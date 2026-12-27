import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Polity, PolityDataset } from '../types/polity'
import { toV1 } from './v1'

const { SE } = (JSON.parse(readFileSync('data/polity.json', 'utf8')) as PolityDataset).countries
const from = (change: (polity: Polity) => void) => {
  const polity = structuredClone(SE!)
  change(polity)
  return toV1({
    schema_version: '2.0.0',
    generated_at: '2026-12-27T00:00:00Z',
    countries: { SE: polity },
    omissions: [],
  })
}

describe('toV1', () => {
  it('passes an ordinary country through, additions included', () => {
    const v1 = from(polity => {
      polity.legislature = { state: 'suspended' }
    })
    expect(v1.schema_version).toBe('1.1.0')
    expect(v1.countries.SE).toEqual({ ...SE, legislature: { state: 'suspended' } })
    expect(v1.omissions).toEqual([])
  })

  it.each<[string, (polity: Polity) => void, RegExp]>([
    ['no head of state', p => void (p.head_of_state = null), /head of state/],
    ['a head of state with no Q-id', p => void delete p.head_of_state!.person.qid, /head of state/],
    ['no chambers', p => void (p.chambers = []), /legislature/],
    // Sweden is led by its prime minister, so a null there would name nobody.
    ['a governing premier with no Q-id', p => void delete p.head_of_government!.person.qid, /head of government/],
  ])('omits, with a reason, a country with %s', (_case, change, reason) => {
    const v1 = from(change)
    expect(v1.countries).toEqual({})
    expect(v1.omissions).toEqual([{ iso: 'SE', reason: expect.stringMatching(reason) }])
    expect(v1.omissions[0]!.reason).toContain('/v2/')
  })

  it('leaves out a subordinate premier with no Q-id, as v1 always did', () => {
    const v1 = from(polity => {
      polity.executive_power = 'head_of_state'
      delete polity.head_of_government!.person.qid
    })
    expect(v1.countries.SE!.head_of_government).toBeNull()
  })

  it('does not change the dataset it was given', () => {
    const dataset: PolityDataset = {
      schema_version: '2.0.0', generated_at: 'x', countries: { SE: structuredClone(SE!) }, omissions: [],
    }
    const before = structuredClone(dataset)
    toV1(dataset)
    expect(dataset).toEqual(before)
  })
})
