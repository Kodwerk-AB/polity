import { expect, it, vi } from 'vitest'
import { hashOf } from '../net/cache'
import { chamberSource } from './source'

const wiki = vi.hoisted(() => ({ getArticle: vi.fn(), getRenderedInfobox: vi.fn() }))
vi.mock('../net/wiki', () => wiki)

const read = async (rows: string) => {
  const wikitext = `{{Infobox legislature\n| name = A Chamber\n| political_groups1 = ${rows}\n| last_election1 = 2024\n}}`
  wiki.getArticle.mockResolvedValue({ title: 'A Chamber', revid: 1, wikitext })
  return (await chamberSource('A Chamber'))!
}

/**
 * An answer is cached against what the model was SHOWN. It used to be cached
 * against the raw field, so a change to how rows are separated reused every
 * answer to the old text, and the rebuild meant to apply it changed nothing.
 */
it('identifies the text the model reads, apart from the field it came from', async () => {
  const plain = await read('\n* [[Reds]] (30)\n* [[Blues]] (20)')
  const noted = await read('\n* [[Reds]] (30){{efn|\n* [[Red Youth]] (4)}}\n* [[Blues]] (20)')
  expect(noted.hash).not.toBe(plain.hash)
  expect(plain.textHash).toMatch(/^sha256:/)
  expect(noted.textHash).toBe(plain.textHash)
  expect(plain.textHash).not.toBe(hashOf(plain.text))
})
