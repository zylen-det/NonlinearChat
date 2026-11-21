type CanvasCornerAction = {
  label: string
  onClick: () => void
}

type CanvasCornerControlsProps = {
  notice?: { message: string; role: 'alert' | 'status' }
  retry?: CanvasCornerAction
  expand?: CanvasCornerAction
}

export function CanvasCornerControls({ notice, retry, expand }: CanvasCornerControlsProps) {
  if (!notice && !retry && !expand) return null

  return <div className="canvas-corner-controls">
    {notice && <div className="canvas-corner-notice" role={notice.role}>{notice.message}</div>}
    {retry && <button type="button" aria-label={retry.label} title={retry.label} onClick={retry.onClick}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 7v5h-5M4 17v-5h5M6 7a7 7 0 0 1 12-1l2 3M4 17l2 3a7 7 0 0 0 12-1" />
      </svg>
    </button>}
    {expand && <button type="button" aria-label={expand.label} title={expand.label} onClick={expand.onClick}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M15 3h6v6M21 3l-7 7M9 21H3v-6M3 21l7-7" />
      </svg>
    </button>}
  </div>
}
