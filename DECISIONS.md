# How each judgement is made

Most fields in this dataset are read from a source and reported. A few are
**judgements** — `contestation`, `selection`, `form`, `standing`, `authority`,
`confidence` — where the sources disagree, say nothing, or say something that
needs interpreting.

This file states each rule, in the order it fires, with the case that forced it.
It exists so a consumer can decide whether they agree, and re-derive a different
answer from the same fields if they do not.

The counts below are from the build of 21 December 2026 unless a passage says
otherwise: **196 countries, 276 chambers, 2,176 seat rows, 1,419 parties.** That
build predates the rules marked *(December 2026)*, so the next one will move
them.

---

## `selection` — how members reach their seats

**Read from the chamber article's `voting_system` field.** Multiple values are
reported where a chamber uses more than one method.

| Pattern in `voting_system` | Value |
| --- | --- |
| "direct", "proportional representation", "first-past-the-post", "party-list", "two-round", "single transferable", "universal suffrage" | `directly_elected` |
| "indirect", "electoral college", "elected by the state/regional/provincial…" | `indirectly_elected` |
| "appointed", "appointment", "nominated by", "hereditary" | `appointed` |
| field absent or empty | `role` default: `indirectly_elected` for an upper house, `directly_elected` otherwise |

Result: `directly_elected` 215, `indirectly_elected` 48, `appointed` 27.

**Why not infer it from `role`.** That was the original rule — every upper house
`indirectly_elected` — and it is wrong in both directions. Australia's,
Palau's and Micronesia's upper chambers are directly elected; Canada's,
Jamaica's and Antigua's are appointed outright. The guess produced 12 chambers
reading `directly_elected` and `appointed` simultaneously.

**Mixed chambers are reported as mixed.** Bhutan's National Council is "20 seats
by first-past-the-post, 5 nominated by the Druk Gyalpo" and carries both values.
So does Eswatini's House of Assembly. These are not contradictions.

**An empty field is absent, not a match.** Oman's article leaves
`voting_system` blank; a regex spanning the newline captured the *next* field's
name — `| voting_system2 =` — which matched the elected pattern on the word
"voting" itself. The value must now be on the same line.

---

## `contestation` — whether the seats were actually contested

Four rules, in order. The first that applies wins.

### 1. Where the form is decisive

| `form` | `contestation` |
| --- | --- |
| `one_party_state` | `uncontested` |
| `military_junta`, `transitional` | `suspended` |
| `absolute_monarchy` | `appointed` |
| `theocracy` | `restricted` |
| `dominant_party_state` | `uncontested` at ≥85% dominance, else `restricted` |

A state that permits no rival is not holding a contest whatever its turnout
says. An absolute monarchy's assembly is appointed by the monarch — that is what
makes it an absolute monarchy — so `restricted` overstated it: there is no
contest to restrict.

### 2. A chamber nobody stands for election to

If `selection` says `appointed` and does not also say `directly_elected` →
`appointed`.

Antigua's, Barbados' and Trinidad's senates each seat three or four **named
parties**, because the prime minister and the leader of the opposition appoint
their own people. The benches therefore look exactly like an elected chamber's,
and the arithmetic in rule 4 called all three `competitive`. No contest was
held. Only `voting_system` separates them from Australia's Senate, which is
directly elected and otherwise identical in shape.

### 3. A chamber with no parties in it at all

| Condition | Value |
| --- | --- |
| `selection` includes `appointed` | `appointed` |
| `selection` includes `directly_elected` | `competitive` |
| neither stated, and an upper house or non-empty | `appointed` |
| neither stated, otherwise | `competitive` |

Two very different things look like this. An upper chamber of delegates —
Britain's Lords, Germany's Bundesrat — is appointed and always has been. But so
is a chamber where parties are **banned**: the UAE's Federal National Council
seats 40 members filed as one "Independent" row.

Before `voting_system` was consulted, this branch was reached by anything the
parser could not split into parties, and it filed Micronesia, the Marshall
Islands, Nauru and Palau — directly elected, genuinely contested, non-partisan
legislatures — alongside Saudi Arabia's Shura. Dataset-wide, 28 of 32
`appointed` chambers had fewer than two composition rows and **not one was
`high` confidence**: the value meant "we parsed nothing", not a finding.

### 4. Seat arithmetic

| Condition | Value |
| --- | --- |
| one party holds ≥99% of seats | `uncontested` |
| largest bloc ≥90% | `uncontested` |
| largest bloc ≥75% | `restricted` |
| opposition holds ≤5% | `restricted` |
| no row marked government **or** opposition | `unknown` |
| otherwise | `competitive` |

This exists because `form` is unusable for a third of the world: Wikidata's
`P122` returns nothing for 39 countries and a bare "republic" for 21 more. A
rule that only consulted the label defaulted all of them to `competitive`,
putting Cuba, Belarus, Cambodia, Equatorial Guinea and Turkmenistan in the same
bucket as Denmark.

`unknown` is a real answer. Switzerland files every party `non_attached`
because its executive is elected by the assembly rather than formed from a
majority; judging it on opposition share called one of the world's most
competitive parliaments `restricted`. But silence is not evidence of a contest
either — Tunisia, Kyrgyzstan and Liberia arrive fully unaligned too.

### 5. The landslide check

A verdict of `uncontested` or `restricted` **reached by rule 4** is given back
as `competitive` when V-Dem's electoral democracy index for the country is
**≥ 0.70**.

Seat concentration cannot tell a landslide from a rigged ballot — the two
produce identical numbers. Barbados' governing party took all 30 seats in 2022
in an election nobody disputes, and was called `uncontested` for it. V-Dem
scores Barbados 0.797 and Turkmenistan 0.148.

Three constraints on this:

- **One direction only.** It can clear a verdict, never impose one. A low score
  is never evidence *for* `uncontested`.
- **Only rule 4.** Verdicts from `form` or `voting_system` are evidence about
  the institution, not inferences from counts, and are not overridden.
- **Only an unambiguous score.** The bands overlap in the middle — Senegal
  (0.633) sits above Kenya (0.563), Guatemala (0.637) above the Maldives
  (0.556) — and no cut sorts those correctly. A middling score is treated as no
  evidence at all.

Rescued: Barbados, Mauritius. Unaffected: Belarus (0.163), Cuba (0.176),
Turkmenistan (0.148), Equatorial Guinea (0.172), Azerbaijan (0.171).

Result: `competitive` 158, `appointed` 34, `restricted` 24, `uncontested` 24,
`suspended` 19, `unknown` 14.

---

## `democracy` — the V-Dem score itself

Published on the country so a consumer can apply their own threshold rather
than inherit ours. Sourced from **Our World in Data's CC-BY mirror** of V-Dem's
electoral democracy index, because v-dem.net's own download sits behind a
registration form.

**Covers 172 of 193 members.** The omissions are small states — Antigua,
Belize, Saint Lucia, Monaco, much of the Pacific. Absence is `undefined` and
says nothing about the country: it must never be read as a low score. Four of
the clearest landslide false-positives (Antigua, Belize, Saint Lucia, Monaco)
are in that gap and remain uncorrected.

---

## `form` — the type of state

Taken from Wikidata `P122`, folded to a closed set, then **overridden by the
country article's `government_type` prose** where the two disagree, because the
prose is more specific and more current.

Result: `presidential_republic` 51, `parliamentary_republic` 47,
`constitutional_monarchy` 37, `semi_presidential_republic` 26,
`military_junta` 6, `dominant_party_state` 6, `other` 5, `transitional` 5,
`absolute_monarchy` 4, `theocracy` 3, `one_party_state` 3.

**Known defect.** The prose match is keyword-based and Pakistan's "Federal
parliamentary **Islamic** republic" yields `theocracy`, though the same string
literally contains "parliamentary republic". Mauritania's near-identical
"Unitary semi-presidential Islamic republic" is classified correctly, which
proves the inconsistency. Not yet fixed.

---

## `standing` — which side of the chamber a bloc sits on

Only the **government** side is read from the source; `opposition` is everything
left over. A source's own "opposition" field is populated for a fraction of
countries, so deriving it is both better covered and impossible to leave
inconsistent with the composition beside it.

`backing` is its own value because real chambers seat it: Sweden's government is
M+KD+L, and the Sweden Democrats hold no ministries while supplying the
majority. `speaker`, `non_attached` and `vacant` exist because the arithmetic
does not balance without them.

**Coalition headers are dropped.** Kenya's National Assembly is written as
"Kenya Kwanza — 179", then each of its fourteen member parties, then "Azimio la
Umoja — 158" and its nine. Every row is true, but the chamber seats 349 and the
rows summed to **686**: each seat counted twice, once under its party and once
under its alliance.

The header is identified **only** by a parent-link — the model's own `alliance`,
or since December 2026 the depth of the bullets — and never by arithmetic. An earlier version dropped any row whose seats equalled the
sum of the rows beneath it, which is a common coincidence: it deleted the CDU
from the Bundestag and the Conservatives from the Commons. A wrong drop silently
removes a real party, which is worse than the double-count it fixes.

Members are kept and the header dropped, because "which parties sit in this
parliament" is the question the data answers; the alliance survives on each
member's `alliance` field.

**Nested parties are separated before the model reads anything** *(December
2026)*. The prompt used to ask it not to count a footnote's parties again, and
it obeyed most of the time: Latvia published 141 seats of 100, Serbia 352 of
250. `separateDetail` in `src/extract/rows.ts` now does it from the markup, in
the three places an editor can nest a party:

| where the parties are | what is seated | what becomes of the rest |
| --- | --- | --- |
| an `{{efn}}` on the row (Latvia, Israel, Spain, Italy) | the row | `members` on that row |
| a `{{Collapsible list}}` titled by the row (Serbia) | the title | `members` on that row |
| deeper bullets that list at least half the row (Kenya, Ireland) | the deeper rows | the row's name, as their `alliance` |
| deeper bullets covering less than half (Kyrgyzstan) | the row | `members` on that row |

The half is not a reconciliation. It only separates a list of what a group is
made of from a remark about a corner of it: two of Eldik's seventeen belong to
another party, and seating the two in its place would lose fifteen people. It
cannot be "exactly equal", because group totals are kept by hand. Kenya's
alliances are given as 179 and 158 over parties that sum to 176 and 161, and it
is the parties that add up to the 337 in the header above them.

`members` is detail and never extra seats. It keeps one level; Italy's third
level, a party inside a component inside a group, is left out.

Nothing here looks at the size of the chamber, so nothing is dropped to fit it.

---

## `ideology_families` — comparable traditions, alongside the raw labels

Wikidata names **409 distinct ideologies** across 1,394 parties, and **222 of
them appear exactly once**. The top forty cover 70% of mentions; the rest is a
long tail of "Kemalism", "Basque nationalism", "Pancasila", "socialism with
Chinese characteristics".

That tail is the useful part — it is precisely what a reader cannot get
anywhere else — so it is **kept verbatim in `ideologies`**. A closed enum in its
place would delete 30% of what the sources say.

`ideology_families` sits alongside it, from a closed set of twelve, for the
questions the raw labels cannot answer: *which parliaments seat a green party*,
*how many governments are led by Christian democrats*. Comparison across
countries needs a closed vocabulary; describing one party needs the specific
label. Both ship.

**A family is broader than a left-right placement** — that is what `alignment`
is for. Nationalism spans both wings and gets its own family rather than being
forced onto a side. **A party commonly spans several** and all are reported;
collapsing to one would be a judgement the source does not support.

`internationalist` is separate from `nationalist` because folding the two made
the Liberal Democrats and the Green Party of England and Wales read as
nationalist parties on the strength of "pro-Europeanism" alone — a position most
of the European centre holds. A bloc stance is not a claim about who the nation
is.

**Classified by the model, keyed by Q-id.** The alternative was a hand-written
table of 409 identifiers, and the first attempt at exactly that was written from
memory and contained **44 Q-ids that do not exist** — a fabricated `Q1379xxx`
run among them. Every Q-id now comes from the data that was just built, so the
map cannot contain an identifier that does not occur, and the model only sorts
labels it is shown. Answers are cached per ideology, so a rebuild classifies
only what is new.

---

## `executive_power` — which office actually runs the government

The field to read when asking *who leads this country*. Protocol rank does not
settle it, and neither does `represents`.

| condition | value |
| --- | --- |
| prose names a directorial system, federal council or ruling council | `collective` |
| the head of state is vacant and there is a head of government (Haiti) | `head_of_government` |
| no separate head of government | `head_of_state` |
| prose names a parliamentary republic / system / democracy | `head_of_government` |
| `presidential_republic`, `one_party_state`, `dominant_party_state`, `theocracy`, `military_junta` | `head_of_state` |
| `absolute_monarchy` | `head_of_state` |
| `parliamentary_republic` | `head_of_government` |
| `constitutional_monarchy` | `head_of_government`, unless the prose still says "absolute monarchy" |
| `semi_presidential_republic` | prose decides; president by default |
| anything else | `head_of_state` |

Result: `head_of_state` 113, `head_of_government` 82, `collective` 1.

**Two simpler rules were tried first and both failed**, in opposite directions,
which is why this field exists rather than being derived at read time.

Keying on **`represents`** put Austria's Van der Bellen above Chancellor
Stocker, Poland's Nawrocki above Tusk and Pakistan's Zardari above Sharif — 13
wrong, because `represents` marks the head of state `political` for every
semi-presidential republic whether or not the presidency governs.

Keying on **"a head of government exists"** was worse: 39 wrong, including Li
Qiang above Xi Jinping, Mishustin above Putin and Lecornu above Macron. In
presidential and one-party systems the premier is a subordinate.

**The semi-presidential republics are the hard set** — 28 of them, and the
label covers France, where the president governs, and Austria, where the
chancellor does. The article's prose separates 20: Austria's reads "federal
parliamentary republic", Azerbaijan's and Belarus' read "presidential system".
The remaining eight say neither and genuinely split, so the president is the
default and the two exceptions are named: Portugal and São Tomé, both verified
against current reporting.

**Individually verified against sources, not inferred:**

- **Portugal** — the prime minister is chief executive; the president is a
  check on national security and foreign policy.
- **Cuba** — the 2019 constitution restored a premiership to run the Council of
  Ministers day to day. *"The president is the one who leads."*
- **UAE** — the president (ruler of Abu Dhabi) appoints the prime minister
  (ruler of Dubai), so the premiership divides authority between emirates
  rather than transferring it. Its own article calls the state an absolute
  monarchy, which is what the `constitutional_monarchy` branch tests for.
- **Switzerland** — the Federal Council's seven members share the executive and
  the presidency rotates yearly. Checked BEFORE the single-officeholder
  shortcut, since Switzerland records no separate head of government.
- **Pakistan** — `form` keyword-matches "Islamic" to `theocracy`, which would
  hand the country to President Zardari. The prose says "Federal parliamentary
  Islamic republic" and Shehbaz Sharif governs; prose outranks `form` here.

---

## `confidence` — how far to trust a chamber

| Value | When |
| --- | --- |
| `flagged` | no composition at all, or the seats do not sum, or the mandate has expired, or no party was named, or a newer election exists |
| `partial` | some rows unresolved, or the source was imprecise, or no election date, or mostly residual rows |
| `high` | none of the above |

Result: `high` 154, `partial` 39, `flagged` 83.

`flagged` is not a hidden record — it ships, with the reason. Errors are
published rather than fixed silently, because a consumer that knows a chamber
is doubtful can route around it, and one handed a confident wrong answer cannot.

**Being flagged used to silence the validator** *(fixed December 2026)*. The
seat check skipped flagged chambers, on the reasoning that the consumer had
already been told. Whoever maintains the data had not: 24 overfull chambers
shipped beside an empty `issues.json` and commits reading "0 errors". Overfull
chambers, empty compositions, superseded leaders, omitted countries and leaders
whose own description closes their term are now warnings. The same dataset
reports 71 of them and still no errors. Errors block a rebuild; warnings are
counted in its commit message and do not.

---

## What a full audit finds

Every country was checked against six rules: `executive_power` must name
somebody, no leader may be a placeholder or a governor general or carry markup,
the same person must not fill both offices, a chamber must not seat more members
than it has, and a government block must not be empty where a chamber is seated.

*This audit is from August 2026. It is kept for its reasoning, and what it
missed is listed under "What the December 2026 review found".*

**Zero high-severity findings, by those rules.** No placeholder names, no representatives in a
head-of-state slot, no markup in a name, no country whose `executive_power`
resolves to nobody, no country with one person silently filling both offices,
and no high-confidence chamber seating more members than it holds.

A sixth check — "both offices marked `political`" — was written and then
withdrawn as a bad rule rather than a finding. It flags ten countries, all
semi-presidential republics (Austria, Portugal, Poland, Lithuania, Mongolia,
Pakistan, Palestine, Cape Verde, Somalia, São Tomé), and in a semi-presidential
republic both offices genuinely do hold political power. That is what the form
means. `represents` says who wields power; `executive_power` says who leads.

**Leaders were web-verified against live sources for 80+ countries**, chosen for
recency and surprise rather than convenience. Every post-cutoff change checked
was correct, including ones from the weeks before the audit: Colombia's de la
Espriella (7 Aug 2026), Moldova's Tofan (22 Jul), Lithuania's Sinkevičius (14
Jul), Peru's Fujimori (28 Jul), Iraq's al-Zaidi (14 May), Iran's Mojtaba
Khamenei (8 Mar), Nepal's Balen Shah (27 Mar), and the two post-coup
transitional administrations in Madagascar and Guinea-Bissau.

**21 chambers seated more members than they hold**, and every one of them was
already `flagged` or `partial`. By 21 December it was 24, all flagged, and they
turned out not to have one cause. Twelve were nesting, and are separated by rule
now (see `standing`). The other twelve are listed under "Known open defects".

A greedy fix — keep the largest rows that sum to the declared size — reconciles
all of them exactly, and is wrong: it deletes real parties to make arithmetic
work. The nested rows were separable all along, from the markup. That is the same error as the alliance-header rule that once removed the
CDU from the Bundestag. The rows stay, the chamber stays flagged, and the
consumer is told rather than misled.

**29 countries had an empty government block** (43 by 21 December), and most
legitimately:

| why | count |
| --- | --- |
| the chamber is `appointed` (Gulf monarchies, Eswatini) | 5 |
| the chamber is `suspended` (Libya, Myanmar, Syria, Sudan…) | 6 |
| `contestation: unknown` — the source lists parties but never marks sides | 10 |
| genuinely non-partisan or collective (Switzerland, Micronesia, Nauru…) | 6 |
| `uncontested` one-party states | 2 |

The `unknown` group is the honest one: Senegal's article is a flat list of
parties and seats with no government or opposition heading anywhere in it, so
every row reads `non_attached` and no government can be derived. Inventing one
would assert something the source does not say.

---

## What the second audit pass found

The first pass checked leaders. The second checked everything else — seat
arithmetic, the government block, party records, provenance and licensing — and
re-checked leaders against *dates* rather than only against names. Four defects,
each invisible to the first pass:

**A term is current only if it has BEGUN and not yet ENDED.** `resolveStatement`
knew neither. Hungary showed both halves in one office: Sulyok to 19 July 2026,
Ágnes Forsthoffer interim to 18 August, András Baka from the 19th. "Latest start
wins" actively prefers Baka, so a president-elect was published as sitting four
days early; and a bare "has an end qualifier" test writes off Forsthoffer, the
one person actually holding the office today. Both halves now compare dates
against today rather than testing for a qualifier's presence.

**An empty `seats` field is absent, not a match.** Egypt's Senate reads
`| seats = | structure1 = File:Egypt Senate 2026.svg`, and the capture running
to the end of the line made the first integer a YEAR in a filename: a 300-seat
chamber published as 2026. Wikidata had 300 correct all along. Exactly the shape
of the `voting_system` bug that made Oman's blank field match on the word
"voting" in the field name after it.

**A collective executive has no single head of government.** Switzerland's
`executive_power` is `collective`, and P1313 pointed at the Federal Chancellor —
a civil servant running the Chancellery, not a premier.

**Provenance now names the source it actually read.** `kind: 'wikipedia'` was
hardcoded, so 15 records with no article — Jamaica's two houses, Palau's,
Rwanda's Senate, every one with zero composition rows — claimed a Wikipedia
provenance with no article to check them against.

### The prompt fix that had to be stated twice

The 13 leaders extracted by the model from article prose never reach
`resolveStatement`, so the incumbency fix could not touch them. Adding "a
president-elect is not the officeholder" fixed Hungary and **regressed
Venezuela**: Delcy Rodríguez, acting president since Maduro's capture, was
rejected as not-a-real-holder in favour of Maduro himself, pulled from a
footnote.

The two cases are opposites and are now written as such. A president-ELECT does
not hold the office yet. An ACTING or INTERIM holder holds it TODAY. The
distinguishing test was already in the older "personal representative" rule —
*while that other person still holds the office* — and is now spelled out.

### What was checked and found clean

- **1,403 parties** — one long name, which is genuinely that long.
- **The government block** — one finding, Brunei, where an absolute monarchy's
  ex-officio bloc has no party because parties do not function there.
- **Portraits** — every one carries a licence; none is non-free.
- **283 future-dated fields** — all `next_election` and `expected_end`, future
  by definition. One real violation, Hungary, now fixed.

Nine chambers are one seat short of their declared size at `high` confidence — vacancies and speakers' seats, which is ordinary parliamentary life
rather than a reading error.

---

## What the December 2026 review found

Four months of rebuilds had accumulated errors that every check above passed.
Most came from a rule that could correct a value and had no way to say it was
missing.

**The published copy had stopped.** Rebuilds push with the default
`GITHUB_TOKEN`, and GitHub does not start `on: push` workflows for those. Twelve
weekly rebuilds succeeded while the site stayed at 15 August. The rebuild now
starts the deploy itself, and both workflows fail if the live `generated_at` is
behind `main`.

**Two people were one person if any two words nearly matched.** Every pair of
words was compared and two edits were always allowed, so "tok" matched "pak",
"de" matched "té", and a departed leader was kept over the one the article
named: Kim Tok-hun over Pak Thae-song, Rui Duarte de Barros over Ilídio Vieira
Té, Fiamē Naomi Mataʻafa over Laʻauli Leuatea Schmidt.

`sameHuman` now needs every word of the shorter name to find a partner in the
longer, with an edit budget that grows with word length and is zero below five
letters. Particles and titles are ignored, one short word never decides, and
regnal numbers must agree. Old and new were run over all 332 current offices: 15
answers changed, all from a wrong match to a right one. Comparing every leader
with every other, and not only within an office, then caught two the first pass
got wrong: Frederik X and Mette Frederiksen, Ibrahim Iskandar and Anwar Ibrahim.

**Long citations deleted officeholders.** Lines over 260 characters are refused,
as paragraphs, and the length included the footnotes. Seventeen countries lost at
least one line. Footnotes come off first now, and comments before those: Congo's
prime minister follows a `-->` on the same line and was not seen as a field.

**A name can live in a shared template.** San Marino writes `{{current
leader|San Marino|Captains Regent}}`, so its article never changes and the April
2025 regents stayed. These are expanded, and cached for a day instead of a month
because the answer changes while the article does not.

**Joint offices** list equals on one line: San Marino's captains regent,
Andorra's co-princes, Bosnia's presidency, Nicaragua's co-presidents. The first
listed fills `head_of_state` and the others go in its `co_holders`. An array
would have been truer and would have changed the type of a field every consumer
reads, for four countries.

**`/v1/` keeps its promise.** A vacant head of state, a leader with no Q-id and a
country with no chamber are all things v1 said could not happen, so they are in
`/v2/`. In v1 such a country goes in `omissions` with the reason. The
alternatives were a null that breaks a consumer's code, or Haiti's dissolved
council published as its head of state.

**An office can be filled and emptied, not only corrected.** A prime minister
only the article named was dropped (Uzbekistan, Chad), and one it called vacant
was kept (Haiti, whose transitional council was dissolved on 7 February). An
office created from the article carries a name, an `extracted` provenance and a
Q-id only where the article links an item for a human. It has no dates or
portrait, because the article gave none. A vacancy is listed in
`vacant_offices`, and needs the word: a title with nothing beside it is a gap in
the article and keeps the structured holder.

A replaced leader used to keep the predecessor's Q-id and description, which had
Fiji's president reading "6th President of Fiji (2021-2024)". The record is now
built new instead of being edited, so nothing can be left behind.

**The first real rebuild found what the tests had not.** All of the above had
only been run with a rule-based reader in place of the model. With the model:

- **Saudi Arabia's crown prince got the king's Q-id.** Its infobox links the king
  as "Salman", which matched the end of "Mohammed bin Salman". A name after
  "bin" or "ibn" is a parent's. The validator refused the whole build over it.
- **Four premierships were invented:** a chief of cabinet in Argentina, a chief
  minister in Sierra Leone, a deputy chairman in Turkmenistan and a foreign
  secretary in San Marino. Correcting an office needs a name; creating one also
  needs a title that names the office.
- **The alliance-header rule deleted parties again.** It dropped any row that
  another row named as its alliance, and two small parties sit in the bloc of
  Mauritania's El Insaf, so 110 of 176 seats went. A header now also has to
  repeat its members' seats, within a tenth. Where they disagree the row stays:
  an overcount is reported and a missing party is not. A chamber well short of
  its size is a warning now as well.
- **A heading is not an alliance.** DR Congo lists 29 parties under "Parties with
  <10 seats each". Those are seated, and the heading is not.
- **Sides were invented where the source states none.** Asked for a standing,
  the model gives one. Serbia's two rival lists were both "government", which
  also made its election read `uncontested`, and Spain's government of 147 came
  from memory a month after an election. A bloc now has a side only if a line
  that is not a row states one, and "Others" is not the opposition. One-party
  and dominant-party states keep their ruling party. Spain, Serbia and others
  therefore have no government block until their articles mark one.
- **A cached answer belongs to the text the model read.** It was keyed on the raw
  field, so changing how rows are separated changed nothing.

**A country survives its legislature.** Burkina Faso was omitted because its one
P194 statement closed with the January 2022 coup. The last legislature to close
now stands for what the country had, as it already did for Mali and Niger, and
`legislature` says it is suspended, since when, and what replaced it. An
election held after the dissolution outranks it: Myanmar's houses are marked
dissolved in 2021 and list members elected in December 2025. Where the source
names no legislature at all the country is published with no chambers and
`state: unresolved`, which is a statement about the source.

---

## Known open defects


Stated plainly rather than left for a consumer to discover:

- **Kazakhstan** — the 2026 constitution abolished both chambers on 1 July 2026
  and replaced them with a unicameral 145-seat Kurultai, first elected on **23
  August 2026**. The 21 December build still records one 50-seat "Senate" with
  no composition.

  When this was written in August, the article `Kurultai (Kazakhstan)` stated
  145 seats, and the Wikidata item **Q138020507** ("Kurultai of Kazakhstan")
  carries P1342 = 145 and is classed as a legislature. The single missing link
  is Kazakhstan's own P194, which still points only at Q2995409, the old
  Parliament with the Senate and Mäjilis as its parts. One upstream statement
  fixes this; nothing here can, and nothing should be invented in the meantime.

- **The Gulf constitutional monarchies** — **Bahrain and Qatar fixed; Kuwait
  outstanding.** All three read `executive_power: head_of_government` while the
  emir appoints the prime minister, approves the cabinet and ratifies
  legislation.

  A V-Dem cut was tested and rejected: it sorts these three correctly (0.139,
  0.138, 0.034) and then takes Cambodia (0.183), Morocco (0.259) and Jordan
  (0.282) with them — all genuinely premier-led — while Thailand (0.424) sits
  below Malaysia (0.504). No threshold separates the set.

  The sources' own words do. Bahrain's article reads "Unitary constitutional
  monarchy **under an authoritarian government**" and Qatar's "Unitary
  **authoritarian** semi-constitutional monarchy", so `executivePowerOf` now
  reads `authoritarian` exactly as it already read `absolute monarchy` for the
  UAE. The word is rare enough to be a signal rather than a mood: of 37
  constitutional monarchies only these two and the UAE carry it, and Britain,
  Sweden, Japan, Spain, Malaysia, Morocco, Jordan and Thailand are untouched.

  **Kuwait keeps the wrong value**, because its article carries no such marker —
  a plain "Unitary constitutional monarchy", cited to Article 4 of the
  constitution. That description is out of date: in May 2024 the emir dissolved
  the National Assembly and suspended constitutional articles, consolidating
  legislative and executive power for up to four years. The `Politics of Kuwait`
  article has no `government_type` field to read instead. Left wrong and visible
  rather than special-cased by ISO code.

- ~~**Tuvalu** — `head_of_government` reads "Ben Do".~~ **Fixed**, along with a
  second case nobody had spotted. Q5441662's LABEL was vandalised while
  everything else on the item stayed right — its enwiki sitelink points at
  "Feleti Teo" and its own description still reads "Prime Minister of Tuvalu
  since 2024". A label is one edit away from anything; a sitelink is the title
  of a real page, so replacing it means moving an article.

  `personName` prefers the article title where the label shares NO word with
  it. Measured across all 319 leaders: 57 differ, and almost all are spelling —
  Lukashenka/Lukashenko, Poudel/Paudel, a dropped accent, an added "Pope" — which
  keep the label. Exactly four are wholly disjoint, and the sitelink is better on
  every one: Tuvalu's "Ben Do", Eswatini's "Edeupa Yerimin" (a second live
  vandalism, for Russell Dlamini), and the Kazakh and Nigerien transliterations
  where the article title is the more standard spelling.

  **That was not enough.** "Mojtaba Khamenei is dead" shares two words with the
  title and was published. *(December 2026)* A label that adds ordinary words to
  the title is refused too: verbs, articles and years, anything a sentence has
  and a name does not. Longer names, regnal styles and ordinals ("8th Lord
  Fakafānua") are kept. Over all 332 current leaders only Khamenei's changes.

  A repaired label can still take up to 30 days to arrive, because entities are
  cached that long. That is a trade against request volume and has not been
  changed.

- **Pakistan** — `form: theocracy`, described above.
- ~~**`represents`** — all three absolute monarchies read `ceremonial`.~~
  **Fixed.** A crowned head of state was called ceremonial on the title alone
  wherever a prime minister existed, which is right for Britain and Sweden and
  the exact inverse for Brunei, Oman, Saudi Arabia and Eswatini, where the crown
  IS the executive and the premier serves at its pleasure. `form` separates
  them, and is stated outright on all four.
- ~~**`as_of` fallback** — presents a data gap as a fresh observation.~~
  **Disclosed.** The fallback remains (there is no date to report), but it is no
  longer silent: `as_of_is_fallback: true` marks all 46 affected chambers, so a
  gap wearing today's date is now distinguishable from an observation made
  today. It was previously inferable only by comparing `as_of` to
  `retrieved_at` and knowing the rule.
- ~~**Bolivia's Senate** — composition sums to 52 in a 36-seat chamber, with no
  alliance nesting to explain it.~~ **Fixed, and the diagnosis was wrong.** There
  was nesting: three of its rows list their parties in footnotes. The top-level
  rows sum to exactly 36.
- **Chambers whose SOURCE does not add up.** These stay overfull and flagged,
  with a warning. In each, the article's own top-level rows sum to the number
  shown, so there is nothing nested to separate:

  | chamber | rows / size | what the article does |
  | --- | --- | --- |
  | Romania, Deputies | 347 / 330 | the opposition header says 127 and its rows sum to 145; "United for Romania (17)" looks listed on top of the rows it came from |
  | Burundi, Assembly | 111 / 100 | 100 are elected and more are co-opted; `seats` states only the 100 |
  | Ukraine, Rada | 453 / 450 | the headers sum to 452, and the opposition's 69 heads rows summing to 70 |
  | Myanmar, Amyotha | 227 / 224 | rows against the stated size |
  | São Tomé, Assembly | 57 / 55 | the same |
  | Zimbabwe, both houses | 281 / 280, 91 / 90 | the presiding officer is a row and not in the size |
  | Argentina, Senate | 73 / 72 | rows against the stated size |
  | Lebanon | 129 / 128 | the supporting rows sum to 47 under a header of 46 |
  | Papua New Guinea | 119 / 118 | rows against the stated size |
  | Rwanda, Deputies | 81 / 80 | the same |
  | South Africa, NCOP | 91 / 90 | each row is a "24 + 19" split, and they sum to 91 |

  Japan's lower house joins them once re-read: its article now gives 17
  independents under a header of 6. The remedy is an edit to the article. The
  rule that drops rows until the sum fits is refused above.
- **`superseded` can mean the opposite of what it says.** With `derivation:
  'derived'` it means the person's own record has no office still open. That is
  how a departed leader looks, and also one who has just arrived and whose item
  has not caught up. The five in the December build are the second kind: their
  countries' articles still name them, and Paraguay's Pedro Alliana had a closed
  vice presidency and no presidency yet. They are warnings now. The rule has not
  been changed.

---

## Trusting an office item

Two Wikidata items can name a country's leader, and neither is reliable alone.
The country item (P35/P6) is often years behind, because the statement is written
when a leader arrives and rarely closed when they leave. The office item (P1308)
is maintained where the country is not — so the office is tried first, and the
country is the fallback.

Where they disagree, the tiebreak is the start date: the later one wins, because
a claim nobody dated is a claim nobody has revisited. That is right in seventeen
measured cases and wrong in one.

**Nepal** is the exception, and it is the reason for the rule below. Its
presidency office lists four holders: the three genuine presidents, every one of
them marked `deprecated` *and* closed, and the vice president, open and starting
2025-09-09. On dates alone the vice president wins, so we published him as head
of state — with his own vice-presidential portrait attached.

The fix is not to trust rank across sources. Preferring the country item wherever
it carries a preferred-rank claim was tested and **breaks all seventeen** of the
legitimate cases, because the country's preferred claim is usually the stale one.

The signal is `deprecated` itself. It means *"this statement is false"*, which is
not what happens when a term ends — that is an end date. A president who served
and left is closed, never deprecated. So an office whose past holders are
deprecated has been edited by someone who misread the rank, and nothing it leaves
open is evidence. Measured across every disagreement: all seventeen legitimate
office-wins carry **zero** deprecated holders; Nepal's presidency carries three
of four.

`trustedHolder` refuses such an office outright and lets the country item answer.
