import type { Instrumentation } from 'next'

/**
 * Next calls this for every error of the server that nobody caught (P7 §5.10, P7-S20). The request stays here: its address
 * and headers hold ids, codes, tokens and cookies.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { recordServerError } = await import('@/features/analytics/errors')
    await recordServerError(error, context)
  }
}
