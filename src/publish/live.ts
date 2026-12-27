/**
 * Whether the published copy is older than the committed one.
 *
 * The site froze on 15 August while `main` was rebuilt every week to December,
 * and nothing failed: the rebuild was green, the last deploy was green, and no
 * job ever compared the two. This is that comparison.
 */
export const lagsBehind = (live: string | undefined, committed: string): boolean => {
  const wanted = Date.parse(committed)
  if (Number.isNaN(wanted)) throw new Error(`committed generated_at "${committed}" is not a date`)
  const have = Date.parse(live ?? '')
  // Unreadable counts as behind: an error page must fail the check.
  return Number.isNaN(have) || have < wanted
}
