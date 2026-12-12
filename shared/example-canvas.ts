import type { CanvasBlock } from './canvas.ts'
import type { CanvasLayout } from './layout.ts'
import type { SelectionAnchor } from '../src/core/selectionAnchor'

/**
 * The first-run example canvas: the same three cards as the promotion
 * video, so a new visitor immediately sees (and can touch) a branching
 * canvas before connecting an LLM or signing in.
 */
export const EXAMPLE_CANVAS_DISMISSED_KEY = 'infinity-example-canvas-dismissed'

const rootTitle = '解釋一下：想法怎麼變成理解？'
const rootContent = `想法變成理解，通常是把新資訊接上你既有的**心智模型**，再用例子檢查它站不站得住。

當結果和預期不同，差距就是**預測誤差**，它會逼你修正原本的理解。

所以學習不是背下答案，而是更新你腦中的模型。`

const mentalModelTitle = '等等，心智模型是什麼？'
const mentalModelContent = `心智模型是你腦中用來預測事情如何運作的簡化版本。

例如你以為「努力就會進步」，這就是一個心智模型。它會影響你怎麼解釋成功和失敗，也決定你下一步會怎麼做。

模型越準，越容易看出哪裡和現實對不上；模型越粗，驚訝就越多。`

const predictionErrorTitle = '那預測誤差呢？可以給一個例子嗎？'
const predictionErrorContent = `學騎腳踏車時，你會預測轉向和平衡的關係。摔倒的那一次，就是預測誤差出現的時刻。

大腦收到這個誤差訊號後，會調整你對平衡的模型。下一次再騎，你的身體就用更新過的模型來預測。

很多學習，都是靠這種一次次的修正累積起來的。`

/** Anchor offsets address rendered text, so Markdown syntax is stripped first. */
function anchorIn(content: string, text: string): SelectionAnchor {
  const rendered = content.replace(/\*\*/g, '')
  const start = rendered.indexOf(text)
  return {
    text,
    start,
    end: start + text.length,
    prefix: rendered.slice(Math.max(0, start - 32), start),
    suffix: rendered.slice(start + text.length, start + text.length + 32),
  }
}

export function exampleCanvasBlocks(): CanvasBlock[] {
  const block = (partial: Partial<CanvasBlock> & Pick<CanvasBlock, 'id' | 'title' | 'content'>): CanvasBlock => ({
    parentId: null,
    width: 'wide',
    terms: [],
    userTerms: [],
    status: 'ready',
    requestId: null,
    error: '',
    ...partial,
  })
  return [
    block({ id: 'example-root', title: rootTitle, content: rootContent }),
    block({
      id: 'example-mental-model',
      parentId: 'example-root',
      selection: anchorIn(rootContent, '心智模型'),
      title: mentalModelTitle,
      content: mentalModelContent,
    }),
    block({
      id: 'example-prediction-error',
      parentId: 'example-root',
      selection: anchorIn(rootContent, '預測誤差'),
      title: predictionErrorTitle,
      content: predictionErrorContent,
    }),
  ]
}

export function exampleCanvasLayout(boardId: string): CanvasLayout {
  return {
    boardId,
    cards: [
      { id: 'example-root', position: { x: 560, y: 80 }, width: 540, height: 380 },
      { id: 'example-mental-model', position: { x: 30, y: 470 }, width: 520, height: 360 },
      { id: 'example-prediction-error', position: { x: 900, y: 560 }, width: 520, height: 360 },
    ],
    viewport: { x: 200, y: 140, zoom: 0.72 },
  }
}
