/**
 * The single point where an uploaded document's short-lived link is handed to the browser.
 * Exported as an object so tests can spy on it (jsdom's window.location cannot be mocked;
 * same reason as AssetOpen's `navigation`).
 *
 * Why an anchor click and not `window.open(url, "_blank", "noopener")`: with `noopener` the
 * call returns null whether or not it worked, and opened after an awaited request it is a
 * popup the browser may block. DocHub signs the link with `Content-Disposition: attachment`,
 * so following it downloads the file and this page stays where it is — no popup needed.
 */
export const docNavigation = {
  download(url: string): void {
    const a = document.createElement("a")
    a.href = url
    a.rel = "noopener noreferrer"
    a.style.display = "none"
    document.body.appendChild(a)
    a.click()
    a.remove()
  },
}
