'use client'
import { useState } from 'react'
import { keepReviewer, readReviewer, type CopyOf } from '../draft-copy'
import type { WorkForm } from '../types'

type Asked = {
  of: CopyOf
  reviewers: WorkForm['reviewers']
  /** Whom the work has gone to the last time; null: any teacher of the school, or it was never sent */
  before: string | null
}
/**
 * «Кому на проверку»: the teacher who was picked on this device, else the one of the last time. The choice survives a reload
 * and «Сохранить черновик», also from the builder to the page of the work. Use it after hydration.
 */
export function useReviewer({ of, reviewers, before }: Asked) {
  const [id, setId] = useState(() => {
    const picked = readReviewer(of)
    const isThere = picked?.id === null || reviewers.some((one) => one.id === picked?.id)
    return picked && isThere && picked.before === before ? picked.id : before
  })
  return {
    reviewer: reviewers.find((one) => one.id === id) ?? null,
    /** null: any teacher of the school */
    pick(id: string | null) {
      setId(id)
      keepReviewer(of, { id, before })
    },
    /** It has been sent */
    forget: () => keepReviewer(of, null),
  }
}
