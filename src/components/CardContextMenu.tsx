import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ClipboardCopy, Copy, Pencil, Trash } from '@openai/apps-sdk-ui/components/Icon'
import { useCanvasLanguage } from '../i18n'
import { useSafeFloatingPosition } from './useSafeFloatingPosition'

export function CardContextMenu({ x, y, disabled, onClose, onEdit, onCopy, onDuplicate, onDelete }: {
  x: number; y: number; disabled: boolean; onClose: () => void
  onEdit: () => void; onCopy: () => Promise<void>; onDuplicate: () => Promise<void>; onDelete: () => Promise<void>
}) {
  const { t } = useCanvasLanguage()
  const ref = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useSafeFloatingPosition(ref, x, y)
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true })
    const outside = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) onClose() }
    document.addEventListener('pointerdown', outside, true)
    window.addEventListener('blur', onClose)
    return () => { document.removeEventListener('pointerdown', outside, true); window.removeEventListener('blur', onClose) }
  }, [onClose])
  const run = async (action: () => void | Promise<void>) => {
    if (busy) return
    setBusy(true); setError('')
    try { await action(); onClose() }
    catch (error) { setError(error instanceof Error ? error.message : String(error)); setBusy(false) }
  }
  return createPortal(<div ref={ref} role="menu" aria-label={t('Card actions')} className="selection-popover canvas-context-menu card-context-menu" onContextMenu={event => event.preventDefault()}
    onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); return }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
      event.preventDefault()
      const items = [...ref.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
      const index = items.indexOf(document.activeElement as HTMLButtonElement)
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
      items[next]?.focus()
    }}>
    <button role="menuitem" disabled={disabled || busy} onClick={() => { void run(onEdit) }}><Pencil aria-hidden="true" />{t('Edit card')}</button>
    <button role="menuitem" disabled={busy} onClick={() => { void run(onCopy) }}><ClipboardCopy aria-hidden="true" />{t('Copy text')}</button>
    <button role="menuitem" disabled={disabled || busy} onClick={() => { void run(onDuplicate) }}><Copy aria-hidden="true" />{t('Duplicate card')}</button>
    <button role="menuitem" className="card-menu-delete" disabled={disabled || busy} onClick={() => { void run(onDelete) }}><Trash aria-hidden="true" />{t('Delete card')}</button>
    {error && <p role="alert">{error}</p>}
  </div>, document.querySelector('.app')!)
}
