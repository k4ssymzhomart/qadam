// How a file of the export routes gets onto the device (P5 §6.1). The browser fetches it with the session, so a refusal
// comes back as words for the page and not as a page of JSON, and saves it under the name the server has chosen.
import type { ActionResult } from '@/lib/errors'

const NAME_KEPT_MS = 60_000

/** `filename*` first: it holds the name in the reader's language. */
export function fileNameOf(disposition: string | null): string | null {
  const encoded = disposition && /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1]
  if (encoded) {
    try {
      return decodeURIComponent(encoded)
    } catch {
      // not a name; the plain one follows
    }
  }
  return (disposition && /filename="([^"]+)"/i.exec(disposition)?.[1]) || null
}

/** Safari saves a Blob only from a link that stands in the page, and reads it after the click: the address stays a while. */
export function save(file: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = name
  link.hidden = true
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(link.href), NAME_KEPT_MS)
}

async function refusalOf(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: unknown } | null
  return typeof body?.error === 'string' && body.error.startsWith('errors.') ? body.error : 'errors.generic'
}

/**
 * Fetches `url` and saves the answer. Never throws. After `signal` has been aborted nothing is saved, and the result says
 * nothing: whoever aborted knows.
 */
export async function downloadExport(url: string, signal?: AbortSignal): Promise<ActionResult> {
  try {
    const response = await fetch(url, { signal, cache: 'no-store' })
    // An answer without a name is no file of ours, e.g. the login page of a hotel network.
    const name = response.ok ? fileNameOf(response.headers.get('Content-Disposition')) : null
    if (!name) return { ok: false, error: { key: await refusalOf(response) } }
    const file = await response.blob()
    if (!signal?.aborted) save(file, name)
    return { ok: true, data: undefined }
  } catch {
    return { ok: false, error: { key: navigator.onLine ? 'errors.load' : 'errors.offline' } }
  }
}
