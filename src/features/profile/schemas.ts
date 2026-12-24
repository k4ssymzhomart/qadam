// What a person edits about themselves (P2 §5.5). Only granted columns; the database derives the rest.
import { z } from 'zod'
import { avatarPresets } from '@/config/avatars'
import { subjects } from '@/config/subjects'

const tidy = (v: string) => v.trim().replace(/\s+/g, ' ')
const text = (max: number) => z.string().transform(tidy).pipe(z.string().min(1).max(max))
const orNull = (max: number) =>
  z
    .string()
    .transform((v) => tidy(v) || null)
    .pipe(z.string().max(max).nullable())

export const AvatarInput = z.object({ preset: z.enum(avatarPresets).nullable() })

export const LegalNameInput = z.object({ firstName: text(60), lastName: text(60), patronymic: orNull(60) })

export const TeacherCardInput = z.object({
  displayName: text(60),
  staffTitle: orNull(80),
  subjects: z.array(z.enum(subjects)).max(subjects.length),
})

export const MAX_SKILLS = 15
/** The database keeps skills in lower case without repeats, so the editor does the same. */
export const tidySkill = (v: string) => tidy(v).toLocaleLowerCase()
export const SkillsInput = z.object({
  skills: z
    .array(z.string().transform(tidySkill).pipe(z.string().min(2).max(40)))
    .transform((v) => [...new Set(v)])
    .pipe(z.array(z.string()).max(MAX_SKILLS)),
})
