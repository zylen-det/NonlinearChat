import { McpServer, ResourceTemplate } from '@modelcontextprotocol/server'
import { z } from 'zod'
import type { CanvasSnapshot } from '../shared/canvas.ts'
import type { CanvasRepository } from './canvas-store.ts'

export const UI_URI = 'ui://infinity-explainer/canvas.html'
const id = z.string().min(1).max(100).regex(/^[a-zA-Z0-9_-]+$/)
const boardId = z.string().uuid()
const parentId = id.nullable()
const title = z.string().trim().min(1).max(300)
const annotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
const selection = z.object({
  text: z.string().min(1).max(40000).describe('Exact visible text in the parent card to link from. Any meaningful phrase, heading, chapter label, question or term; need not be in terms or match the child title.'),
  start: z.number().int().nonnegative().describe('Zero-based UTF-16 offset in the parent card rendered body text (Markdown syntax excluded; include any displayed title in that body). Text/context matching recovers approximate offsets.'),
  end: z.number().int().nonnegative().describe('Exclusive end offset; must equal start + text.length in UTF-16 code units.'),
  prefix: z.string().max(32).describe('Up to 32 visible characters immediately before the chosen occurrence; use empty string if unavailable.'),
  suffix: z.string().max(32).describe('Up to 32 visible characters immediately after the chosen occurrence; use empty string if unavailable.'),
}).refine(s => s.end === s.start + s.text.length).optional().describe('Optional source-text anchor stored on the child card. Clicking the marked parent text navigates to this child. Choose anchors freely to suit the explanation; preserve supplied UI anchors exactly.')

export const canvasEditingInstructions = 'Act on canvas requests using tools, including creating linked cards and deleting cards; do not only describe the steps in chat. Use write_block with a new id, the source card as parentId, and selection to link any source phrase to a new child card. Choose text anchors and card structure freely for definitions, chapter navigation, outlines, examples, comparisons or other useful relationships; anchors are not restricted to terms or UI-selected text. Choose width for each generated card: compact (280px), standard (380px), or wide (520px). The UI grows the current rectangle incrementally within local free space, without moving other cards or rerunning placement on completion. Write the parent before its children. Read the canvas when existing IDs or source text are unknown. Use delete_blocks for requested card deletion or connection removal. Preserve unrelated cards, and do not reopen the canvas after data-only edits.'
const cardWidth = z.enum(['compact', 'standard', 'wide']).describe('Choose before layout: compact=280px for brief text, standard=380px for prose, wide=520px for tables or code. The UI incrementally fits content within local free space, scrolling only when constrained.')
const blockSchema = z.object({ id, parentId, width: cardWidth.optional(), title: z.string().max(300), content: z.string().max(40000),
  terms: z.array(z.string().max(200)).max(80), userTerms: z.array(z.string().max(200)).max(80).optional(),
  text: z.string().max(41000).optional(), status: z.enum(['pending', 'ready', 'error']),
  requestId: id.nullable(), error: z.string().max(500), selection })
const layoutSchema = z.object({
  boardId,
  cards: z.array(z.object({ id, position: z.object({ x: z.number().finite(), y: z.number().finite() }),
    width: z.number().finite().positive(), height: z.number().finite().positive() })).max(500),
  viewport: z.object({ x: z.number().finite(), y: z.number().finite(), zoom: z.number().min(0.1).max(4) }),
})
const canvasOutput = z.object({
  boardId, revision: z.number().int().nonnegative(),
  blocks: z.array(z.object({ id, parentId, width: cardWidth.optional(), title: z.string(), content: z.string(), terms: z.array(z.string()),
    userTerms: z.array(z.string()).optional(), text: z.string().optional(),
    status: z.enum(['pending', 'ready', 'error']), requestId: id.nullable(), error: z.string(), selection })),
})

function result(board: CanvasSnapshot) {
  const { layout, boardId, revision, blocks } = board
  return {
    structuredContent: { boardId, revision, blocks },
    ...(layout ? { _meta: { canvasLayout: layout } } : {}),
    content: [{ type: 'text' as const, text: `Canvas ${board.boardId}, revision ${board.revision}: ${board.blocks.length} blocks. Complete block content is in structuredContent.` }],
  }
}

export type McpPresentation = {
  /** Use the transport's SDK constructor when the core is linked from another checkout. */
  serverClass?: typeof McpServer
  instructions?: string
  renderMeta?: Record<string, unknown>
  resourceMeta?: Record<string, unknown>
}

export function createMcpServer(store: CanvasRepository, widgetHtml?: string, widgetUri = UI_URI, presentation: McpPresentation = {}) {
  const ui = { resourceUri: widgetUri }
  const version = widgetUri.match(/canvas-([a-f0-9]+)\.html$/)?.[1] ?? ''
  const server = new (presentation.serverClass ?? McpServer)({ name: 'infinity-explainer', version }, {
    instructions: (presentation.instructions ?? 'Infinity Explainer arranges answers into connected text blocks. Use open_canvas once to start or when the user explicitly asks to reopen a canvas. For follow-ups, update the reserved block with write_block; do not call open_canvas to refresh or render the answer. Generate answers yourself using the current conversation and available tools, then write_block with the complete answer and terms that appear in it. For follow-up requests preserve the supplied boardId, id, parentId and requestId exactly. Do not call another language-model service. Keep any accompanying chat acknowledgement short; do not duplicate the full answer.') + ' ' + canvasEditingInstructions,
  })

  const resource = (uri: string) => ({
    contents: [{ uri, mimeType: 'text/html;profile=mcp-app', text: widgetHtml ?? '',
      _meta: {
        ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] } },
        ...presentation.resourceMeta,
      } }],
  })
  if (widgetHtml !== undefined) {
  server.registerResource('canvas', widgetUri, { mimeType: 'text/html;profile=mcp-app' }, async () => resource(widgetUri))
  // Resolve cached references within this app without encoding releases in names.
  server.registerResource('canvas-reference', new ResourceTemplate('ui://infinity-explainer/{resource}', { list: undefined }),
    { mimeType: 'text/html;profile=mcp-app' }, async uri => resource(uri.toString()))
  }

  server.registerTool('open_canvas', {
    title: 'Open explanation canvas',
    description: 'Open a new canvas, or resume an existing canvas by boardId. Then generate an answer and call write_block to add the first block.',
    inputSchema: z.object({ boardId: boardId.optional() }), outputSchema: canvasOutput,
    annotations: { ...annotations, idempotentHint: false }, _meta: widgetHtml === undefined ? undefined : { ui, ...presentation.renderMeta },
  }, async args => result(await (args.boardId ? store.read(args.boardId) : store.create())))

  server.registerTool('write_block', {
    title: 'Write an explanation block',
    description: 'Create or rewrite a card with complete Markdown content. To link source text to a new card, read_canvas if needed, choose a new id, set parentId to the source card id, and supply selection identifying visible text in that parent. Clicking this marked text navigates to the child. You may choose anchors proactively: terms, chapter labels, outline entries, sentences, questions or any useful text. Use them for definitions, chapter navigation, examples, comparisons and other structures as appropriate; the child title need not equal selection.text. The source need not be in terms or selected through the UI. Write a parent before adding its children. Example: parent title "" and content "Explore: Setup | Examples"; child {id:"setup",parentId:"overview",title:"Getting started",content:"Chapter details...",terms:[],selection:{text:"Setup",start:9,end:14,prefix:"Explore: ",suffix:" | Examples"}} with the actual boardId. Offsets address rendered body text, not raw Markdown; exact text and nearby context help resolve repeated occurrences or approximate offsets. Omit selection for a general card-to-card relationship; parentId:null creates a root. terms marks phrases in THIS card content for further exploration; it does not select the incoming link. For a UI follow-up preserve the exact boardId, id, parentId, requestId and selection, filling the reserved card rather than creating another. For ordinary new cards omit requestId. To rewrite a completed card, identify it with read_canvas, keep its id and parentId, and omit requestId; never ask the user for an internal requestId. An existing ID replaces saved title, content and terms without retaining prior content; an omitted selection retains the existing anchor. A card has one parent and this operation cannot reparent it or connect two existing cards. Data-only update: do not call open_canvas after writing.',
    inputSchema: z.object({ boardId, id, parentId, width: cardWidth.optional(), title: z.string().trim().max(300), content: z.string().max(40000),
      terms: z.array(z.string().min(1).max(200)).max(80), selection, requestId: id.optional() }),
    outputSchema: canvasOutput, annotations: { ...annotations, destructiveHint: true }, _meta: { ui: { visibility: ['app', 'model'] } },
  }, async args => result(await store.write(args.boardId, {
    id: args.id, parentId: args.parentId, title: args.title, content: args.content, width: args.width, selection: args.selection,
    terms: [...new Set(args.terms)].filter(term => args.content.includes(term)),
  }, args.requestId)))

  server.registerTool('read_canvas', {
    title: 'Read explanation canvas', description: 'Read the latest canvas snapshot, including full card content, real card IDs, parentId relationships, text anchors (selection), terms and pending requests. Use this to identify cards before editing/deleting, choose source text for linked cards, or enumerate descendants when a requested deletion includes a whole branch. Read data from structuredContent; do not guess existing IDs.',
    inputSchema: z.object({ boardId }), outputSchema: canvasOutput, annotations: { ...annotations, readOnlyHint: true },
    _meta: { ui: { visibility: ['app', 'model'] } },
  }, async args => result(await store.read(args.boardId)))

  server.registerTool('prepare_block', {
    title: 'Prepare explanation block', description: 'Reserve a pending block before asking the agent to fill it.',
    inputSchema: z.object({ boardId, id, parentId, title, selection, requestId: id }), outputSchema: canvasOutput, annotations,
    _meta: { ui: { visibility: widgetHtml === undefined ? ['app', 'model'] : ['app'] } },
  }, async args => result(await store.prepare(args.boardId, args.id, args.parentId, args.title, args.requestId, args.selection)))

  server.registerTool('save_layout', {
    title: 'Save canvas layout', description: 'Save card positions, dimensions and viewport for this canvas without opening a widget or changing answers.',
    inputSchema: z.object({ boardId, layout: layoutSchema }), outputSchema: z.object({ boardId, revision: z.number().int().nonnegative() }), annotations, _meta: { ui: { visibility: widgetHtml === undefined ? ['app', 'model'] : ['app'] } },
  }, async args => {
    const board = await store.saveLayout(args.boardId, args.layout)
    return { structuredContent: { boardId: board.boardId, revision: board.revision },
      content: [{ type: 'text' as const, text: 'Canvas layout saved.' }] }
  })

  server.registerTool('cancel_block', {
    title: 'Stop waiting for block', description: 'Mark a pending block as failed. Does not cancel the agent generation.',
    inputSchema: z.object({ boardId, id, requestId: id, error: z.string().min(1).max(500) }), outputSchema: canvasOutput, annotations,
    _meta: { ui: { visibility: widgetHtml === undefined ? ['app', 'model'] : ['app'] } },
  }, async args => result(await store.cancel(args.boardId, args.id, args.requestId, args.error)))

  server.registerTool('import_canvas', {
    title: 'Import canvas', description: 'Replace the current canvas with a user-selected JSON file.',
    inputSchema: z.object({ boardId, revision: z.number().int().nonnegative(), blocks: z.array(blockSchema).max(500), layout: layoutSchema }),
    outputSchema: canvasOutput, annotations: { ...annotations, destructiveHint: true }, _meta: { ui: { visibility: widgetHtml === undefined ? ['app', 'model'] : ['app'] } },
  }, async args => result(await store.replace(args.boardId, args.revision, args.blocks, args.layout)))

  server.registerTool('delete_blocks', {
    title: 'Delete cards or detach connections', description: 'Delete requested cards or remove parent connections in the current canvas. Use read_canvas first when IDs or relationships are unknown. ids deletes exactly those cards and their connections; deletion is NOT recursive. Surviving direct children become roots and lose their incoming text anchors; deeper relationships remain intact. To delete a whole branch, enumerate its descendants and include every intended card ID in ids. detachIds retains those cards and their content but removes their incoming parent connection and selection anchor; use ids:[] for connection-only removal. Example: {boardId,ids:["obsolete-card"]}; unlink only: {boardId,ids:[],detachIds:["child-card"]}. Preserve unrelated cards. This changes saved data without retaining deleted content; export first if a copy is needed. Returns the updated canvas, including an empty canvas if all cards were deleted. Does not delete the canvas from the account library. Do not reopen the canvas after this data-only update.',
    inputSchema: z.object({ boardId, ids: z.array(id).max(500).describe('Exact card IDs to delete. Empty array when only removing connections.'), detachIds: z.array(id).max(500).default([]).describe('IDs of cards to retain as roots, removing their incoming connection and text anchor.') }), outputSchema: canvasOutput,
    annotations: { ...annotations, destructiveHint: true }, _meta: { ui: { visibility: ['app', 'model'] } },
  }, async args => result(await store.remove(args.boardId, args.ids, args.detachIds)))
  return server
}
