import { mkdirSync, writeFileSync, copyFileSync, readFileSync, rmSync } from 'node:fs'
import type { PolityDataset } from '../src/types/polity'

/**
 * Split the dataset into what a consumer actually fetches.
 *
 * The whole file is 2.4MB and the median country is 6.8KB. Someone who wants
 * Sweden's Riksdag should not download 192 other parliaments to get it, so the
 * same build emits per-country files alongside the complete one — a 350×
 * saving for the common case, at the cost of some duplicated bytes in a repo
 * that is already mostly one JSON file.
 *
 * Served from GitHub Pages rather than raw.githubusercontent.com. Raw serves
 * `content-type: text/plain`, so a browser will not parse it as JSON without
 * the consumer overriding it; Pages serves `application/json` and honours
 * CORS. Both stay available — the raw URL is the one that survives a Pages
 * outage, and neither costs anything to keep.
 */

/** Every version still served. v1 keeps the shape its consumers were promised. */
const VERSIONS = [
  { version: 'v1', data: 'data/polity.json', schema: 'schema/openapi.json' },
  { version: 'v2', data: 'data/polity.v2.json', schema: 'schema/openapi.v2.json' },
]

for (const { version, data, schema } of VERSIONS) {
  const dataset: PolityDataset = JSON.parse(readFileSync(data, 'utf8'))

  // Start empty. A country that leaves a version would otherwise keep its last
  // file: Haiti left v1, and its dissolved council was still being served.
  rmSync(`site/${version}`, { recursive: true, force: true })
  mkdirSync(`site/${version}/countries`, { recursive: true })

  // The complete dataset, unchanged.
  copyFileSync(data, `site/${version}/polity.json`)
  copyFileSync(schema, `site/${version}/openapi.json`)

  // One file per country, keyed by the ISO code a consumer already has.
  for (const [iso, country] of Object.entries(dataset.countries)) {
    writeFileSync(`site/${version}/countries/${iso}.json`, `${JSON.stringify(country)}\n`)
  }

  /**
   * An index worth fetching on its own.
   *
   * Enough to render a country list, a picker or a coverage table without
   * pulling any country file: the name, how many chambers, how many seats, and
   * the two fields most likely to be filtered on. 193 rows, a few KB.
   */
  const index = {
    schema_version: dataset.schema_version,
    generated_at: dataset.generated_at,
    countries: Object.entries(dataset.countries).map(([iso, country]) => ({
      iso,
      name: country.name,
      form: country.form,
      chambers: country.chambers.length,
      seats: country.chambers.reduce((total, chamber) => total + chamber.seats_total, 0),
      ...(country.legislature ? { legislature: country.legislature.state } : {}),
      ...(country.democracy ? { democracy: country.democracy.score } : {}),
      // The weakest confidence of any chamber — what a consumer should trust the
      // country to no more than.
      confidence:
        !country.chambers.length ||
        country.chambers.some(chamber => chamber.confidence === 'flagged')
        ? 'flagged'
        : country.chambers.some(chamber => chamber.confidence === 'partial')
          ? 'partial'
          : 'high',
    })),
    omissions: dataset.omissions,
  }
  writeFileSync(`site/${version}/index.json`, `${JSON.stringify(index, null, 1)}\n`)

  console.log(
    `wrote site/${version} — ${Object.keys(dataset.countries).length} country files, index, dataset, schema`
  )
}

// GitHub Pages runs Jekyll by default, which ignores directories starting with
// an underscore and can rewrite files. Nothing here needs processing.
writeFileSync('site/.nojekyll', '')
