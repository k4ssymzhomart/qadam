import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MasterDetail } from '@/components/shell/master-detail'

// docs/02 §6.8. jsdom has no layout: the widths themselves are checked in a browser.
const asides = (container: HTMLElement) => [...container.querySelectorAll('aside')]

describe('MasterDetail', () => {
  it('gives the place of the filters to the details below 1440 px, and only while there are details', () => {
    const { container, rerender } = render(<MasterDetail filters="filters">list</MasterDetail>)
    expect(asides(container).map((one) => one.textContent)).toEqual(['filters'])
    expect(asides(container)[0]!.className).not.toContain('max-xl:hidden')
    rerender(
      <MasterDetail filters="filters" preview="details">
        list
      </MasterDetail>,
    )
    const [filters, details] = asides(container)
    expect(filters!.className).toContain('lg:max-xl:hidden')
    expect([details!.textContent, details!.className.includes('lg:block')]).toEqual(['details', true])
  })

  it('has no empty column for what is not there', () => {
    const { container } = render(<MasterDetail>list</MasterDetail>)
    expect(asides(container)).toEqual([])
    expect(container.textContent).toBe('list')
  })
})
