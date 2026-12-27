import { describe, expect, it } from 'vitest'
import type { ExtractedBloc } from './model'
import { attachDetail, onStatedSides, separateDetail, seatRows } from './rows'
import { bulleted } from '../net/wiki'

/** Live markup, December 2026, with the colour boxes left in. */

const LATVIA = `;Government ([[Second Kulbergs cabinet]]) (51)
* {{Color box|{{party color|United List}}|border=grey}} [[United List|AS]] (41){{efn|
*{{Color box|{{party color|Latvian Association of Regions}}|border=}} [[Latvian Association of Regions|LRA]] (18)
*{{Color box|{{party color|Latvian Green Party}}|border=black}} [[Latvian Green Party|LZP]] (13)
*{{Color box|{{party color|Independent}}|border=silver}} [[Independent politician|Independent (''Latvijas Restarts'')]] (6)
*{{Color box|{{party color|Liepāja Party}}|border=black}} [[Liepāja Party|LP]] (3)
*{{Color box|{{party color|Izaugsme}}|border=black}} [[Izaugsme|I]] ([[Andris Skride|1]])}}
* {{Color box|{{party color|National Alliance (Latvia)}}|border=grey}} [[National Alliance (Latvia)|NA]] (10)
;Opposition (49)
* {{Color box|{{party color|Latvia First}}|border=grey}} [[Latvia First|LPV]] (17){{efn|
*{{Color box|{{party color|Latvia First}}|border=black}} [[Latvia First|LPV]] (12)
*{{Color box|#9D2235}} [[Together for Latvia|KL]] (3)
*{{Color box|#DB843D}} [[Daugavpils — mana pils|DMP]] ([[Olga Petkeviča|1]])
*{{Color box|#002e5d}} [[Let's Go, Latgale!|SL!]] ([[Aleksejs Mackevičs|1]])}}
* {{Color box|{{party color|Sovereign Power (Latvia)}}|border=grey}} [[Sovereign Power (Latvia)|SV]]/[[Alliance of Young Latvians|AJ]] (15){{efn|
*{{Color box|{{party color|Sovereign Power (Latvia)}}|border=black}} [[Sovereign Power (Latvia)|SV]] (9)
*{{Color box|{{party color|Alliance of Young Latvians}}|border=black}} [[Alliance of Young Latvians|AJ]] (4)
*{{Color box|{{party color|Latvian Russian Union}}|border=black}} [[Latvian Russian Union|LKS]] (2)}}
* {{Color box|{{party color|The Progressives (Latvia)}}|border=grey}} [[The Progressives (Latvia)|PRO]] (10)
* {{Color box|{{party color|New Unity}}|border=grey}} [[New Unity|JV]] (7){{efn|
*{{Color box|{{party color|Unity (Latvia)}}|border=black}} [[Unity (Latvia)|V]] (6)
*{{Color box|#8C0C03}} [[For Kuldīga Municipality|KN]] ([[Inga Bērziņa|1]])}}`

const total = (markup: string) => seatRows(markup).reduce((sum, row) => sum + row.seats, 0)

describe('separateDetail: footnotes', () => {
  it('leaves the rows of Latvia that sum to the Saeima', () => {
    const { text } = separateDetail(LATVIA)
    expect(seatRows(text).map(row => [row.name, row.seats])).toEqual([
      ['AS', 41], ['NA', 10], ['LPV', 17], ['SV/AJ', 15], ['PRO', 10], ['JV', 7],
    ])
    expect(total(text)).toBe(100)
    // The headers that say who governs are untouched.
    expect(text).toContain(';Government')
    expect(text).toContain(';Opposition')
  })

  it('keeps the member parties, on their own parent', () => {
    const { details } = separateDetail(LATVIA)
    expect(details.map(detail => detail.parent.article)).toEqual([
      'United List', 'Latvia First', 'Sovereign Power (Latvia)', 'New Unity',
    ])
    expect(details[0]!.members).toEqual([
      { name: 'LRA', article: 'Latvian Association of Regions', seats: 18 },
      { name: 'LZP', article: 'Latvian Green Party', seats: 13 },
      { name: 'Independent (Latvijas Restarts)', article: 'Independent politician', seats: 6 },
      { name: 'LP', article: 'Liepāja Party', seats: 3 },
      { name: 'I', article: 'Izaugsme', seats: 1 },
    ])
  })

  it('takes a second footnote, and one inside another, off the same row', () => {
    // Israel hangs prose and a list on one row; Italy nests a list in a list.
    const { text, details } = separateDetail(`'''Government (87)'''
* {{Color box|x}} [[Yashar (political party)|Yashar]] (21){{efn|Six MKs intend to join (6).<ref>{{cite web|title=x (4)}}</ref>|name=splitben}}{{efn|
* {{Color box|y}} Yesodot Yisrael (2)}}
* {{Color box|z}} [[B'Yachad (political alliance)|B'Yachad]] (11){{efn|
* {{Color box|#44C5BF}} [[Bennett 2026]] (6){{efn|name=splitben}}
* {{Color box|w}} [[Yesh Atid]] (5)}}
* {{Color box|l}} [[Lega (political party)|Lega]] (55){{efn|
* {{Color box|l}} [[Lega (political party)|Lega]] (55){{efn|
* {{Color box|#A5C1D1}} {{abbr|LCD|Christian Democratic Liberals}} ([[Andrea de Bertoldi|1]])}}}}`)
    expect(total(text)).toBe(87)
    expect(details.map(detail => detail.members.map(member => member.name))).toEqual([
      ['Yesodot Yisrael'],
      ['Bennett 2026', 'Yesh Atid'],
      // A footnote that only repeats its parent adds nothing; what it holds does.
      ['LCD'],
    ])
  })

  it('never touches a chamber that has no nesting', () => {
    // DECISIONS.md: a rule that dropped rows on arithmetic alone deleted the
    // CDU from the Bundestag and the Conservatives from the Commons.
    const bundestag = `'''Government (328)'''
* [[CDU/CSU]] (208)
* [[Social Democratic Party of Germany|SPD]] (120)
'''Opposition (302)'''
* [[Alternative for Germany|AfD]] (151)
* [[Alliance 90/The Greens|Greens]] (85)
* [[Die Linke]] (64)
* [[Independent politician|Independent]] (2)`
    expect(separateDetail(bundestag)).toEqual({ text: bundestag, details: [], groups: [] })
  })
})

describe('separateDetail: collapsible lists', () => {
  it('seats the coalition in the title and keeps its parties as detail', () => {
    // Serbia, where 102 seats were counted once for the list and once by party.
    const { text, details } = separateDetail(`{{Color box|{{party color|Student List}}|border=darkgray}} [[Student List|SL]] (140)
{{Collapsible list
| framestyle = border: 0; padding: 0; text-align: left;
| bullets = yes
| title = {{Color box|{{party color|Serbian Progressive Party}}|border=darkgray}} [[United Serbia (2026 coalition)|AV–SP]] (102){{efn|Nikola Vukelić is counted as a member.<ref>x</ref>}}
| {{Color box|a}} [[Serbian Progressive Party|SNS]] (86)
| {{Color box|b}} [[Serbian Radical Party|SRS]] (16)}}
{{plainlist}}
* {{Color box|c}} Unaffiliated (1){{efn|Marko Korać did not join.}}<br />
* '''National minorities:'''
* {{Color box|d}} [[Alliance of Vojvodina Hungarians|VMSZ/SVM]] (7)`)
    expect(seatRows(text).map(row => [row.name, row.seats])).toEqual([
      ['SL', 140], ['AV–SP', 102], ['Unaffiliated', 1], ['VMSZ/SVM', 7],
    ])
    expect(details).toHaveLength(1)
    expect(details[0]!.parent.article).toBe('United Serbia (2026 coalition)')
    expect(details[0]!.members.map(member => member.name)).toEqual(['SNS', 'SRS'])
  })

  it('leaves a collapsed SIDE of the chamber alone', () => {
    const side = `{{Collapsible list
| title = '''Opposition (30)'''
| [[A Party]] (20)
| [[B Party]] (10)}}`
    expect(separateDetail(side)).toEqual({ text: side, details: [], groups: [] })
  })
})

describe('separateDetail: nested bullets', () => {
  it('seats the parties of a group they fully account for', () => {
    // Ireland's technical groups. The members stay seated, as for Kenya's
    // alliances, and the group loses its count so it cannot be seated too.
    const { text, groups, details } = separateDetail(`'''Opposition (18)'''
* [[Labour Party (Ireland)|Labour]] (11)
* [[34th Dáil#Independent Group|''Independent Group'']] (7)
** [[Independent Ireland]] (4)
** [[Aontú]] (2)
** [[Independent politician (Ireland)|Independent]] ([[Paul Gogarty|1]])`)
    expect(total(text)).toBe(18)
    expect(text).toContain("''Independent Group''")
    expect(details).toEqual([])
    expect(groups).toHaveLength(1)
    expect(groups[0]!.name).toBe('Independent Group')
    expect(groups[0]!.members.map(member => member.name)).toEqual([
      'Independent Ireland', 'Aontú', 'Independent',
    ])
  })

  it('sees the same nesting in a rendered page, blank lines and all', () => {
    const html = `<dl><dd><a href="/wiki/Sinn">Sinn</a> (6)</dd>
<dd>Independent Group (8)
<dl><dd>Independent (8)</dd></dl></dd>
<dd>Aontú (1)</dd></dl>`
    const { text, groups } = separateDetail(bulleted(html).replace(/\n/g, '\n\n'))
    expect(total(text)).toBe(15)
    expect(groups.map(group => group.name)).toEqual(['Independent Group'])
  })

  it('seats the parties of a group whose own total is slightly off', () => {
    // Kenya: 179 over parties that sum to 176, and 158 over 161.
    const { text } = separateDetail(`* [[Kenya Kwanza]] (179)
** [[United Democratic Alliance (Kenya)|UDA]] (143)
** [[Amani National Congress|ANC]] (33)
* [[Azimio la Umoja]] (158)
** [[Orange Democratic Movement|ODM]] (161)`)
    expect(total(text)).toBe(337)
  })

  it('seats the group when its sub-rows cover only part of it', () => {
    // Kyrgyzstan: two of Eldik's seventeen belong to Yntymak.
    const { text, details, groups } = separateDetail(`* [[Eldik]] (17)
** [[Yntymak (political party)|Yntymak]] (2)
* [[Ala-Too (parliamentary group)|Ala-Too]] (15)`)
    expect(total(text)).toBe(32)
    expect(groups).toEqual([])
    expect(details).toEqual([
      {
        parent: { name: 'Eldik', article: 'Eldik', seats: 17 },
        members: [{ name: 'Yntymak', article: 'Yntymak (political party)', seats: 2 }],
      },
    ])
  })

  it('leaves a standing header and the parties under it alone', () => {
    const nested = `* '''Government (12)'''
** [[A Party]] (8)
** [[B Party]] (4)`
    expect(separateDetail(nested)).toEqual({ text: nested, details: [], groups: [] })
  })
})

describe('seatRows', () => {
  it('reads a name through the templates around it', () => {
    expect(
      seatRows(`* {{nowrap|{{color box|{{party color|X}}|border=silver}} National Sovereign League (15)}}
:{{Party index link|Independent politician (Ireland)|border=darkgray}}&nbsp;(8)
* {{color box|a}} {{interlanguage link|Alliance of Greeks|el|Συμμαχία}} (3)
* {{abbr|LCD|Christian Democratic Liberals}} ([[Andrea de Bertoldi|1]])
* [[Prosperous Justice Party]] (2020)`)
    ).toEqual([
      { name: 'National Sovereign League', seats: 15 },
      {
        name: 'Independent politician (Ireland)',
        article: 'Independent politician (Ireland)',
        seats: 8,
      },
      { name: 'Alliance of Greeks', seats: 3 },
      { name: 'LCD', seats: 1 },
    ])
  })
})

describe('attachDetail', () => {
  const bloc = (name: string, seats: number, article?: string) => ({
    name, seats, standing: 'government' as const, ...(article ? { article } : {}),
  })

  it('hangs the parties on the bloc the model returned', () => {
    const { details, groups } = separateDetail(LATVIA)
    const [as, na] = attachDetail(
      [bloc('United List', 41, 'United List'), bloc('National Alliance', 10, 'National Alliance (Latvia)')],
      { details, groups }
    )
    expect(as!.members).toHaveLength(5)
    expect(na).not.toHaveProperty('members')
  })

  it('tells two rows of one name apart by their seats', () => {
    // Romania lists "Independent (1)" and "Independent (13)" on two sides.
    const details = [
      { parent: { name: 'Independent', seats: 13 }, members: [{ name: 'UNIT', seats: 4 }] },
    ]
    const [one, thirteen] = attachDetail(
      [bloc('Independent', 1), bloc('Independent', 13)], { details, groups: [] }
    )
    expect(one).not.toHaveProperty('members')
    expect(thirteen!.members).toHaveLength(1)
  })

  it('names the group its members sat in', () => {
    const groups = [{ name: 'Independent Group', members: [{ name: 'Aontú', article: 'Aontú', seats: 2 }] }]
    expect(attachDetail([bloc('Aontú', 2, 'Aontú')], { details: [], groups })[0]!.alliance).toBe(
      'Independent Group'
    )
  })
})

describe('separateDetail: a heading that only counts what is small', () => {
  const list = (title: string) =>
    `* [[Big Party]] (34)\n{{Collapsible list|title = ${title}\n|* [[Small One]] (9)\n* [[Small Two]] (8)\n}}`

  it.each([
    ['a collapsed list', list('Parties with <10 seats each (17)')],
    // DR Congo: 29 parties were published as one bloc of 138.
    [
      'a footnote',
      ": {{nowrap|{{Color box|#0000FF}} [[Big Party]] (34)}}\n: {{nowrap|{{Color box|#00000000|︙|border=#00000000}} ''Parties with <10 seats each'' (17)}}{{efn|\n* [[Small One]] (9)\n* [[Small Two]] (8)}}\n",
    ],
  ])('seats the parties, not the heading, in %s', (_shape, field) => {
    const { text, details } = separateDetail(field)
    expect(seatRows(text).map(row => [row.name, row.seats])).toEqual([
      ['Big Party', 34],
      ['Small One', 9],
      ['Small Two', 8],
    ])
    expect(details).toEqual([])
  })

  it('still seats a named alliance once', () => {
    const { text, details } = separateDetail(list('[[Some Alliance]] (17)'))
    expect(seatRows(text).map(row => row.name)).toEqual(['Big Party', 'Some Alliance'])
    expect(details).toHaveLength(1)
  })
})

describe('onStatedSides', () => {
  const bloc = (name: string, seats: number, standing = 'government') => ({ name, seats, standing }) as ExtractedBloc
  const sides = (text: string, blocs: ExtractedBloc[]) =>
    onStatedSides(blocs, text).map(row => row.standing)

  it('takes no side where the source marks none', () => {
    // Serbia: two rival lists were both published as the government.
    const serbia = "* [[Student List|SL]] (140)\n* [[AV–SP]] (102)\n* '''National minorities:'''\n* [[VMSZ]] (2)"
    expect(sides(serbia, [bloc('SL', 140), bloc('AV–SP', 102), bloc('VMSZ', 2)])).toEqual([
      'non_attached',
      'non_attached',
      'non_attached',
    ])
  })

  it('is not told a side by a party that has the word in its name', () => {
    const sudan = "* [[SPLM]] (332)\n* [[SPLM-in-Opposition]] (128)"
    expect(sides(sudan, [bloc('SPLM', 332), bloc('SPLM-in-Opposition', 128, 'opposition')])).toEqual([
      'non_attached',
      'non_attached',
    ])
  })

  it('does not read "Others" as the opposition', () => {
    const text = "'''Majority (74)'''\n: [[PNC]] (74)\n'''Minority (13)'''\n: [[MDP]] (13)\n'''Others (6)'''\n: [[MDA]] (6)"
    expect(sides(text, [bloc('PNC', 74), bloc('MDP', 13, 'opposition'), bloc('MDA', 6, 'opposition')])).toEqual([
      'government',
      'opposition',
      'non_attached',
    ])
  })

  it('reads a side written as a legend', () => {
    const tuvalu = "{{legend|#555555|'''[[Teo Ministry|Government]]''' (10)}}\n{{legend|#DCDCDC|'''Opposition''' (6)}}"
    expect(sides(tuvalu, [bloc('Government', 10), bloc('Opposition', 6, 'opposition')])).toEqual([
      'government',
      'opposition',
    ])
  })

  it('leaves the ruling party of a one-party state in government', () => {
    expect(onStatedSides([bloc('CPV', 482)], '* [[CPV]] (482)', true)[0]!.standing).toBe('government')
  })

  it('keeps vacant seats and the speaker', () => {
    expect(sides('* [[A]] (3)\n* Vacant (1)', [bloc('A', 3), bloc('Vacant', 1, 'vacant')])).toEqual([
      'non_attached',
      'vacant',
    ])
  })
})
