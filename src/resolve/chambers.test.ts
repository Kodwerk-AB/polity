import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { WikidataEntity } from '../net/wiki'
import { chambersOf } from './chambers'

const graph: Record<string, WikidataEntity> = {}

vi.mock('../net/wiki', async original => ({
  ...(await original<typeof import('../net/wiki')>()),
  getEntities: async (ids: string[]) => Object.fromEntries(ids.map(id => [id, graph[id]])),
}))

const item = (id: string, ended?: string) => ({
  mainsnak: { datavalue: { value: { id } } },
  rank: 'normal',
  ...(ended ? { qualifiers: { P582: [{ datavalue: { value: { time: ended } } }] } } : {}),
})
const entity = (label: string, claims: Record<string, unknown[]>) =>
  ({ labels: { en: { value: label } }, claims }) as unknown as WikidataEntity

beforeEach(() => {
  for (const id of Object.keys(graph)) delete graph[id]
  graph.Q37002670 = entity('unicameral legislature', {})
})

describe('a legislature that has ended', () => {
  it('is reported as what the country had, not as nothing', async () => {
    // Burkina Faso, whose only P194 statement closed with the January 2022
    // coup. The Assembly's own item was never marked dissolved.
    graph.Q965 = entity('Burkina Faso', { P194: [item('Q619238', '+2022-01-23T00:00:00Z')] })
    graph.Q619238 = entity('National Assembly of Burkina Faso', {
      P31: [item('Q37002670')],
      P1366: [item('Q113571710')],
    })
    graph.Q113571710 = entity("People's Legislative Assembly", {})

    expect(await chambersOf('Q965')).toEqual([
      {
        qid: 'Q619238',
        role: 'unicameral',
        name: 'National Assembly of Burkina Faso',
        inferred: true,
        dissolved: true,
        ended: '2022-01-23',
        replaced_by: { qid: 'Q113571710', label: "People's Legislative Assembly" },
      },
    ])
  })

  it('takes the last one to end, not every one there has been', async () => {
    graph.Q1 = entity('Somewhere', {
      P194: [
        item('Q10', '+1960-00-00T00:00:00Z'),
        item('Q11', '+2021-05-01T00:00:00Z'),
      ],
    })
    graph.Q10 = entity('Colonial Assembly', { P31: [item('Q37002670')] })
    graph.Q11 = entity('National Assembly', { P31: [item('Q37002670')] })
    expect((await chambersOf('Q1')).map(ref => ref.name)).toEqual(['National Assembly'])
  })

  it('never outranks one that is sitting', async () => {
    // Taiwan: the Legislative Yuan is open and four others have closed.
    graph.Q865 = entity('Taiwan', {
      P194: [item('Q20', '+2005-01-01T00:00:00Z'), item('Q21')],
    })
    graph.Q20 = entity('National Assembly', { P31: [item('Q37002670')] })
    graph.Q21 = entity('Legislative Yuan', { P31: [item('Q37002670')] })
    const refs = await chambersOf('Q865')
    expect(refs.map(ref => ref.name)).toEqual(['Legislative Yuan'])
    expect(refs[0]).not.toHaveProperty('dissolved')
  })

  it('is still nothing where the graph names none', async () => {
    graph.Q2 = entity('Nowhere', {})
    expect(await chambersOf('Q2')).toEqual([])
  })
})
