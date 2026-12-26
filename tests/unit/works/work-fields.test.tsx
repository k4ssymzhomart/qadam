import { act, fireEvent, screen } from '@testing-library/react'
import { createRef, useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SaveLine } from '@/features/works/components/save-line'
import {
  PrivacyFields,
  SubjectFields,
  TextFields,
  TypeField,
  type SubjectFieldsHandle,
} from '@/features/works/components/work-fields'
import { WorkSummary } from '@/features/works/components/work-summary'
import { WorkTeamFields, type TeamDraft } from '@/features/works/components/work-team-fields'
import type { DraftValues } from '@/features/works/draft-copy'
import type { Asked } from '@/features/works/draft-merge'
import type { DraftState } from '@/features/works/draft-saver'
import type { FieldErrors } from '@/features/works/field-errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'
import { draftWork, LONG, TEACHER } from './work-form'

// The questions about a work, as the builder and the editor ask them (P4-S1, P4-S3, P4-S4, P4-S9).
const t = ru.projects
const b = t.builder
const { values, signature, reviewers } = draftWork()
const by = <E extends HTMLElement = HTMLInputElement>(id: string) => screen.getByTestId<E>(id)
const maybe = (id: string) => screen.queryByTestId(id)
const type = (id: string, value: string) => fireEvent.change(by(id), { target: { value } })
const errorOf = (element: Element) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => textOf(document.getElementById(id)))
    .join(' ')

const onChange = vi.fn<(changed: Partial<DraftValues>) => void>()
/** The page keeps what is answered */
let now: DraftValues
type Fields = { values: DraftValues; onChange: (changed: Partial<DraftValues>) => void; errors: object }
const show = (ui: (fields: Fields) => React.ReactElement, start: Partial<DraftValues> = {}, errors = {}) => {
  function Page() {
    const [state, setState] = useState<DraftValues>({ ...values, ...start })
    now = state
    return ui({
      values: state,
      errors,
      onChange: (changed) => {
        onChange(changed)
        setState((before) => ({ ...before, ...changed }))
      },
    })
  }
  return renderWithIntl(<Page />)
}
beforeEach(() => onChange.mockReset())

describe('«Тип»', () => {
  it('says at the tiles that one is needed', () => {
    show((fields) => <TypeField {...fields} hackathon={null} />, { type: null }, { type: b.errType })
    expect(screen.getByText(b.errType)).not.toBeNull()
    expect(document.getElementById('builder-type')?.dataset.invalid).toBe('true') // the focus goes there
    fireEvent.click(by('builder-type-research'))
    expect(now.type).toBe('research')
  })

  it('is a project for a hackathon, and says which', () => {
    const hackathon = { id: 'h-1', title: 'Smart City' }
    show((fields) => <TypeField {...fields} hackathon={hackathon} />, { type: 'project' })
    expect([by('builder-type-project').checked, by('builder-type-research').disabled]).toEqual([true, true])
    expect(textOf(by('builder-hackathon'))).toBe('Для хакатона «Smart City»')
  })
})

it('goes from the title to the description with Enter, and does not send the form', () => {
  show((fields) => <TextFields {...fields} asked={{}} onSettle={() => {}} />)
  by('builder-title').focus()
  expect(fireEvent.keyDown(by('builder-title'), { key: 'Enter' })).toBe(false)
  expect(document.activeElement).toBe(by('builder-description'))
})

describe('a text that somebody else has changed at the same time', () => {
  const theirs = 'Первая строка.\nВторая строка.'
  const onSettle = vi.fn()
  const ask = (asked: Asked) => show((fields) => <TextFields {...fields} asked={asked} onSettle={onSettle} />)
  beforeEach(() => onSettle.mockReset())

  it('is shown under its field with the lines it has, and nothing is asked about the other one', () => {
    ask({ description: theirs })
    expect(maybe('other-title')).toBeNull()
    expect(textOf(by('other-description'))).toContain(b.otherText)
    const other = screen.getByRole('group', { name: b.description })
    expect(other.textContent).toBe(theirs)
    expect(other.className).toContain('whitespace-pre-wrap')
    // Long, so the keyboard has to reach it; and nobody wants it read out while they type
    expect([other.tabIndex, other.getAttribute('aria-live')]).toEqual([0, 'off'])
    expect(by('builder-description').value).toBe(values.description)
  })

  it.each([
    ['mine', b.keepMine],
    ['theirs', b.takeTheirs],
  ])('one tap says whose stays: %s; then the field has the focus', (stays, name) => {
    ask({ title: 'Другое', description: theirs })
    const button = screen.getByRole('button', { name: `${name}: ${b.title}` })
    expect(textOf(button)).toBe(name)
    fireEvent.click(button)
    expect(onSettle).toHaveBeenCalledExactlyOnceWith('title', stays)
    expect(document.activeElement).toBe(by('builder-title'))
  })
})

describe('tags', () => {
  const ref = createRef<SubjectFieldsHandle>()
  const showTags = (tags: string[] = []) =>
    show((fields) => <SubjectFields ref={ref} {...fields} optional={false} />, { tags })
  const chips = () => screen.queryAllByTestId('builder-tag')

  it('are added with Enter or the button, several at once', () => {
    showTags()
    type('builder-tag-input', 'вода')
    expect(fireEvent.keyDown(by('builder-tag-input'), { key: 'Enter' })).toBe(false)
    type('builder-tag-input', 'город, Река')
    fireEvent.click(by('builder-tag-add'))
    expect(now.tags).toEqual(['вода', 'город', 'река'])
    expect(by('builder-tag-input').value).toBe('')
  })

  it('say why one cannot be added, until something else is typed', () => {
    showTags(['вода'])
    type('builder-tag-input', 'Вода')
    fireEvent.click(by('builder-tag-add'))
    expect(errorOf(by('builder-tag-input'))).toContain('Такой тег уже есть.')
    expect(document.activeElement).toBe(by('builder-tag-input'))
    type('builder-tag-input', 'вод')
    expect(by('builder-tag-input').getAttribute('aria-invalid')).not.toBe('true')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('leave with a tap, and the focus goes to the next one; only the last leads to the field', () => {
    showTags(['вода', 'город'])
    fireEvent.click(chips()[0]!)
    expect([now.tags, document.activeElement]).toEqual([['город'], chips()[0]])
    fireEvent.click(chips()[0]!)
    expect([now.tags, document.activeElement]).toEqual([[], by('builder-tag-input')])
  })

  it('are not lost when somebody goes on without adding what they typed', () => {
    showTags(['вода'])
    const take = () => {
      let taken: ReturnType<SubjectFieldsHandle['takeTag']>
      act(() => void (taken = ref.current!.takeTag()))
      return taken!
    }
    expect(take()).toEqual({ ok: true, tags: ['вода'] })
    type('builder-tag-input', 'город')
    expect(take()).toEqual({ ok: true, tags: ['вода', 'город'] })
    expect(now.tags).toEqual(['вода', 'город'])
    type('builder-tag-input', 'а'.repeat(31))
    expect(take().ok).toBe(false)
    expect(document.activeElement).toBe(by('builder-tag-input'))
  })
})

describe('who sees it, who signs, who reads it', () => {
  type Over = Partial<Parameters<typeof PrivacyFields>[0]>
  const onReviewer = vi.fn()
  const showPrivacy = (over: Over = {}, start: Partial<DraftValues> = {}) =>
    show(
      (fields) => (
        <PrivacyFields
          {...fields}
          signature={signature}
          hasTeam={false}
          reviewers={reviewers}
          reviewer={null}
          onReviewer={onReviewer}
          {...over}
        />
      ),
      start,
    )
  const teachers = () => {
    fireEvent.click(by('builder-reviewer'))
    return screen.getAllByRole('radio', { name: /учитель|Елена/ }).map((one) => (one as HTMLInputElement).value)
  }

  it('is any teacher of the school unless one is picked', () => {
    showPrivacy()
    expect(textOf(by('builder-reviewer'))).toContain(b.reviewerPool)
    expect(teachers()).toEqual(['', TEACHER])
  })

  it('names the teacher whom the work goes to, and can still leave the choice to the school', () => {
    showPrivacy({ reviewer: TEACHER })
    expect(textOf(by('builder-reviewer'))).toContain('Елена П.')
    expect(teachers()).toEqual(['', TEACHER])
    fireEvent.click(screen.getByRole('radio', { name: b.reviewerPool }))
    expect(onReviewer).toHaveBeenCalledWith(null)
  })

  it('leaves the signature to the author', () => {
    showPrivacy({ signature: null })
    expect(maybe('builder-signature-name')).toBeNull()
    expect(screen.getByText(t.privacyOnlyAuthor)).not.toBeNull()
  })

  it('cannot be anonymous with a team, and tells grades 5–8 what the showcase does', () => {
    const young = { ...signature!, young: true }
    showPrivacy({ hasTeam: true, signature: young }, { visibility: 'public', authorDisplay: 'name' })
    expect(by('builder-signature-anonymous').disabled).toBe(true)
    expect(screen.getByText(b.teamNoAnonymous)).not.toBeNull()
    expect(textOf(maybe('signature-young-note'))).toBe(b.youngPublic)
    fireEvent.click(by('builder-visibility-school'))
    expect(maybe('signature-young-note')).toBeNull()
  })
})

describe('«Нужна команда?»', () => {
  const nobody: TeamDraft = { on: false, name: '', about: '', roles: [] }
  const onErrors = vi.fn<(errors: FieldErrors) => void>()
  const showTeam = (over: Partial<Parameters<typeof WorkTeamFields>[0]> = {}) => {
    function Page() {
      const [value, setValue] = useState(nobody)
      return (
        <WorkTeamFields
          team={null}
          anonymous={false}
          toSignature={<button type="button">к подписи</button>}
          value={value}
          onChange={(changed) => setValue({ ...value, ...changed })}
          errors={{}}
          onErrors={onErrors}
          {...over}
        />
      )
    }
    return renderWithIntl(<Page />)
  }

  it('asks only once the switch is on', () => {
    showTeam()
    expect(maybe('teamcall-name')).toBeNull()
    fireEvent.click(by('builder-team-toggle'))
    expect(maybe('teamcall-name')).not.toBeNull()
  })

  it('is closed for an anonymous work, with the reason and the way out', () => {
    showTeam({ anonymous: true, value: { ...nobody, on: true } })
    const toggle = by('builder-team-toggle')
    expect([toggle.disabled, toggle.getAttribute('aria-checked')]).toEqual([true, 'false'])
    expect(textOf(by('builder-team-anonymous'))).toContain(b.anonymousNoTeam)
    expect(screen.getByRole('button', { name: 'к подписи' })).not.toBeNull()
    expect(maybe('teamcall-name')).toBeNull()
  })

  it('says which team there is already', () => {
    showTeam({ team: { id: 't-1', name: 'Чистая вода' } })
    expect(textOf(by('builder-team-ready'))).toContain('Чистая вода')
    expect(maybe('builder-team-toggle')).toBeNull()
  })

  it('shows a mistake at its field and takes it away while somebody types', () => {
    showTeam({ value: { ...nobody, on: true }, errors: { name: { key: 'projects.builder.errTitle' } } })
    expect(errorOf(by('teamcall-name'))).toContain(b.errTitle)
    type('teamcall-name', 'Чистая вода')
    expect(onErrors).toHaveBeenLastCalledWith({ name: undefined })
  })
})

describe('the summary', () => {
  const showSummary = (over: Partial<Parameters<typeof WorkSummary>[0]> = {}) =>
    renderWithIntl(
      <WorkSummary values={values} files={0} team={null} signature={signature} reviewer={null} {...over} />,
    )
  const rows = () => screen.getAllByRole('listitem').map(textOf)

  it('has a row for every answer, also for a missing one', () => {
    showSummary({ values: { ...values, title: '', links: [], tags: ['вода', 'город'] } })
    expect(rows()).toEqual([
      `${b.typeLabel}Ресерч`,
      expect.stringContaining(`${b.title}${b.notSet}${LONG.slice(0, 40)}`),
      `${b.subject}Химиявода · город`,
      `${t.files.list}${b.notSet}`,
      `${t.team}${b.noTeam}`,
      `${b.visibilityLabel}${t.visibility.school}`,
      `${t.signature}Псевдоним (qadam-1a2b)`,
      `${b.reviewer}${b.reviewerPool}`,
    ])
  })

  it('leads to the step with the answer', () => {
    const onStep = vi.fn()
    showSummary({ onChange: onStep })
    for (const button of screen.getAllByRole('button')) fireEvent.click(button)
    const steps = ['type', 'text', 'subject', 'files', 'team', 'privacy', 'privacy', 'privacy']
    expect(onStep.mock.calls.flat()).toEqual(steps)
    expect(screen.getByRole('button', { name: `${b.change}: ${b.reviewer}` })).not.toBeNull()
  })

  it('does not say that files are missing while they are on their way', () => {
    showSummary({ values: { ...values, links: [] }, uploading: true })
    expect(rows()[3]).toBe(`${t.files.list}${b.uploading}`)
  })

  it('only tells, and only what is asked for, where nothing can be changed', () => {
    showSummary({ only: ['text', 'team'], team: 'Чистая вода' })
    expect(rows()).toHaveLength(2)
    expect(rows()[1]).toBe(`${t.team}Чистая вода`)
    expect(screen.queryAllByRole('button')).toEqual([])
  })
})

describe('the line about the draft', () => {
  const line = (state: Partial<DraftState>) => {
    const draft: DraftState = {
      id: 'w-1',
      version: 'v1',
      values,
      asked: {},
      dirty: false,
      save: 'idle',
      refusal: null,
      ...state,
    }
    const { unmount } = renderWithIntl(<SaveLine draft={draft} saved={b.saved} />)
    const shown = [by('save-line').dataset.state, textOf(by('save-line'))]
    unmount()
    return shown
  }
  it.each<[string, Partial<DraftState>, string, string]>([
    ['nothing before there is one', { id: null }, 'idle', ''],
    ['saved', { save: 'saved' }, 'saved', b.saved],
    ['nothing while something waits to be saved', { save: 'saved', dirty: true }, 'idle', ''],
    ['that somebody has to choose', { save: 'saved', asked: { title: 'Другое' } }, 'asked', b.chooseTitle],
    ['the first of two', { dirty: true, asked: { title: 'А', description: 'Б' } }, 'asked', b.chooseTitle],
    ['saving', { save: 'saving', dirty: true }, 'saving', b.saving],
    ['a failure', { save: 'failed', dirty: true }, 'failed', b.saveFailed],
    [
      'why it was refused',
      { save: 'refused', dirty: true, refusal: { key: 'errors.forbidden' } },
      'refused',
      ru.errors.forbidden,
    ],
  ])('says %s', (_, state, name, text) => expect(line(state)).toEqual([name, text]))

  it('is read out politely', () => {
    const draft = { id: 'w-1', version: 'v1', values, asked: {}, dirty: false, save: 'saved', refusal: null } as const
    renderWithIntl(<SaveLine draft={draft} saved="" />)
    expect(screen.getByRole('status')).toBe(by('save-line'))
  })
})
