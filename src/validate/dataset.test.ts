import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { validateDataset } from './dataset'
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
