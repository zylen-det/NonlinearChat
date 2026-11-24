# Reusing the canvas UI

This repository is a local application and the source of reusable canvas UI.
It contains no remote storage client, account authorization, conversation bridge,
or platform bootstrap. Such implementations belong to the consuming application.

`App` accepts optional `behavior` callbacks and children, rendered inside its
canvas providers. `CanvasBehavior` contains only UI actions: create, edit, delete,
import, selected-text questions, generation, and cancellation. Defaults retain
the local browser persistence, streaming provider and model settings. A caller
can supply manual persistence or document updates without adding transport code
to this repository. Child controls use the same canvas store as the shared UI.

```tsx
import App from '@infinity-explainer/core/app'
import '@infinity-explainer/core/src/index.css'

root.render(<App />)
```

The package exposes source files. Consumers bundle TSX and CSS and deduplicate
React, React DOM, and CodeMirror state/view when combining separate checkouts.
Include `src/hybrid-markdown.d.ts` in a consumer TypeScript project for the editor
dependency declarations.

The local MCP tools persist file snapshots independently from browser storage.
They do not automatically synchronize the local browser app. Any transport or
service connecting them is implemented outside this repository.

## Repository boundary

- Keep local browser persistence, user-selected model providers, and shared canvas UI here.
- Keep Sites/plugin adapters, HTTP storage, host lifecycle and snapshot synchronization, authentication, pairing, conversation providers, polling, platform control behavior, deployment and submission materials in the consuming repository.
- Consumers depend on this package; this package never depends on private code.
- Reuse these components through UI props, callbacks and children instead of copying a second canvas UI. Callback types do not contain endpoints, credentials, account scopes or host protocols.
- Run `npm run check:public`, local tests and the build when changing this boundary. The inventory check complements source review; absence of private IDs alone does not make an adapter suitable for this repo.

## Interface language

`App` supports English, Traditional Chinese and Simplified Chinese. Its settings
page defaults to following browser languages and persists the local choice in
`infinity-canvas-language`, with live cross-tab updates. Document text and model
output are preserved.

Consumers can pass `language={{ preference, onPreferenceChange }}` to control the
interface using their own settings. `preference` is `auto`, `en`, `zh-Hant` or
`zh-Hans`. The public UI only invokes the callback; the consumer owns persistence
and synchronization. It does not overwrite the standalone language preference.
Child controls can import `useCanvasLanguage` from `src/i18n/index.tsx` to use the
same translations. No transport or integration bootstrap is part of this API.

## Optional canvas controls

Render `CanvasCornerControls` from `src/components/CanvasCornerControls.tsx`
as a child of `App` when the canvas needs a notice, a retry action, or an
expand action. The component supplies the canvas styles and icons. The
consumer supplies the labels, callbacks, and conditions for showing each action.

The shared canvas stylesheet uses optional `--canvas-inset-{edge}` CSS inputs
for its available area and falls back to the browser's safe-area insets.
Set these inputs when the canvas container reports insets of its own.
For split builds, load `src/canvas/cascade.css` from the canvas HTML entry
so component styles take precedence over base resets, regardless of chunk order.


## Incremental answer layout

All generation adapters share the same width hints: `compact` (280px), `standard`
(380px), and `wide` (520px). The progress callback accepts an optional second
argument, `onProgress(fullText, { width })`, as soon as width metadata is known.
The final result retains that width. Providers do not calculate dimensions or
positions.

Explain places a 380 × 240 pending card once with the sector search. The UI then
measures rendered Markdown at candidate widths and adjusts that card's current
rectangle within nearby free space, preserving a 40px margin and all other cards.
Growth prefers down/right at the current origin, borrowing space above/left when
blocked. Only insufficient local space constrains dimensions and enables native
scrolling. Frame-bounded geometry changes avoid completion-time placement or
camera fitting. A completed persisted rectangle is restored without resizing.
Consumers supplying manual document updates should merge width and text into the
existing node, retaining its geometry and `autoSize` state; a new ready card without
saved geometry can set `autoSize: true, layoutPending: true` to request one local
update. Manual resize sets `autoSize: false`.
