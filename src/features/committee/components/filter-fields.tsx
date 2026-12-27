'use client'
import { useTranslations } from 'next-intl'
import { useId, useRef, type KeyboardEvent } from 'react'
import { Chip } from '@/components/ui/chip'
import { ChoiceTile } from '@/components/ui/choice-tile'
import { FilterGroup } from '@/components/ui/filter-sheet'
import { IconButton } from '@/components/ui/icon-button'
import { SelectField } from '@/components/ui/select-field'
import { TextField } from '@/components/ui/text-field'
import { categories } from '@/config/categories'
import { gradesOf, toggled, toggleGrade, type Typed } from '../choices'
import { ACHIEVEMENTS, tidyTerms } from '../filters'
import { COMMITTEE_GRADES, HOURS_STEPS, type CommitteeQuery } from '../types'
import { useAchievementName } from './use-choice-name'

export type SchoolOption = { id: string; name: string }

type FilterFieldsProps = {
  value: CommitteeQuery
  onChange: (next: CommitteeQuery) => void
  /** What stands in the fields of skills and topics and is not added yet */
  typed: Typed
  onTyped: (next: Typed) => void
  schools: SchoolOption[]
  /** The 280 px column of the desktop page: directions as chips */
  narrow?: boolean
}

/** The filters of the student search [F1.3]: in the sheet of phones and tablets, and in the column beside the table. */
export function FilterFields({ value, onChange, typed, onTyped, schools, narrow = false }: FilterFieldsProps) {
  const t = useTranslations('committee')
  const tCategory = useTranslations('categories')
  const tCommon = useTranslations('common')
  const achievementName = useAchievementName()
  const hoursGroup = useId()
  const set = (patch: Partial<CommitteeQuery>) => onChange({ ...value, page: 1, ...patch })
  const grades = gradesOf(value)

  return (
    <>
      <FilterGroup legend={t('filter.direction')} selection="multi" layout={narrow ? 'chips' : 'tiles'}>
        {categories.map(({ key, art }) => {
          const selected = value.directions.includes(key)
          const toggle = () => set({ directions: toggled(value.directions, key) })
          const label = tCategory(key)
          return narrow ? (
            <Chip
              key={key}
              label={label}
              selected={selected}
              onClick={toggle}
              data-testid={`filter-direction-${key}`}
            />
          ) : (
            <ChoiceTile
              key={key}
              variant="row"
              multi
              art={art}
              label={label}
              selected={selected}
              onChange={toggle}
              data-testid={`filter-direction-${key}`}
            />
          )
        })}
      </FilterGroup>
      <TermsField
        legend={t('filter.skills')}
        label={t('filter.addSkill')}
        hint={t('filter.skillHint')}
        terms={value.skills}
        onTerms={(skills) => set({ skills })}
        text={typed.skill}
        onText={(skill) => onTyped({ ...typed, skill })}
        data-testid="filter-skill-input"
      />
      <TermsField
        legend={t('filter.topics')}
        label={t('filter.addTopic')}
        hint={t('filter.topicHint')}
        terms={value.topics}
        onTerms={(topics) => set({ topics })}
        text={typed.topic}
        onText={(topic) => onTyped({ ...typed, topic })}
        data-testid="filter-topic-input"
      />
      <FilterGroup legend={t('filter.achievements')} selection="multi">
        {ACHIEVEMENTS.map((kind) => (
          <Chip
            key={kind}
            label={achievementName(kind)}
            selected={value.achievements.includes(kind)}
            onClick={() => set({ achievements: toggled(value.achievements, kind) })}
            data-testid={`filter-achievement-${kind}`}
          />
        ))}
      </FilterGroup>
      <FilterGroup legend={t('filter.hours')} selection="single">
        {HOURS_STEPS.map((hours) => (
          <Chip
            key={hours}
            as="radio"
            name={hoursGroup}
            value={hours}
            label={t('filter.hoursFrom', { n: hours })}
            selected={value.hours === hours}
            onChange={() => set({ hours })}
            // A second tap takes it off again: there is no chip for «any»
            onClick={() => value.hours === hours && set({ hours: null })}
            data-testid={`filter-hours-${hours}`}
          />
        ))}
      </FilterGroup>
      <FilterGroup legend={t('filter.grade')} selection="multi">
        {COMMITTEE_GRADES.map((grade) => (
          <Chip
            key={grade}
            label={tCommon('gradeLabel', { grade })}
            selected={grades !== null && grade >= grades.from && grade <= grades.to}
            onClick={() => onChange(toggleGrade(value, grade))}
            data-testid={`filter-grade-${grade}`}
          />
        ))}
      </FilterGroup>
      {schools.length > 1 && (
        <SelectField
          label={t('filter.school')}
          options={[
            { value: '', label: t('filter.anySchool') },
            ...schools.map(({ id, name }) => ({ value: id, label: name })),
          ]}
          value={value.school ?? ''}
          onChange={(school) => set({ school: school || null })}
          data-testid="filter-school"
        />
      )}
    </>
  )
}

type TermsFieldProps = {
  legend: string
  label: string
  hint: string
  terms: string[]
  onTerms: (next: string[]) => void
  text: string
  onText: (next: string) => void
  'data-testid': string
}

/** Words of one's own: Enter, a comma, the button or leaving the field adds what is written; a tap on a word takes it off. */
function TermsField({ legend, label, hint, terms, onTerms, text, onText, ...rest }: TermsFieldProps) {
  const input = useRef<HTMLInputElement>(null)
  const add = (typed: string) => {
    onText('')
    const next = tidyTerms([...terms, typed])
    if (next.length > terms.length) onTerms(next)
  }
  return (
    <FilterGroup legend={legend} selection="multi">
      <TextField
        ref={input}
        label={label}
        hint={hint}
        value={text}
        onChange={(e) => (/[,;]/.test(e.target.value) ? add(e.target.value) : onText(e.target.value))}
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
          e.preventDefault()
          add(text)
        }}
        onBlur={() => text && add(text)}
        autoComplete="off"
        autoCapitalize="none"
        enterKeyHint="done"
        suffix={
          text.trim() && (
            <IconButton
              glyph="plus"
              label={label}
              onMouseDown={(e) => e.preventDefault()} // the field keeps the focus, for the next word
              onClick={() => add(text)}
              className="-mr-2.5"
            />
          )
        }
        className="w-full"
        {...rest}
      />
      {terms.map((term) => (
        <Chip
          key={term}
          removable
          selected
          label={term}
          onClick={() => {
            input.current?.focus({ preventScroll: true }) // this chip is about to go
            onTerms(terms.filter((other) => other !== term))
          }}
        />
      ))}
    </FilterGroup>
  )
}
