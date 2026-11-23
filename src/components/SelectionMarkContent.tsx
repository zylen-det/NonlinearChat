import { useLayoutEffect, useRef } from 'react'

/** Mirror the rendered Markdown inside a clipped selection mark in either view. */
export function SelectionMarkContent({ body, layout }: {
  body: HTMLElement
  layout: { width: number; left: number; top: number }
}) {
  const content = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    if (!content.current) return
    const copy = body.cloneNode(true) as HTMLElement
    const style = getComputedStyle(body)
    Object.assign(copy.style, {
      position: 'absolute', margin: '0', width: `${layout.width}px`,
      left: `${layout.left}px`, top: `${layout.top}px`,
      font: style.font, lineHeight: style.lineHeight, letterSpacing: style.letterSpacing,
      color: 'var(--text)', pointerEvents: 'none',
    })
    copy.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'))
    copy.querySelectorAll('a,button,input,[tabindex]').forEach(el => el.setAttribute('tabindex', '-1'))
    content.current.replaceChildren(copy)
  }, [body, layout])
  return <span aria-hidden="true" ref={content} />
}
