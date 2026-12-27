import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearOfflineCaches } from '@/components/pwa/offline-storage'
import { clearRecent, readRecent, rememberSearch } from '@/features/search/recent'

const KEY = 'qadam:search:recent'
beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('the recent searches', () => {
  it('are none at first', () => {
    expect(readRecent()).toEqual([])
  })

  it('come back the newest first', () => {
    rememberSearch('Есиль')
    expect(rememberSearch('вода')).toEqual(['вода', 'Есиль'])
    expect(readRecent()).toEqual(['вода', 'Есиль'])
  })

  it('hold a search once, as it was typed last', () => {
    for (const q of ['есиль', 'вода', ' ЕСИЛЬ ']) rememberSearch(q)
    expect(readRecent()).toEqual(['ЕСИЛЬ', 'вода'])
  })

  it('take a longer word instead of its beginning, and leave the same letters of an earlier search', () => {
    for (const q of ['вода', 'ес']) rememberSearch(q)
    expect(rememberSearch('есиль', 'ес')).toEqual(['есиль', 'вода'])
    expect(rememberSearch('во', undefined)).toEqual(['во', 'есиль', 'вода'])
    expect(rememberSearch('я', 'есиль')).toEqual(['во', 'есиль', 'вода']) // nothing to search for takes nothing away
  })

  it('are eight at most', () => {
    for (let i = 1; i <= 10; i++) rememberSearch(`запрос ${i}`)
    expect(readRecent()).toHaveLength(8)
    expect(readRecent()[0]).toBe('запрос 10')
    expect(readRecent()[7]).toBe('запрос 3')
  })

  it('hold only what was searched for: not one letter, not a blank', () => {
    for (const q of ['', ' ', 'я', '\u200B\u200B']) expect(rememberSearch(q)).toEqual([])
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('go with their own button and with the sign-out', () => {
    rememberSearch('вода')
    clearRecent()
    expect(readRecent()).toEqual([])
    rememberSearch('вода')
    clearOfflineCaches()
    expect(readRecent()).toEqual([])
  })

  it.each(['{', 'null', '"вода"', '{"0":"вода"}', '5'])('survive a broken note on the device: %s', (stored) => {
    localStorage.setItem(KEY, stored)
    expect(readRecent()).toEqual([])
    expect(rememberSearch('вода')).toEqual(['вода'])
  })

  it('leave out what is no search, wherever it came from', () => {
    localStorage.setItem(KEY, JSON.stringify([5, null, 'вода', { q: 'x' }, 'ВОДА', ' ', 'x'.repeat(500), 'Есиль']))
    expect(readRecent()).toEqual(['вода', 'x'.repeat(100), 'Есиль'])
  })

  it('do without a device that keeps nothing', () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked)
    expect(readRecent()).toEqual([])
    expect(rememberSearch('вода')).toEqual(['вода'])
    expect(clearRecent).not.toThrow()
  })
})
