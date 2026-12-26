import type { WorkForm } from './types'

/**
 * Every form that somebody has worked with. The router keeps a page that was left and shows it again on «back», with the
 * work as it was read then: without the text and the files that have come since. It is the same object, which tells.
 */
const used = new WeakSet<WorkForm>()
export const markUsed = (form: WorkForm) => void used.add(form)
export const isUsed = (form: WorkForm) => used.has(form)
