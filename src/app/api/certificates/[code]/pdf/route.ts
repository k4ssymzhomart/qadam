// GET /api/certificates/[code]/pdf?lang=ru|kk|en — a certificate as a file (P7-S1) [F4.1, F4.2, F4.3, D6]. The viewer's own
// client reads the row first, so a certificate that RLS does not show (holder, staff of the school, admin) does not exist
// here either. Only then comes the secret key, and all it does is fetch or keep the finished file.
import { createTranslator } from 'next-intl'
import { getMessages } from 'next-intl/server'
import { cookies } from 'next/headers'
import { recordServerError } from '@/features/analytics/errors'
import { normalizeCertificateCode } from '@/features/certificates/code'
import { defaultLocale, isLocale, type Locale } from '@/i18n/locales'
import { readClaims } from '@/lib/auth/claims'
import { renderCertificatePdf } from '@/lib/pdf/certificate'
import { keepCertificatePdf, readCertificatePdf } from '@/lib/pdf/certificate-cache'
import { certificateWords } from '@/lib/pdf/certificate-words'
import { PdfFontsMissing } from '@/lib/pdf/fonts'
import { loadSeals } from '@/lib/pdf/seals'
import { getSiteUrl } from '@/lib/site-url'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'
export const maxDuration = 30

const PRIVATE = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' }
const refuse = (status: number, text: string) => new Response(text, { status, headers: PRIVATE })

type Context = { params: Promise<{ code: string }> }
type Client = Awaited<ReturnType<typeof createClient>>

export async function GET(request: Request, { params }: Context): Promise<Response> {
  const code = normalizeCertificateCode((await params).code)
  if (!code) return refuse(404, 'Not found')
  const asked = new URL(request.url).searchParams.get('lang')
  try {
    const supabase = await createClient()
    const claims = await readClaims(supabase)
    if (claims === undefined) return await failed(503, null)
    if (!claims) return signIn(request, code, asked)

    const { data: certificate, error } = await supabase
      .from('certificates')
      .select('id, code, kind, status, recipient_id, title, recipient_name, hours, snapshot, issued_at, pdf_path')
      .eq('code', code)
      .maybeSingle()
    if (error) {
      console.error({ scope: 'certificates.pdf', code: error.code })
      return await failed(503, error)
    }
    if (!certificate) return refuse(404, 'Not found')
    const { id, status, recipient_id, pdf_path } = certificate
    if (status === 'revoked' || !recipient_id) return refuse(410, 'Gone')

    const lang = await readLanguage(asked, supabase, claims.sub)
    const cache = openCache()
    const own = { id, code, recipient_id }
    let bytes = cache && pdf_path ? await readCertificatePdf(cache, own, lang) : null
    if (!bytes) {
      const drawn = await draw(certificate, lang)
      bytes = drawn.bytes
      // A seal that did not come this time may come the next time.
      if (cache && drawn.complete) await keepCertificatePdf(cache, own, lang, bytes)
    }
    return new Response(Buffer.from(bytes), {
      headers: {
        ...PRIVATE,
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${code}.pdf"`,
      },
    })
  } catch (error) {
    if (error instanceof PdfFontsMissing) {
      console.error({ scope: 'certificates.pdf', code: 'fonts_missing' })
      return failed(503, error)
    }
    // The place, not the message: that may hold a name or a title.
    const { name, stack } = error instanceof Error ? error : { name: typeof error, stack: undefined }
    console.error({ scope: 'certificates.pdf', code: name, at: /^\s+at .*$/m.exec(stack ?? '')?.[0].trim() })
    return failed(500, error)
  }
}

/** The error ends here, so Next does not report it. It is counted on /admin all the same (P7-S20). */
async function failed(status: 500 | 503, error: unknown): Promise<Response> {
  await recordServerError(error, { routePath: '/api/certificates/[code]/pdf/route', routeType: 'route' })
  return refuse(status, status === 500 ? 'Error' : 'Unavailable')
}

/** A person signs in and comes back to the file; a program gets the status. */
function signIn(request: Request, code: string, asked: string | null): Response {
  if (!request.headers.get('accept')?.includes('text/html')) return refuse(401, 'Unauthorized')
  const next = `/api/certificates/${code}/pdf${isLocale(asked) ? `?lang=${asked}` : ''}`
  const Location = `/login?next=${encodeURIComponent(next)}`
  return new Response(null, { status: 303, headers: { ...PRIVATE, Location } })
}

/** As asked for, else the language of the app, else that of the account */
async function readLanguage(asked: string | null, supabase: Client, userId: string): Promise<Locale> {
  if (isLocale(asked)) return asked
  const chosen = (await cookies()).get('NEXT_LOCALE')?.value
  if (isLocale(chosen)) return chosen
  const { data } = await supabase.from('profiles').select('locale').eq('id', userId).maybeSingle()
  return isLocale(data?.locale) ? data.locale : defaultLocale
}

async function draw(certificate: unknown, lang: Locale) {
  const t = createTranslator({
    locale: lang,
    messages: await getMessages({ locale: lang }),
    // By default a text that is missing or cannot be filled in reads like its key, and that would get onto a certificate.
    onError: (error) => {
      throw error
    },
  })
  const { sealPaths, ...words } = certificateWords(certificate, { lang, siteUrl: getSiteUrl(), t })
  const { files: seals, complete } = await loadSeals(sealPaths)
  return { bytes: await renderCertificatePdf({ ...words, seals }), complete }
}

/**
 * Null when the files cannot be kept: then every request draws its own. A preview shares the database of the live site
 * (PROGRESS.md), and its files carry its own address in the QR.
 */
function openCache() {
  if (process.env.VERCEL_ENV === 'preview') return null
  try {
    return createAdminClient()
  } catch {
    console.error({ scope: 'certificates.cache', code: 'no_client' })
    return null
  }
}
