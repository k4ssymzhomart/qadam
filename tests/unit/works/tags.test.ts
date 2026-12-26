import { describe, expect, it } from 'vitest'
import { addWorkTags } from '@/features/works/tags'

const five = ['вода', 'есиль', 'химия', 'пробы', 'астана']

describe('addWorkTags', () => {
  it.each([
    ['вода', ['вода']],
    ['  #Вода ', ['вода']],
    ['умный город', ['умный город']],
    ['вода, Есиль;химия', ['вода', 'есиль', 'химия']],
    ['#вода #есиль', ['вода', 'есиль']],
    ['C++, C#', ['c++', 'c']],
  ])('%s', (typed, tags) => {
    expect(addWorkTags([], typed)).toEqual({ ok: true, tags })
  })

  it('keeps the tags that are there, and adds only what is new', () => {
    expect(addWorkTags(['вода'], 'Вода, есиль')).toEqual({ ok: true, tags: ['вода', 'есиль'] })
    expect(addWorkTags(['вода'], ' , ')).toEqual({ ok: true, tags: ['вода'] })
  })

  it('says what is wrong', () => {
    expect(addWorkTags(['вода'], '#ВОДА')).toEqual({ ok: false, key: 'projects.builder.tagDuplicate' })
    expect(addWorkTags(five, 'лёд')).toEqual({ ok: false, key: 'projects.builder.errTags' })
    expect(addWorkTags([], 'я'.repeat(31))).toEqual({ ok: false, key: 'projects.builder.errTags' })
    expect(addWorkTags([], 'я'.repeat(30))).toMatchObject({ ok: true })
    expect(addWorkTags([], five.join(','))).toEqual({ ok: true, tags: five })
  })
})
