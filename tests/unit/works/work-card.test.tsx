import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { WorkCard } from '@/components/works/work-card'
import type { WorkCardItem, WorkStatus } from '@/features/works/types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { inIntl, renderWithIntl } from '../render'

const work = (over: Partial<WorkCardItem> = {}): WorkCardItem => ({
  id: 'w-1',
  href: '/projects/w-1',
  type: 'research',
  title: 'Качество воды в реке Есиль',
  subject: 'Химия',
  coverUrl: null,
  author: 'Аружан С.',
  status: null,
  meta: '3 файла · 12 дек.',
  wanted: null,
  ...over,
})
type Extra = Omit<Parameters<typeof WorkCard>[0], 'work' | 'context'>
const show = (context: 'mine' | 'school' | 'public', over: Partial<WorkCardItem> = {}, extra: Extra = {}) => {
  renderWithIntl(<WorkCard work={work(over)} context={context} {...extra} />)
  return screen.getByTestId('work-card')
}

describe('WorkCard (docs/02 §5.7.2)', () => {
  it('is an article whose only link is the title', () => {
    const card = show('school')
    expect([card.tagName, card.dataset.id]).toEqual(['ARTICLE', 'w-1'])
    const links = within(card).getAllByRole('link')
    expect(links.map((link) => [textOf(link), link.getAttribute('href')])).toEqual([
      ['Качество воды в реке Есиль', '/projects/w-1'],
    ])
    expect(within(card).getByRole('heading', { level: 3 }).contains(links[0]!)).toBe(true)
    expect(within(card).queryByRole('button')).toBeNull()
  })

  it('names the kind and the subject', () => {
    expect(textOf(show('school'))).toMatch(/^РесерчХимия/)
  })

  it('has the heading level of its page and can be an item of a list', () => {
    renderWithIntl(
      <ul>
        <WorkCard as="li" titleAs="h2" work={work()} context="public" />
      </ul>,
    )
    expect(within(screen.getByRole('listitem')).getByRole('heading', { level: 2 })).not.toBeNull()
  })
})

describe('the picture', () => {
  it('is the cover: decorative, loaded late, with a room of its own before it is there', () => {
    const [cover, ...others] = [
      ...show('school', { coverUrl: 'https://db.test/c.jpg?token=1' }).querySelectorAll('img'),
    ]
    expect(others).toEqual([])
    expect(cover!.getAttribute('src')).toBe('https://db.test/c.jpg?token=1')
    expect([cover!.alt, cover!.getAttribute('loading')]).toEqual(['', 'lazy'])
    expect(cover!.className).toContain('aspect-video')
  })

  it('leaves a lilac tile when the link is dead, and tries a new link again', () => {
    const { container, rerender } = renderWithIntl(<WorkCard work={work({ coverUrl: '/old.jpg' })} context="school" />)
    fireEvent.error(container.querySelector('img')!)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('.aspect-video.bg-lilac')).not.toBeNull()
    rerender(inIntl(<WorkCard work={work({ coverUrl: '/new.jpg' })} context="school" />))
    expect(container.querySelector('img')!.getAttribute('src')).toBe('/new.jpg')
  })

  it.each([
    ['project', 'rocket'],
    ['research', 'search-speech'],
  ] as const)('of a %s without a cover is the art «%s»', (type, art) => {
    const image = show('school', { type }).querySelector('img')!
    expect(image.getAttribute('src')).toContain(art)
    expect(image.alt).toBe('')
  })
})

describe('the author [N5]', () => {
  it.each(['school', 'public'] as const)('in %s is the resolved label as text', (context) => {
    const line = within(show(context, { author: 'Star-9' })).getByTestId('work-card-author')
    expect(line.lastElementChild!.textContent).toBe('Star-9')
    expect(within(line).queryByRole('link')).toBeNull()
  })

  it('without a label reads «Автор скрыт» beside a disc without letters', () => {
    const line = within(show('public', { author: null })).getByTestId('work-card-author')
    expect(textOf(line)).toBe('Автор скрыт')
    expect(line.querySelector('[aria-hidden]')!.textContent).toBe('')
  })
})

describe('the last row', () => {
  it.each(['school', 'public'] as const)('in %s says that a teacher has checked it', (context) => {
    const card = show(context)
    expect(textOf(card)).toContain('Проверено школой')
    expect(textOf(card)).toContain('3 файла · 12 дек.')
    expect(within(card).queryByTestId('work-card-status')).toBeNull()
  })

  it.each(Object.keys(ru.projects.status) as WorkStatus[])('in my own list has the status %s instead', (status) => {
    const card = show('mine', { status, author: null })
    expect(textOf(within(card).getByTestId('work-card-status'))).toBe(ru.projects.status[status])
    expect(within(card).queryByTestId('work-card-author')).toBeNull()
    expect(textOf(card)).not.toContain('Проверено школой')
  })

  it('says whom the team looks for: our roles as a word of the sentence, own ones as they were typed', () => {
    const wanted = (title: string) => {
      const { container, unmount } = renderWithIntl(<WorkCard work={work({ wanted: title })} context="school" />)
      const text = textOf(container).match(/Ищут: .*/)?.[0]
      unmount()
      return text
    }
    expect([wanted('analyst'), wanted('Дизайнер'), wanted('Инженер 3D')]).toEqual([
      'Ищут: аналитик',
      'Ищут: дизайнер',
      'Ищут: Инженер 3D',
    ])
    expect(textOf(show('school'))).not.toContain('Ищут')
  })
})
