import { useEffect, useRef, useState, type RefObject } from 'react'
import { resolveSelection, type SelectionAnchor } from '../core/selectionAnchor'
import { useCanvasLanguage } from '../i18n'
import { SelectionMarkContent } from './SelectionMarkContent'

type Link = { target: string; anchor: SelectionAnchor }
type Rect = { left: number; top: number; width: number; height: number }
type Mark = Link & { rects: Rect[]; body: HTMLElement; bodyBox: Rect }

/** Keep rendered Markdown intact; place one accessible link over each saved quote. */
export function FocusSelectionHighlights({ bodyRef, links, onNavigate }: {
  bodyRef: RefObject<HTMLDivElement | null>
  links: Link[]
  onNavigate: (id: string) => void
}) {
  const { t } = useCanvasLanguage()
  const [marks, setMarks] = useState<Mark[]>([])
  const pointer = useRef<{ x: number; y: number } | null>(null)
  useEffect(() => {
    const container = bodyRef.current
    const body = container?.querySelector<HTMLElement>('.markdown-content')
    if (!container || !body) return
    let frame = 0, alive = true
    const measure = () => {
      const bounds = container.getBoundingClientRect()
      setMarks(links.flatMap(link => {
        const range = resolveSelection(body, link.anchor)
        if (!range) return []
        const rects: Rect[] = []
        for (const rect of range.getClientRects()) {
          if (!rect.width || !rect.height) continue
          const next = { left: rect.left - bounds.left, top: rect.top - bounds.top, width: rect.width, height: rect.height }
          const line = rects.find(other => Math.abs(other.top - next.top) < 2 && Math.abs(other.height - next.height) < 3 &&
            next.left <= other.left + other.width + 1 && next.left + next.width >= other.left - 1)
          if (line) {
            const right = Math.max(line.left + line.width, next.left + next.width)
            line.left = Math.min(line.left, next.left); line.width = right - line.left
          } else rects.push(next)
        }
        const bodyBounds = body.getBoundingClientRect()
        const bodyBox = { left: bodyBounds.left - bounds.left, top: bodyBounds.top - bounds.top, width: bodyBounds.width, height: bodyBounds.height }
        return rects.length ? [{ ...link, rects, body, bodyBox }] : []
      }))
    }
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { if (alive) measure() }) }
    const resize = new ResizeObserver(schedule)
    resize.observe(body)
    const mutation = new MutationObserver(schedule)
    mutation.observe(body, { childList: true, subtree: true, characterData: true })
    container.addEventListener('scroll', schedule, true)
    window.addEventListener('resize', schedule)
    void document.fonts.ready.then(schedule)
    measure()
    return () => {
      alive = false; cancelAnimationFrame(frame); resize.disconnect(); mutation.disconnect()
      container.removeEventListener('scroll', schedule, true)
      window.removeEventListener('resize', schedule)
    }
  }, [bodyRef, links])

  return <div className="focus-selection-highlights">
    {marks.map(mark => <button key={mark.target} className="focus-selection-link" data-selection-target={mark.target}
      aria-label={t('Jump to child card for “{text}”', { text: mark.anchor.text })}
      title={t('Jump to child card for “{text}”', { text: mark.anchor.text })}
      onPointerDown={event => { pointer.current = { x: event.clientX, y: event.clientY } }}
      onClick={event => {
        // A drag selecting text must not turn into a navigation click.
        const start = pointer.current
        pointer.current = null
        if (event.detail && start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4) return
        window.getSelection()?.removeAllRanges()
        onNavigate(mark.target)
      }}>
      {mark.rects.map((rect, index) => <span key={index} className="selection-mark" aria-hidden="true" style={rect}>
        <SelectionMarkContent body={mark.body} layout={{ width: mark.bodyBox.width, left: mark.bodyBox.left - rect.left, top: mark.bodyBox.top - rect.top }} />
      </span>)}
    </button>)}
  </div>
}
