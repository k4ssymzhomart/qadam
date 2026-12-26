/** Storage answers a download link with `Content-Disposition: attachment`: the browser saves the file, the page stays. */
export function saveFile(url: string) {
  const link = document.createElement('a')
  link.href = url
  link.rel = 'noopener noreferrer'
  link.click()
}
