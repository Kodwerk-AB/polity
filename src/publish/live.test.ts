import { describe, expect, it } from 'vitest'
import { lagsBehind } from './live'

describe('lagsBehind', () => {
  it('catches the freeze that prompted it', () => {
    // The published copy sat at 15 August while main was rebuilt weekly to
    // 21 December, because the rebuild's own push never started a deploy.
    expect(lagsBehind('2026-08-15T13:39:32.878Z', '2026-12-21T06:39:20.174Z')).toBe(true)
  })

  it('accepts a live copy that matches, or is newer than, the one compared', () => {
    const at = '2026-12-21T06:39:20.174Z'
    expect(lagsBehind(at, at)).toBe(false)
    // Main moved on and a later deploy already landed: not a lag.
    expect(lagsBehind('2026-12-28T06:39:20.174Z', at)).toBe(false)
  })

  it('treats a missing or unreadable live date as a lag', () => {
    // A 404 page or a truncated file must fail the check, not pass it.
    expect(lagsBehind(undefined, '2026-12-21T06:39:20.174Z')).toBe(true)
    expect(lagsBehind('not a date', '2026-12-21T06:39:20.174Z')).toBe(true)
  })

  it('refuses to compare against a committed date it cannot read', () => {
    expect(() => lagsBehind('2026-12-21T06:39:20.174Z', 'nonsense')).toThrow()
  })
})
