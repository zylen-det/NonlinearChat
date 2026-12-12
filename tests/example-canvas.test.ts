import assert from 'node:assert/strict'
import test from 'node:test'
import { exampleCanvasBlocks, exampleCanvasLayout } from '../shared/example-canvas.ts'
import { isCanvasSnapshot } from '../shared/canvas.ts'

test('example canvas is a valid snapshot with anchored child cards', () => {
  const blocks = exampleCanvasBlocks()
  assert.equal(blocks.length, 3)
  assert.ok(isCanvasSnapshot({ boardId: 'guest', revision: 0, blocks, layout: exampleCanvasLayout('guest') }))
  const [root, mentalModel, predictionError] = blocks
  assert.equal(mentalModel.parentId, root.id)
  assert.equal(predictionError.parentId, root.id)
  const rendered = root.content.replace(/\*\*/g, '')
  for (const child of [mentalModel, predictionError]) {
    assert.ok(child.selection)
    assert.equal(rendered.slice(child.selection.start, child.selection.end), child.selection.text)
  }
  assert.equal(mentalModel.selection?.text, '心智模型')
  assert.equal(predictionError.selection?.text, '預測誤差')
})
