import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { QuietArt } from '@/components/pwa/quiet-art'
import { Art } from '@/components/ui/art'

// Without a connection a sheet or a step opens with a picture that cannot be loaded any more (docs/02 §5.1.2).
it('the place of a decorative picture stays empty when it does not load', () => {
  const { container } = render(
    <>
      <QuietArt />
      <Art name="trash" size={124} />
      {/* eslint-disable-next-line @next/next/no-img-element -- a photo of somebody: it has a stand-in of its own */}
      <img src="/storage/photo.jpg" alt="Фото" />
    </>,
  )
  const art = container.querySelector<HTMLElement>('img[src*="/art/"]')!
  const photo = screen.getByRole('img', { name: 'Фото' })
  fireEvent.error(art)
  fireEvent.error(photo)
  expect([art.style.visibility, photo.style.visibility]).toEqual(['hidden', ''])
  fireEvent.load(art) // another picture in the same place
  expect(art.style.visibility).toBe('')
})
