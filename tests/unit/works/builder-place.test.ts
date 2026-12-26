import { describe, expect, it } from 'vitest'
import { BUILDER_STEPS, nextStep, openPlace, placeHash, readPlace, stepBefore } from '@/features/works/builder-place'
import type { DraftValues } from '@/features/works/draft-copy'

const id = '8d5f0b0e-3f0a-4a4e-9a51-6d3c6f1f2b10'
const values = (type: DraftValues['type']) => ({ type }) as DraftValues

describe('the address of the builder', () => {
  it('stays bare until the second step, and names the draft as soon as there is one', () => {
    expect(placeHash({ step: 'type', from: null }, null)).toBe('')
    expect(placeHash({ step: 'text', from: null }, null)).toBe('#step=text')
    expect(placeHash({ step: 'type', from: null }, id)).toBe(`#draft=${id}&step=type`)
  })

  it('is read as it was written, with the way back to the summary', () => {
    for (const step of BUILDER_STEPS)
      for (const from of [null, 'check'] as const)
        expect(readPlace(placeHash({ step, from }, id))).toEqual({ draft: id, step, from })
  })

  it('takes a step nobody knows for the first one', () => {
    expect(readPlace('')).toEqual({ draft: null, step: 'type', from: null })
    expect(readPlace('#main')).toEqual({ draft: null, step: 'type', from: null })
    expect(readPlace('#step=toString&from=x')).toEqual({ draft: null, step: 'type', from: null })
  })
})

describe('which step is open', () => {
  it('is any of them once there is a draft', () => {
    const place = { step: 'check', from: null } as const
    expect(openPlace(place, { id, values: values('project') })).toEqual(place)
  })

  it('is one of the first two before, and the second one only with a type', () => {
    const place = { step: 'files', from: 'check' } as const
    expect(openPlace(place, { id: null, values: values('project') })).toEqual({ step: 'text', from: null })
    expect(openPlace(place, { id: null, values: values(null) })).toEqual({ step: 'type', from: null })
    expect(openPlace({ step: 'type', from: null }, { id: null, values: values('project') }).step).toBe('type')
  })
})

describe('the next step and the one before', () => {
  it('goes through all seven', () => {
    const forward = BUILDER_STEPS.map((step) => nextStep({ step, from: null }))
    expect(forward).toEqual([...BUILDER_STEPS.slice(1), null])
    const backward = BUILDER_STEPS.map((step) => stepBefore({ step, from: null }))
    expect(backward).toEqual([null, ...BUILDER_STEPS.slice(0, -1)])
  })

  it('leads back to the summary when «Изменить» has led here', () => {
    expect(nextStep({ step: 'type', from: 'check' })).toBe('check')
    expect(stepBefore({ step: 'privacy', from: 'check' })).toBe('check')
  })
})
