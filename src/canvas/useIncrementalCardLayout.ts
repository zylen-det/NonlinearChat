import { useLayoutEffect, useRef, type RefObject } from 'react'
import { CARD_WIDTHS } from '../../shared/card-size'
import type { ExplainerNodeData } from '../core/types'
import { useCanvas } from './context'
import { nodeSize } from './store'
import { resizeCardLocally, stepCardRect, type CardRect } from './spatialLayout'

const sameRect = (a: CardRect, b: CardRect) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.width - b.width) + Math.abs(a.height - b.height) < .01

/** A single scheduler batches token updates, DOM measurement and geometry writes. */
export function useIncrementalCardLayout(id: string, data: ExplainerNodeData,
  cardRef: RefObject<HTMLDivElement | null>, contentRef: RefObject<HTMLDivElement | null>) {
  const canvas = useCanvas()
  const latest = useRef(data)
  const request = useRef<(() => void) | null>(null)
  const signature = `${data.width ?? ''}\n${data.text.trimEnd()}`
  const previous = useRef<string | null>(null)

  useLayoutEffect(() => { latest.current = data })
  useLayoutEffect(() => {
    let frame = 0, dirty = false, applying = false, disposed = false, lastTime = 0
    let target: CardRect | null = null
    const schedule = () => { if (!frame && !disposed) frame = requestAnimationFrame(tick) }
    const invalidate = () => { dirty = true; schedule() }
    const tick = (time: number) => {
      frame = 0
      const node = canvas.getNode(id), card = cardRef.current, content = contentRef.current
      if (!node || !card || !content || !latest.current.autoSize) { target = null; return }
      const current: CardRect = { ...node.position, ...nodeSize(node) }
      const obstacles = canvas.getNodes().filter(n => n.id !== id && !n.hidden).map(n => ({ ...n.position, ...nodeSize(n) }))
      if (dirty) {
        dirty = false
        const body = latest.current.text.replace(/^【.+?】\s*/, '').trim()
        // The placeholder already has its initial rectangle. Do not resize it
        // until the answer or its width metadata actually arrives.
        if (body || latest.current.width) {
          const measurement = document.createElement('div')
          measurement.style.cssText = card.style.cssText
          Object.assign(measurement.style, { position: 'absolute', left: '0', top: '0', height: 'auto',
            minHeight: '0', visibility: 'hidden', pointerEvents: 'none', contain: 'layout style', overflow: 'visible' })
          measurement.setAttribute('aria-hidden', 'true')
          const copy = content.cloneNode(true) as HTMLElement
          copy.removeAttribute('data-node-root')
          copy.classList.remove('is-loading')
          Object.assign(copy.style, { height: 'auto', overflow: 'visible', margin: '5px' })
          copy.querySelectorAll('.card-loading-status, .card-loading-skeleton, .card-loading-footer').forEach(el => el.remove())
          measurement.appendChild(copy)
          card.appendChild(measurement)
          try {
            const desiredWidth = CARD_WIDTHS[latest.current.width ?? 'standard']
            target = resizeCardLocally(current, desiredWidth, width => {
              measurement.style.width = `${width}px`
              return measurement.offsetHeight
            }, obstacles)
          } finally { measurement.remove() }
        }
      }
      if (!target) return
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
      const next = reduced ? target : stepCardRect(current, target, obstacles, lastTime ? Math.min(32, time - lastTime) : 16)
      lastTime = time
      if (!sameRect(current, next) || node.data.layoutPending) {
        applying = true
        canvas.setNodes(nodes => nodes.map(n => n.id === id ? { ...n, position: { x: next.x, y: next.y }, width: next.width, height: next.height,
          data: { ...n.data, w: next.width, h: next.height, layoutPending: false } } : n))
        applying = false
      }
      if (!sameRect(next, target) && !sameRect(next, current)) schedule()
      else lastTime = 0
    }
    request.current = invalidate
    const unsubscribe = canvas.subscribe((next, previous) => {
      if (applying || !latest.current.autoSize) return
      const before = previous.nodes.find(n => n.id === id), after = next.nodes.find(n => n.id === id)
      // Rebase a running animation when the user drags or resizes this card.
      if (before && after && (before.position !== after.position || before.width !== after.width || before.height !== after.height)) {
        target = null
        if (latest.current.status === 'loading') invalidate()
      }
      if (latest.current.status !== 'loading') return
      const others = new Map(previous.nodes.filter(n => n.id !== id).map(n => [n.id, n]))
      if (next.nodes.length !== previous.nodes.length || next.nodes.some(n => n.id !== id &&
        (others.get(n.id)?.position !== n.position || others.get(n.id)?.width !== n.width || others.get(n.id)?.height !== n.height))) invalidate()
    })
    // Intrinsic image/font/Markdown reflow is observed without watching the
    // animated outer rectangle, which would otherwise create a feedback loop.
    const observer = new ResizeObserver(() => {
      const node = canvas.getNode(id)
      if (latest.current.status === 'loading' && node && (!target || sameRect({ ...node.position, ...nodeSize(node) }, target))) invalidate()
    })
    const observe = () => {
      observer.disconnect()
      contentRef.current?.querySelectorAll('.card-title, .card-explanation').forEach(el => observer.observe(el))
    }
    observe()
    const mutation = new MutationObserver(observe)
    if (contentRef.current) mutation.observe(contentRef.current, { childList: true })
    return () => {
      disposed = true; request.current = null; cancelAnimationFrame(frame)
      unsubscribe(); observer.disconnect(); mutation.disconnect()
    }
  }, [canvas, id, cardRef, contentRef])

  useLayoutEffect(() => {
    const changed = previous.current !== null && signature !== previous.current
    const firstPending = previous.current === null && (data.status === 'loading' || data.layoutPending)
    previous.current = signature
    if (data.autoSize && (changed || firstPending)) request.current?.()
    // Completion status alone never triggers measurement, fitting or placement.
  }, [signature, data.autoSize, data.layoutPending, data.status])
}
