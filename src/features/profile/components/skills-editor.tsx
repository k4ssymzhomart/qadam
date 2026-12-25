'use client'
import { useTranslations } from 'next-intl'
import { useRef, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { ChipGroup } from '@/components/ui/chip-group'
import { Sheet } from '@/components/ui/sheet'
import { Tag } from '@/components/ui/tag'
import { TextField } from '@/components/ui/text-field'
import { useAct } from '@/lib/use-act'
import { updateSkills } from '../actions'
import { MAX_SKILLS, tidySkill } from '../schemas'

/** «Навыки»: the chips on the profile and the sheet that edits them (P2-S14). */
export function SkillsEditor({ skills }: { skills: string[] }) {
  const t = useTranslations('profile')
  const tSettings = useTranslations('settings')
  const tUi = useTranslations('ui')
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(skills)
  const [text, setText] = useState('')
  const [error, setError] = useState<string>()
  const input = useRef<HTMLInputElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const [pending, act] = useAct()
  const full = draft.length >= MAX_SKILLS

  /** The list with what is typed added; null when it is too short to be a skill. */
  const withTyped = () => {
    const skill = tidySkill(text)
    if (!skill) return draft
    return skill.length < 2 ? null : [...new Set([...draft, skill])].slice(0, MAX_SKILLS)
  }
  const tooShort = () => {
    setError(t('skillHint', { max: MAX_SKILLS }))
    input.current?.focus()
  }
  const add = () => {
    const next = withTyped()
    if (!next) return tooShort()
    setDraft(next)
    setText('')
    input.current?.focus() // the 15th skill turns «Добавить» off, and the focus would be lost with it
  }
  const save = () => {
    const next = withTyped() // «Сохранить» with a word still in the field keeps that word
    if (!next) return tooShort()
    void act(() => updateSkills({ skills: next }), { done: tUi('saved'), onOk: () => setOpen(false) })
  }
  /** The focus goes on to the next chip; not to the field, which would open the keyboard of a phone. */
  const remove = (skill: string) => (e: MouseEvent<HTMLButtonElement>) => {
    const chip = e.currentTarget
    const neighbour = chip.nextElementSibling ?? chip.previousElementSibling
    flushSync(() => setDraft(draft.filter((s) => s !== skill)))
    const next = neighbour ?? form.current?.querySelector('button')
    if (next instanceof HTMLElement) next.focus()
  }

  return (
    <>
      {skills.length === 0 && <p className="mb-3 text-label text-muted">{t('skillsEmpty')}</p>}
      <div className="flex flex-wrap items-center gap-2 wrap-anywhere">
        {skills.map((skill) => (
          <Tag key={skill} label={skill} />
        ))}
        <Chip
          label={t('add')}
          glyph="plus"
          aria-haspopup="dialog"
          onClick={() => {
            setDraft(skills)
            setText('')
            setError(undefined)
            setOpen(true)
          }}
          data-testid="me-skills-add"
        />
      </div>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={t('skills')}
        dismissible={!pending}
        footer={
          <>
            <Button block loading={pending} onClick={save} data-testid="skills-save">
              {tSettings('save')}
            </Button>
            <Button variant="ghost" block disabled={pending} onClick={() => setOpen(false)}>
              {tUi('cancel')}
            </Button>
          </>
        }
        data-testid="skills-sheet"
      >
        <form
          ref={form}
          noValidate
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            add()
          }}
        >
          <TextField
            ref={input}
            label={t('newSkill')}
            error={error}
            hint={t('skillHint', { max: MAX_SKILLS })}
            value={text}
            maxLength={40}
            readOnly={full}
            enterKeyHint="done"
            autoComplete="off"
            onChange={(e) => {
              setText(e.target.value)
              setError(undefined)
            }}
            data-testid="skills-input"
          />
          <Button
            type="submit"
            variant="soft"
            size="md"
            disabled={full}
            className="self-start"
            data-testid="skills-add"
          >
            {t('add')}
          </Button>
        </form>
        {draft.length > 0 && (
          <ChipGroup selection="none" legend={t('skills')}>
            {draft.map((skill) => (
              <Chip
                key={skill}
                removable
                removeLabel={t('removeSkill', { name: skill })}
                label={skill}
                onClick={remove(skill)}
              />
            ))}
          </ChipGroup>
        )}
      </Sheet>
    </>
  )
}
