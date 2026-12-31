import { useCallback, useEffect, useRef, useState } from 'react'

/** Chrome, Edge and Firefox on a computer. Not Safari, and not phones. */
export const canFloat = () => typeof window !== 'undefined' && 'documentPictureInPicture' in window

/**
 * A small window that stays on top of other tabs, so the steps can be read
 * while the bank's page is in front. Render into `container` with a portal.
 *
 * `open()` has to be called from a click. It resolves to false if the browser
 * won't allow it, and the page works the same without it.
 */
export function useFloatingWindow({ width = 340, height = 460 } = {}) {
  const [container, setContainer] = useState(null)
  const winRef = useRef(null)

  const close = useCallback(() => { winRef.current?.close() }, [])

  const open = useCallback(async () => {
    if (!canFloat()) return false
    if (winRef.current) return true
    try {
      const win = await window.documentPictureInPicture.requestWindow({ width, height })
      // The new window starts blank, so give it this page's styles. Copied as
      // text rather than linked again, so it never shows up unstyled.
      const style = win.document.createElement('style')
      style.textContent = [...document.styleSheets].flatMap(sheet => [...sheet.cssRules].map(r => r.cssText)).join('\n')
      win.document.head.append(style)
      win.document.title = 'Veravo'
      win.document.body.classList.add('bank-float-body')
      win.addEventListener('pagehide', () => { winRef.current = null; setContainer(null) }, { once: true })
      winRef.current = win
      setContainer(win.document.body)
      return true
    } catch {
      return false
    }
  }, [width, height])

  useEffect(() => close, [close]) // leaving the screen takes the window with it

  return { container, open, close }
}
