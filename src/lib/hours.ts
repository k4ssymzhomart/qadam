/**
 * «2,5»: written by hand, because Chrome has no Kazakh in `Intl` and would print a dot where the server printed a comma.
 * Safe in client components.
 */
export function hoursText(hours: number, locale: string): string {
  const text = `${Math.round(hours * 100) / 100}`
  return locale === 'en' ? text : text.replace('.', ',')
}
