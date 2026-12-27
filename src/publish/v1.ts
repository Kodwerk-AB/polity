import type { Entity, OfficeHolder, Polity, PolityDataset } from '../types/polity'

/**
 * The dataset in the shape `/v1/` promised.
 *
 * Version 2 lets three things be absent that v1 consumers were told would be
 * there: the head of state, a leader's Q-id, and a first chamber. Handing them
 * a null breaks their code, and filling the gap with the last known value
 * publishes something false, so v1 does what it always did with a country it
 * could not describe: it goes in `omissions`, with the reason.
 *
 * Everything v2 only ADDED is passed through. v1 allows that.
 */

export interface OfficeHolderV1 extends OfficeHolder {
  person: Entity
}
export interface PolityV1 extends Polity {
  head_of_state: OfficeHolderV1
  head_of_government: OfficeHolderV1 | null
}
export interface PolityDatasetV1 extends PolityDataset {
  countries: Record<string, PolityV1>
}

export const V1_SCHEMA_VERSION = '1.1.0'

const identified = (holder: OfficeHolder | null): holder is OfficeHolderV1 => !!holder?.person.qid

const countryV1 = (polity: Polity): PolityV1 | string => {
  const { head_of_state, head_of_government } = polity
  if (!head_of_state) {
    return polity.vacant_offices?.includes('head_of_state')
      ? 'the office of head of state is vacant'
      : 'no head of state resolved'
  }
  if (!identified(head_of_state)) return 'the head of state has no Wikidata item'
  if (!polity.chambers.length) return 'no legislature resolved'
  if (identified(head_of_government) || !head_of_government) {
    return { ...polity, head_of_state, head_of_government }
  }
  return polity.executive_power === 'head_of_government'
    ? 'the head of government has no Wikidata item'
    : { ...polity, head_of_state, head_of_government: null }
}

export const toV1 = (dataset: PolityDataset): PolityDatasetV1 => {
  const countries: Record<string, PolityV1> = {}
  const omissions = [...dataset.omissions]
  for (const [iso, polity] of Object.entries(dataset.countries)) {
    const result = countryV1(polity)
    if (typeof result === 'string') omissions.push({ iso, reason: `${result} (published in /v2/)` })
    else countries[iso] = result
  }
  return { ...dataset, schema_version: V1_SCHEMA_VERSION, countries, omissions }
}
