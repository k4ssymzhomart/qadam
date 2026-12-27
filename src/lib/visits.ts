import 'server-only'
import { headers } from 'next/headers'

/**
 * A page shows its skeleton at once, and with the first byte the status of the answer is fixed. So a visit by address waits
 * in a layout above `loading.tsx` until it is known whether there is anything to show: what the reader may not see is a real
 * 404. Inside the app, after a tap on a link, nobody waits.
 * (Not `sec-fetch-dest`: a visit through the service worker has the one of any request.)
 */
export const insideTheApp = async (): Promise<boolean> => (await headers()).get('sec-fetch-mode') === 'cors'
