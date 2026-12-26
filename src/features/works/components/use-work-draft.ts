'use client'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { saveWorkDraft } from '../actions'
import { DRAFT_FIELDS, pickFields, type DraftValues } from '../draft-copy'
import { createDraftSaver } from '../draft-saver'
import type { WorkForm } from '../types'
import { whileSignedIn } from '../while-signed-in'

/**
 * The draft of the builder and of the editor: what the page shows, what of it is saved, and what saves it. `form` is only
 * the start. Use it after hydration: the device may hold text that is newer than the database.
 */
export function useWorkDraft({ viewerId, values, version, hackathon }: WorkForm, busy: boolean) {
  const [saver] = useState(() =>
    createDraftSaver(
      {
        viewerId,
        id: values.id,
        version,
        values: pickFields(values, DRAFT_FIELDS) as DraftValues,
        hackathonId: hackathon?.id ?? null,
      },
      (input) => whileSignedIn(viewerId, () => saveWorkDraft(input)),
    ),
  )
  const state = useSyncExternalStore(saver.subscribe, saver.getSnapshot, saver.getSnapshot)

  useEffect(() => {
    saver.open()
    return () => saver.close()
  }, [saver])

  useEffect(() => {
    // Out of sight: the last moment that a phone tells about before it closes the tab. Back again: the line may be there
    // again, or the account, so what was not saved is tried once more.
    const turned = () => saver.now()
    document.addEventListener('visibilitychange', turned)
    window.addEventListener('offline', saver.offline)
    window.addEventListener('online', saver.retry)
    return () => {
      document.removeEventListener('visibilitychange', turned)
      window.removeEventListener('offline', saver.offline)
      window.removeEventListener('online', saver.retry)
    }
  }, [saver])

  const open = state.dirty || busy
  useEffect(() => {
    if (!open) return
    const ask = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [open])

  return [state, saver] as const
}
