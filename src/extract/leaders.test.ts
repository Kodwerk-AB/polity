import { describe, expect, it, vi } from 'vitest'
import { jointHolders, leaderFields, leaderLines, linesFrom, officeOf } from './leaders'

const wiki = vi.hoisted(() => ({ getArticle: vi.fn(), expandTemplates: vi.fn() }))
vi.mock('../net/wiki', () => wiki)

/** Markup below is the live infobox of the named country, December 2026. */

const LONG_REF =
  '<ref>{{cite news |last1=Robles |first1=Frances |title=Haitian Prime Minister Is Fired, Adding to the Nation\'s Turmoil |url=https://www.nytimes.com/2024/11/10/us/haiti-prime-minister-garry-conille-fired.html |access-date=10 November 2024 |work=[[The New York Times]] |date=10 November 2024 |archive-url=https://web.archive.org/web/20241110220503/https://www.nytimes.com/2024/11/10/us/haiti-prime-minister-garry-conille-fired.html |url-status=live }}</ref>'

const HAITI = `{{Infobox country
| leader_title1          = [[President of Haiti|President]]
| leader_name1           = ''Vacant''
| leader_title2          = [[Prime Minister of Haiti|Prime Minister]]
| leader_name2           = [[Alix Didier Fils-Aimé]] (acting)${LONG_REF}
| legislature            = [[National Assembly (Haiti)|National Assembly]]
}}`

const GUINEA_BISSAU = `{{Infobox country
| leader_title1          = [[Chief of the High Command]] and [[President of Guinea-Bissau|Transitional President]]{{efn|In his capacity as Chairman of the High Military Command for the Restoration of National Security and Public Order.<ref>{{Cite web|url=https://www.france24.com/en/africa/20251127-general-horta-nta-sworn-in-as-guinea-bissau-transitional-leader-following-coup|title=General Horta N'Tam sworn in|date=27 November 2025|website=France 24}}</ref>}}
| leader_name1           = [[Horta Inta-A Na Man]]
| leader_title2          = {{nowrap|[[List of prime ministers of Guinea-Bissau|Prime Minister]]}}
| leader_name2           = [[Ilídio Vieira Té]]<ref name="pm">{{cite news |url=https://apnews.com/article/guinea-bissau-military-takeover-ecowas-0d06bcc9cf7eaf29243a1fcf6d7b307a |title=Guinea-Bissau soldiers appoint ally of deposed president as prime minister |work=AP News |date=28 November 2025}}</ref>
}}`

describe('linesFrom', () => {
  it('keeps an officeholder behind a long reference', () => {
    // Both lines ran past 260 characters on citation markup and were dropped.
    const haiti = linesFrom(HAITI).join('\n')
    expect(haiti).toContain('[[Alix Didier Fils-Aimé]] (acting)')
    expect(haiti).not.toContain('nytimes')
    const bissau = linesFrom(GUINEA_BISSAU).join('\n')
    expect(bissau).toContain('Ilídio Vieira Té')
    expect(bissau).toContain('Transitional President')
  })

  it('keeps what a footnote says about a rival, without its citations', () => {
    // Sudan, Yemen and Libya name rival claimants ONLY in the footnote.
    const text = linesFrom(`{{Infobox country
| leader_title1 = [[Prime Minister of Libya|Prime Minister]]
| leader_name1 = [[Abdul Hamid Dbeibeh]]{{efn|Disputed with [[Osama Hammad]], head of the [[Government of National Stability]], which is recognised by the [[House of Representatives (Libya)|House of Representatives]] as the acting Prime Minister of Libya<ref>x</ref>}}
}}`).join('\n')
    expect(text).toContain('Abdul Hamid Dbeibeh')
    expect(text).toContain('Disputed with [[Osama Hammad]]')
    expect(text).not.toContain('<ref')
  })

  it('shortens a footnote rather than losing the line it hangs on', () => {
    const line = linesFrom(`{{Infobox country
| leader_title1 = President
| leader_name1 = [[A Person]]{{efn|${'very long '.repeat(200)}}}
}}`)[1]!
    expect(line).toContain('[[A Person]]')
    expect(line.length).toBeLessThan(500)
  })
})

describe('leaderFields', () => {
  it('reads an explicit vacancy', () => {
    const [president, premier] = leaderFields(HAITI)
    expect(president).toMatchObject({ title: 'President', vacant: true, names: [] })
    expect(premier).toMatchObject({
      title: 'Prime Minister',
      vacant: false,
      names: [{ name: 'Alix Didier Fils-Aimé', article: 'Alix Didier Fils-Aimé' }],
    })
    // Panama writes it as a link.
    expect(
      leaderFields("| leader_title1 = Vice President\n| leader_name1 = ''[[Power vacuum|Vacant]]''\n}}")[0]!
        .vacant
    ).toBe(true)
  })

  it('reads every joint holder, in order', () => {
    const [andorra] = leaderFields(`| leader_title1 = [[Co-princes of Andorra|Co-princes]]
| leader_name1 = {{plainlist|
* [[Josep-Lluís Serrano Pentinat]]
* [[Emmanuel Macron]]
}}
| leader_title2 = Head of government
}}`)
    expect(andorra!.names.map(person => person.name)).toEqual([
      'Josep-Lluís Serrano Pentinat',
      'Emmanuel Macron',
    ])
    // San Marino, once `{{current leader|San Marino|Captains Regent}}` is expanded.
    const [regents] = leaderFields(
      '| leader_title1 = [[Captains Regent]]\n| leader_name1 = [[Gerardo Giovagnoli]] and [[William Casali]]<span style="display:none" data-plural="1"></span>\n}}'
    )
    expect(regents!.names.map(person => person.name)).toEqual([
      'Gerardo Giovagnoli',
      'William Casali',
    ])
  })

  it('does not read a footnote as a joint holder', () => {
    const [sudan] = leaderFields(
      '| leader_title1 = President\n| leader_name1 = [[Abdel Fattah al-Burhan]]{{refn|group="n"|Disputed by [[Hemedti]]}}\n}}'
    )
    expect(sudan!.names.map(person => person.name)).toEqual(['Abdel Fattah al-Burhan'])
  })
})

describe('jointHolders', () => {
  const field = (title: string, name: string) =>
    leaderFields(`| leader_title1 = ${title}\n| leader_name1 = ${name}\n}}`)

  it('names the equals of a joint head of state', () => {
    const regents = field('Captains Regent', '[[Gerardo Giovagnoli]] and [[William Casali]]')
    expect(jointHolders(regents, 'Gerardo Giovagnoli').map(person => person.name)).toEqual([
      'William Casali',
    ])
  })

  it('reads a presidency of three, not the word beside its chair', () => {
    const bosnia = field(
      'Members of the Presidency',
      '{{nowrap|[[Željka Cvijanović]] ([[Chairman of the Presidency of Bosnia and Herzegovina|Chairwoman]])<br>[[Darijana Filipović]]<br>[[Denis Bećirović]]}}'
    )
    expect(jointHolders(bosnia, 'Željka Cvijanović').map(person => person.name)).toEqual([
      'Darijana Filipović',
      'Denis Bećirović',
    ])
  })

  it('leaves out somebody the line marks as a deputy', () => {
    const swiss = field(
      'Federal Councillors',
      '{{unbulleted list | [[Guy Parmelin]] <small>([[President of the Swiss Confederation|President]])</small> | [[Ignazio Cassis]] <small>([[Vice President of Switzerland|Vice president]])</small> }}'
    )
    expect(jointHolders(swiss, 'Guy Parmelin')).toEqual([])
  })

  it('finds nobody where one person holds the office', () => {
    expect(jointHolders(field('President', '[[A Person]]'), 'A Person')).toEqual([])
    expect(jointHolders(field('President', '[[A Person]]'), 'Somebody Else')).toEqual([])
  })
})

describe('officeOf', () => {
  it('recognises the two offices by their plain titles', () => {
    expect(officeOf('President')).toBe('head_of_state')
    expect(officeOf('Monarch')).toBe('head_of_state')
    expect(officeOf('Transitional President')).toBe('head_of_state')
    expect(officeOf('Prime Minister')).toBe('head_of_government')
    expect(officeOf('Chancellor')).toBe('head_of_government')
  })

  it('never takes a deputy or a presiding officer for one', () => {
    // Venezuela, Kiribati, Panama and South Sudan all leave the VICE
    // presidency vacant; emptying the presidency on that would be absurd.
    for (const title of [
      'Vice President',
      'First Vice President',
      'Deputy Prime Minister',
      'President of the National Assembly',
      'Senate President',
      'Chief Justice',
    ]) {
      expect(officeOf(title), title).toBeUndefined()
    }
  })
})

describe('leaderLines', () => {
  const sanMarino = {
    title: 'San Marino',
    revid: 1,
    wikitext: `{{Infobox country
| leader_title1 = [[Captains Regent]]
| leader_name1 = {{current leader|San Marino|Captains Regent}}
}}`,
  }

  it('resolves a name kept in a shared template', async () => {
    wiki.getArticle.mockResolvedValue(sanMarino)
    wiki.expandTemplates.mockResolvedValue(['[[Gerardo Giovagnoli]] and [[William Casali]]'])
    const lines = await leaderLines('San Marino')
    expect(wiki.expandTemplates).toHaveBeenCalledWith([
      '{{current leader|San Marino|Captains Regent}}',
    ])
    expect(lines!.text).toContain('[[Gerardo Giovagnoli]] and [[William Casali]]')
    expect(lines!.fields[0]!.names).toHaveLength(2)
  })

  it('leaves the template in place when it cannot be expanded', async () => {
    // Still "unreadable" to the model, never "this office does not exist".
    wiki.getArticle.mockResolvedValue(sanMarino)
    wiki.expandTemplates.mockResolvedValue(undefined)
    const lines = await leaderLines('San Marino')
    expect(lines!.text).toContain('{{current leader|San Marino|Captains Regent}}')
    expect(lines!.fields[0]).toMatchObject({ names: [], vacant: false })
  })
})

describe('leaderFields: comments', () => {
  it('finds a field that starts where a comment ends, and not one inside it', () => {
    // The Democratic Republic of the Congo. The name ran into the title above
    // it, and a country with a prime minister read as having none.
    const fields = leaderFields(
      `| leader_title2 = [[Prime Minister]]
<!--Approved by the National Assembly, see footnote-->| leader_name2 = [[Judith Suminwa]]
<!--
| leader_title3 = [[Vice President]]
| leader_name3 = [[Nobody]]
-->| area = 1`
    )
    expect(fields).toEqual([
      {
        title: 'Prime Minister',
        names: [{ name: 'Judith Suminwa', article: 'Judith Suminwa' }],
        vacant: false,
      },
    ])
  })
})
