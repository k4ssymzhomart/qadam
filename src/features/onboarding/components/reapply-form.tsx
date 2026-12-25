'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/notice'
import { useMessage } from '@/i18n/use-message'
import { useRun } from '@/lib/use-run'
import { reapplyTeacher } from '../actions'
import { PROBLEM_ID, SchoolPicker } from './steps'
import type { School } from './types'

/** «Отправить заявку снова»; the school can change only when there is a choice (docs/02 §7.4). */
export function ReapplyForm({ schools, schoolId }: { schools: School[]; schoolId: string | null }) {
  const t = useTranslations('teacher')
  const message = useMessage()
  const [picked, setPicked] = useState(schoolId ?? undefined)
  const [problem, setProblem] = useState<string | null>(null)
  const [pending, run] = useRun()
  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        setProblem(null)
        run(async () => {
          const result = await reapplyTeacher({ schoolId: picked })
          if (result.ok) return
          // Three a day, so «wait a little» would not help
          setProblem(result.error.key === 'errors.rate_limited' ? t('reapplyLimit') : message(result.error.key))
        })
      }}
    >
      {schools.length > 1 && (
        <div className="flex flex-col gap-3">
          <h2 className="text-heading">{t('changeSchool')}</h2>
          <SchoolPicker
            schools={schools}
            value={picked}
            onChange={setPicked}
            legend={t('changeSchool')}
            invalid={problem !== null}
          />
        </div>
      )}
      {problem && (
        <Notice id={PROBLEM_ID} tone="danger" live="alert">
          {problem}
        </Notice>
      )}
      <Button type="submit" block loading={pending} data-testid="teacher-reapply">
        {t('reapply')}
      </Button>
    </form>
  )
}
