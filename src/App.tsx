import { CanvasLanguageProvider, useCanvasLanguage, type CanvasLanguage } from './i18n'
import { Button } from '@openai/apps-sdk-ui/components/Button'
import { DotsHorizontalMoreMenu, Download, FileUpload, Plus, Settings, Trash } from '@openai/apps-sdk-ui/components/Icon'
import { CardActionsContext } from './components/CardActionsContext'
import { CanvasControls } from './components/CanvasControls'
import { CanvasGettingStarted } from './components/CanvasGettingStarted'
import { useSafeFloatingPosition } from './components/useSafeFloatingPosition'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Canvas, Background, CanvasProvider } from './canvas/Canvas'
import { useCanvas } from './canvas/context'
import { nodeSize, type Node as CanvasNode, type Edge as CanvasEdge } from './canvas/store'
import { nearestEdgeAnchor, placePendingCard } from './canvas/spatialLayout'
import { CARD_WIDTHS } from '../shared/card-size'

import ExplainerNode, { FocusCard } from './components/ExplainerNode'
import AnimatedEdge from './components/AnimatedEdge'
import { SelectionPopover, type CardSelection } from './components/SelectionPopover'
import { createId } from './core/createId'
import { SettingsPage } from './components/SettingsPage'
import { loadAppearance, type Appearance } from './services/Appearance'
import { PersistenceService } from './services/PersistenceService'
import { createSeedNode } from './core/seed'
import { llmService } from './core/services'
import type { LLMConfig } from './core/types'
import { CanvasBehaviorContext, useCanvasBehavior, type CanvasBehavior } from './canvas/behavior'
import { useReadingMode } from './reading/context'
import { ReadingModeProvider, ReadingOverlay } from './reading/ReadingMode'
import { useDraftState } from './canvas/drafts'
import { DraftProvider } from './canvas/DraftProvider'

const nodeTypes = { explainer: ExplainerNode }
const edgeTypes = { animatedEdge: AnimatedEdge }

/** Card data and camera state live in the shared canvas store. */
function InnerApp({ children, focusId, onOpenReadMode, onCloseReadMode }: {
  children?: ReactNode
  focusId: string | null
  onOpenReadMode: (id: string) => void
  onCloseReadMode: () => void
}) {
  const { t } = useCanvasLanguage()
  const behavior = useCanvasBehavior()
  const localPersistence = behavior.persistence !== 'manual'
  const modelSettings = behavior.modelSettings !== false
  const canvas = useCanvas()
  const reading = useReadingMode()
  const { dirty } = useDraftState()
  useEffect(() => { behavior.onUnsavedChangesChange?.(dirty) }, [dirty, behavior])
  useEffect(() => {
    if (!dirty) return
    const confirmClose = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', confirmClose)
    return () => window.removeEventListener('beforeunload', confirmClose)
  }, [dirty])
  const [showConfig, setShowConfig] = useState(false)
  const [showGuide, setGuideVisible] = useState(() => localStorage.getItem('infinity-canvas-guide-dismissed') !== 'true')
  const [guideRequested, setGuideRequested] = useState(false)
  const setShowGuide = (visible: boolean) => {
    setGuideVisible(visible)
    localStorage.setItem('infinity-canvas-guide-dismissed', String(!visible))
  }
  const [settingsSection, setSettingsSection] = useState<'model' | undefined>()
  const [appearance, setAppearance] = useState(loadAppearance)
  const light = appearance.theme === 'light'
  const [connectionsVisible, setConnectionsVisible] = useState(true)
  const [llmConfig, setLlmConfig] = useState<LLMConfig>(() => llmService.getConfig())

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = light ? 'light' : 'dark'
    document.documentElement.style.colorScheme = light ? 'light' : 'dark'
    if (appearance.canvas) document.documentElement.style.setProperty('--canvas-page-background', appearance.canvas)
    else document.documentElement.style.removeProperty('--canvas-page-background')
  }, [light, appearance.canvas])

  // Keep local canvas tabs in sync with changes to saved appearance preferences.
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === 'infinity-appearance' || event.key === 'infinity-theme' || event.key === null) setAppearance(loadAppearance())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  const handleAppearanceChange = (next: Appearance) => {
    setAppearance(next)
    localStorage.setItem('infinity-appearance', JSON.stringify(next))
    localStorage.setItem('infinity-theme', next.theme)
  }
  const appearanceStyle = {
    '--bg': appearance.canvas, '--card': appearance.card, '--text': appearance.text,
    ...(appearance.text ? { '--color-text': appearance.text, '--secondary': appearance.text, '--muted': appearance.text } : {}),
  } as CSSProperties

  // ── Initialize from persistence or seed ──
  const [initial] = useState(() => {
    const restored = localPersistence ? PersistenceService.tryRestore() : null
    const nodes = (restored?.nodes ?? []) as CanvasNode[]
    if (localPersistence && !restored) nodes.push(createSeedNode() as unknown as CanvasNode)
    return { nodes, edges: (restored?.edges ?? []) as CanvasEdge[], viewport: restored?.viewport }
  })

  // Auto-save & force render tracking
  const [, forceRender] = useState(0)

  useEffect(() => {
    if (!localPersistence) return
    const save = () => {
      PersistenceService.save(
        canvas.getNodes(),
        canvas.getEdges(),
        canvas.getViewport(),
      )
    }
    const interval = setInterval(save, 500)
    return () => {
      clearInterval(interval)
      save()
    }
  }, [canvas, localPersistence])

  // ── Import / Export ──
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [actionError, setActionError] = useState('')
  useEffect(() => {
    if (!actionError) return
    const timer = setTimeout(() => setActionError(''), 5000)
    return () => clearTimeout(timer)
  }, [actionError])
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null)
  const contextMenuRef = useRef<HTMLDivElement>(null)
  const canvasMenuRef = useRef<HTMLDetailsElement>(null)
  useSafeFloatingPosition(contextMenuRef, contextMenu?.x, contextMenu?.y)

  useEffect(() => {
    const close = () => { canvasMenuRef.current?.removeAttribute('open') }
    const outside = (event: PointerEvent) => {
      if (canvasMenuRef.current?.open && !canvasMenuRef.current.contains(event.target as Node)) close()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !canvasMenuRef.current?.open) return
      event.preventDefault()
      close()
      canvasMenuRef.current.querySelector('summary')?.focus()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', escape)
    window.addEventListener('blur', close)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', escape)
      window.removeEventListener('blur', close)
    }
  }, [])

  useEffect(() => {
    if (!contextMenu) return
    contextMenuRef.current?.querySelector('button')?.focus()
    const close = (event: PointerEvent) => {
      if (!contextMenuRef.current?.contains(event.target as HTMLElement)) setContextMenu(null)
    }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setContextMenu(null) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape) }
  }, [contextMenu])

  const handleAddCard = useCallback((point?: { x: number; y: number }, selection?: CardSelection) => {
    const width = CARD_WIDTHS.standard, height = 240
    const nodes = canvas.getNodes()
    const source = selection ? canvas.getNode(selection.nodeId) : undefined
    if (selection && !source) return
    const obstacles = nodes.filter(n => !n.hidden).map(n => ({ ...n.position, ...nodeSize(n) }))
    let rect: { x: number; y: number; width: number; height: number }
    if (source && selection) {
      const sourceRect = { ...source.position, ...nodeSize(source) }
      const flowPos = canvas.screenToCanvasPosition({ x: selection.x, y: selection.y })
      const anchor = nearestEdgeAnchor(sourceRect, flowPos)
      rect = placePendingCard(sourceRect, anchor.angle, obstacles, width, height, anchor)
    } else if (point) {
      const clicked = canvas.screenToCanvasPosition(point)
      rect = { x: clicked.x, y: clicked.y, width, height }
    } else {
      const surface = document.querySelector('.canvas-surface')!.getBoundingClientRect()
      const center = canvas.screenToCanvasPosition({ x: surface.left + surface.width / 2, y: surface.top + surface.height / 2 })
      rect = placePendingCard({ x: center.x, y: center.y, width: 0, height: 0 }, 0, obstacles, width, height)
    }
    const position = { x: rect.x, y: rect.y }
    const id = createId()
    canvas.setNodes(current => [...current.map(node => ({ ...node, selected: false })), {
      id, type: 'explainer', position, width, height, selected: true,
      data: { parentId: source?.id ?? null, autoSize: true, layoutPending: true, text: '', terms: [], userTerms: [], status: 'idle', errorMessage: '', w: width, h: height },
    }])
    if (source && selection) canvas.setEdges(current => [...current, {
      id: createId(), source: source.id, target: id, sourceHandle: 's', targetHandle: 't', type: 'animatedEdge',
      data: { selection: selection.selection, startAnchorX: 1, startAnchorY: 0.5, endAnchorX: 0, endAnchorY: 0.5 },
    }])
    setContextMenu(null)
    if (behavior.onCreateCard) void behavior.onCreateCard(id, source?.id ?? null, selection?.selection).catch(error => {
      canvas.setNodes(current => current.filter(node => node.id !== id))
      canvas.setEdges(current => current.filter(edge => edge.target !== id))
      setActionError(error instanceof Error ? error.message : String(error))
    })
    // Bring cards placed beyond the current viewport into view, then focus the card itself.
    requestAnimationFrame(() => {
      if (reading.activeId) reading.enter(id)
      else if (!point || source) void canvas.fitView({ nodes: [{ id }], padding: 0.4, maxZoom: Math.min(1, canvas.getZoom()),
        duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200 })
      document.querySelector<HTMLElement>(`[data-node-id="${id}"]`)?.focus({ preventScroll: true })
    })
  }, [canvas, behavior, reading])

  const handleExport = useCallback(async () => {
    const blob = PersistenceService.exportToBlob(
      canvas.getNodes(),
      canvas.getEdges(),
      canvas.getViewport(),
    )
    const filename = `infinity-explainer-${Date.now()}.json`
    if (behavior.onExport) {
      try { setActionError(''); await behavior.onExport(blob, filename) }
      catch (error) { setActionError(error instanceof Error ? error.message : String(error)) }
      return
    }
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }, [canvas, behavior])

  const handleImport = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = async () => {
      if (behavior.onImport) {
        try {
          setActionError('')
          const imported = await behavior.onImport(reader.result as string)
          if (imported.viewport) await canvas.setViewport(imported.viewport)
        } catch (error) { setActionError(error instanceof Error ? error.message : String(error)) }
        return
      }
      const data = PersistenceService.importFromString(reader.result as string)
      if (data) {
        canvas.setNodes(data.nodes as CanvasNode[])
        canvas.setEdges(data.edges as CanvasEdge[])
        if (data.viewport) {
          canvas.setViewport(data.viewport)
        }
        PersistenceService.save(data.nodes, data.edges, data.viewport)
        forceRender((n) => n + 1)
      }
    }
    reader.onerror = () => setActionError(t("無法讀取畫布檔案，請重新選擇。"))
    reader.readAsText(file)
    e.target.value = ''
  }, [canvas, behavior, t])

  const handleClear = useCallback(() => {
    PersistenceService.clear()
    window.location.reload()
  }, [])

  // ── LLM config ──
  const handleSaveConfig = useCallback((cfg: LLMConfig) => {
    llmService.configure(cfg)
    setLlmConfig(cfg)
  }, [])

  return (
    <div className={`app${light ? ' light' : ''}${reading.activeId ? ' reading-mode' : ''}`} style={appearanceStyle}
      onKeyDown={e => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing || e.key.toLowerCase() !== 'z') return
        const target = e.target as HTMLElement
        if (target.closest('input, textarea, button, a, [contenteditable], [role="dialog"]')) return
        e.preventDefault()
        e.stopPropagation()
        const card = target.closest('[data-node-id], .canvas__node')
        reading.enter(card?.getAttribute('data-node-id') ?? card?.getAttribute('data-id') ?? undefined)
      }}>
      <div className="canvas-surface">
        <Canvas
          defaultNodes={initial.nodes}
          defaultEdges={initial.edges}
          defaultViewport={initial.viewport}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          zoomOnScroll={!reading.activeId}
          zoomOnPinch={!reading.activeId}
          onMoveEnd={(event) => { if (event && reading.activeId) reading.snap() }}
          onPaneContextMenu={event => { event.preventDefault(); setContextMenu({ x: event.clientX, y: event.clientY }) }}
          onMoveStart={() => setContextMenu(null)}
          deleteKeyCode={['Backspace', 'Delete']}
          onDelete={!behavior.onDelete ? ({ edges }) => {
            const detached = new Set(edges.map(edge => edge.target))
            canvas.setNodes(nodes => nodes.map(node => detached.has(node.id)
              ? { ...node, data: { ...node.data, parentId: null } } : node))
          } : undefined}
          onBeforeDelete={behavior.onDelete ? async ({ nodes, edges }) => {
            try {
              if (nodes.length || edges.length) await behavior.onDelete!(nodes.map(node => node.id), edges.map(edge => edge.target))
            } catch (error) { setActionError(error instanceof Error ? error.message : String(error)) }
            return false
          } : undefined}
          edgesVisible={connectionsVisible}
          nodesDraggable={true}
        >
          <Background />
        </Canvas>
      </div>

      <CanvasControls onAddCard={() => handleAddCard()} readingMode={!!reading.activeId}
        onReadingModeChange={() => reading.activeId ? reading.exit() : reading.enter()}
        onReadMode={() => {
          const all = canvas.getNodes()
          const next = reading.activeId ?? all.find(node => node.selected)?.id ?? all[0]?.id
          if (next) onOpenReadMode(next)
        }}
        connectionsVisible={connectionsVisible}
        onConnectionsChange={() => setConnectionsVisible(value => !value)} />
      {focusId && <FocusCard initialId={focusId} onClose={onCloseReadMode} />}
      <ReadingOverlay />
      {(behavior.setupHintVisible !== false || guideRequested) && <CanvasGettingStarted needsModel={modelSettings && llmConfig.provider === 'disabled'}
        expanded={showGuide} onExpandedChange={setShowGuide}
        onConfigure={() => { setSettingsSection('model'); setShowConfig(true) }}
        alternative={behavior.onboardingAlternative} />}
      <SelectionPopover onAddCard={selection => handleAddCard(undefined, selection)}
        onModelRequired={modelSettings && llmConfig.provider === 'disabled' ? () => { setGuideRequested(true); setShowGuide(true) } : undefined} />
      {contextMenu && <div ref={contextMenuRef} role="menu" aria-label={t("Canvas actions")} className="selection-popover canvas-context-menu">
        <button role="menuitem" onClick={() => handleAddCard(contextMenu)}><Plus aria-hidden="true" />{t("Add card")}</button>
      </div>}
      {children}

      <details ref={canvasMenuRef} className="canvas-menu" onToggle={event => { if (event.currentTarget.open) setShowGuide(false) }}>
        <summary aria-label={t("Canvas menu")} title={t("Canvas menu")}><DotsHorizontalMoreMenu /></summary>
        <div className="canvas-menu-panel">
          <Button color="secondary" variant="ghost" block onClick={() => fileInputRef.current?.click()}>
            <span className="menu-item-content"><FileUpload /><span>{t("匯入畫布")}</span></span>
          </Button>
          <input ref={fileInputRef} type="file" accept=".json" onChange={handleImport} hidden />
          <Button color="secondary" variant="ghost" block onClick={handleExport}>
            <span className="menu-item-content"><Download /><span>{t("匯出畫布")}</span></span>
          </Button>
          <Button color="secondary" variant="ghost" block onClick={event => {
            event.currentTarget.closest('details')?.removeAttribute('open')
            setSettingsSection(undefined)
            setShowConfig(true)
          }}><span className="menu-item-content"><Settings /><span>{t("設定")}</span></span></Button>
          <Button color="secondary" variant="ghost" block onClick={event => {
            event.currentTarget.closest('details')?.removeAttribute('open')
            setGuideRequested(true)
            setShowGuide(true)
          }}><span className="menu-item-content">
            {modelSettings && llmConfig.provider === 'disabled' && behavior.setupHintVisible !== false && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v6" /><circle cx="12" cy="17" r=".9" fill="currentColor" stroke="none" /></svg>}
            <span>{t(modelSettings && llmConfig.provider === 'disabled' && behavior.setupHintVisible !== false ? 'LLM not configured' : 'Canvas guide')}</span>
          </span></Button>
          {localPersistence && <>
          <div className="menu-divider" />
          <Button color="danger" variant="ghost" block onClick={handleClear}>
            <span className="menu-item-content"><Trash /><span>{t("清除畫布並重新開始")}</span></span>
          </Button>
          </>}
        </div>
      </details>
      {actionError && <button className="feedback-toast" role="alert" onClick={() => setActionError('')}>{actionError}</button>}

      {showConfig && (
        <SettingsPage appearance={appearance} onAppearanceChange={handleAppearanceChange}
          initialSection={settingsSection}
          config={modelSettings ? llmConfig : undefined} onSaveConfig={handleSaveConfig} onClose={() => setShowConfig(false)} />
      )}
    </div>
  )
}

function App({ behavior = {}, children, language }: { behavior?: CanvasBehavior; children?: ReactNode; language?: CanvasLanguage }) {
  const [target, setTarget] = useState<HTMLDivElement | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)
  return (
    <CanvasLanguageProvider language={language}>
    <CanvasBehaviorContext value={behavior}>
    <CardActionsContext value={{ target, setTarget, openReadMode: setFocusId }}>
    <DraftProvider>
    <CanvasProvider>
      <ReadingModeProvider><InnerApp focusId={focusId} onOpenReadMode={setFocusId} onCloseReadMode={() => setFocusId(null)}>{children}</InnerApp></ReadingModeProvider>
    </CanvasProvider>
    </DraftProvider>
    </CardActionsContext>
    </CanvasBehaviorContext>
    </CanvasLanguageProvider>
  )
}

export default App
