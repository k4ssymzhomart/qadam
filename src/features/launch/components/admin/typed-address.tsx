/** `site.kz/go/launch`, which people type: a long one breaks between the site and the page, not inside a word. */
export function TypedAddress({ address }: { address: string }) {
  const page = address.indexOf('/')
  return [address.slice(0, page), address.slice(page)].map((part) => (
    <span key={part} className="inline-block max-w-full wrap-anywhere">
      {part}
    </span>
  ))
}
