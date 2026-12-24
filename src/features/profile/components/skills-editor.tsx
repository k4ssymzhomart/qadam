'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { ChipGroup } from '@/components/ui/chip-group'
import { Sheet } from '@/components/ui/sheet'
import { Tag } from '@/components/ui/tag'
import { TextField } from '@/components/ui/text-field'
import { useAct } from '@/lib/use-act'
import { updateSkills } from '../actions'
import { MAX_SKILLS, tidySkill } from '../schemas'

const FORM = 'skills-form'

/** «Навыки»: the chips on the profile and the sheet that edits them (P2-S14). */
export function SkillsEditor({ skills }: { skills: string[] }) {
  const t = useTranslations('profile')
  const tSettings = useTranslations('settings')
  const tUi = useTranslations('ui')
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(skills)
  const [text, setText] = useState('')
  const [pending, act] = useAct()
  const full = draft.length >= MAX_SKILLS

  /** The list with what is typed added; null when it is too short to be a skill. */
  const withTyped = () => {
    const skill = tidySkill(text)
    if (!skill) return draft
    return skill.length < 2 ? null : [...new Set([...draft, skill])].slice(0, MAX_SKILLS)
  }
  const add = () => {
    const next = withTyped()
    if (!next) return
    setDraft(next)
    setText('')
  }
  const save = () => {
    const next = withTyped() ?? draft // «Сохранить» with a word still in the field keeps that word
    void act(() => updateSkills({ skills: next }), { done: tUi('saved'), onOk: () => setOpen(false) })
  }

  return (
    <>
      {skills.length === 0 && <p className="mb-3 text-label text-muted">{t('skillsEmpty')}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {skills.map((skill) => (
          <Tag key={skill} label={skill} />
        ))}
        <Chip
          label={t('add')}
          glyph="plus"
          onClick={() => {
            setDraft(skills)
            setText('')
            setOpen(true)
          }}
          data-testid="me-skills-add"
        />
      </div>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={t('skills')}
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
          id={FORM}
          noValidate
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            add()
          }}
        >
          <TextField
            label={t('newSkill')}
            hint={t('skillHint', { max: MAX_SKILLS })}
            value={text}
            maxLength={40}
            disabled={full}
            enterKeyHint="done"
            autoComplete="off"
            onChange={(e) => setText(e.target.value)}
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
              <Chip key={skill} removable label={skill} onClick={() => setDraft(draft.filter((s) => s !== skill))} />
            ))}
          </ChipGroup>
        )}
      </Sheet>
    </>
  )
}
