import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nearestEdgeAnchor, placePendingCard, rectIsClear, resizeCardLocally, stepCardRect, type CardRect } from '../src/canvas/spatialLayout.ts'

const current = { x: 0, y: 0, width: 380, height: 240 }

test('pending cards use sector placement immediately, including source and sibling margins', () => {
  const siblings = [{ x: 420, y: 0, width: 380, height: 240 }]
  const obstacles = [current, ...siblings]
  const pending = placePendingCard(current, 0, obstacles)
  assert.ok(rectIsClear(pending, obstacles))
  assert.equal(pending.width, 380)
  assert.equal(pending.height, 240)
})

test('open space grows down and right with no position change and one natural-height measurement', () => {
  let measurements = 0
  assert.deepEqual(resizeCardLocally(current, 520, () => { measurements++; return 600 }, []), { ...current, width: 520, height: 600 })
  assert.equal(measurements, 1)
})

test('a lower neighbour redirects growth upward with only the necessary displacement', () => {
  const obstacles = [{ x: -1000, y: 400, width: 2400, height: 200 }]
  assert.deepEqual(resizeCardLocally(current, 380, () => 600, obstacles), { ...current, y: -240, height: 600 })
})

test('a right neighbour redirects width growth leftward', () => {
  const obstacles = [{ x: 420, y: -1000, width: 200, height: 2400 }]
  assert.deepEqual(resizeCardLocally(current, 520, () => 300, obstacles), { x: -140, y: 0, width: 520, height: 300 })
})

test('a boxed card caps dimensions only at the actual local free-space boundaries', () => {
  const card = { x: 0, y: 0, width: 280, height: 240 }
  const obstacles = [{ x: -140, y: -1000, width: 100, height: 2000 },
    { x: 340, y: -1000, width: 100, height: 2000 },
    { x: -1000, y: -140, width: 2000, height: 100 },
    { x: -1000, y: 280, width: 2000, height: 100 }]
  const before = structuredClone(obstacles)
  assert.deepEqual(resizeCardLocally(card, 520, () => 900, obstacles), { x: 0, y: 0, width: 300, height: 240 })
  assert.deepEqual(obstacles, before)
})

test('diagonal space can be used without moving any other card', () => {
  const card = { x: 0, y: 0, width: 280, height: 240 }
  const obstacles = [{ x: 300, y: 300, width: 100, height: 100 }]
  const target = resizeCardLocally(card, 520, () => 600, obstacles)
  assert.deepEqual(target, { x: -260, y: 0, width: 520, height: 600 })
  let rect = card
  for (let frame = 0; frame < 120; frame++) {
    const next = stepCardRect(rect, target, obstacles, 16)
    assert.ok(rectIsClear(next, obstacles), `collision at animation frame ${frame}`)
    assert.ok(Math.abs(next.x - rect.x) <= 48.01)
    assert.ok(Math.abs(next.y - rect.y) <= 48.01)
    rect = next
  }
  assert.deepEqual(rect, target)
})

test('nearestEdgeAnchor picks the closest edge and places vertical children at CARD_MARGIN without width inflation', () => {
  const wide = { x: 0, y: 0, width: 520, height: 240 }
  const anchor = nearestEdgeAnchor(wide, { x: 260, y: 30 })
  assert.equal(anchor.angle, -Math.PI / 2)
  assert.deepEqual(anchor.edge, { x: 260, y: 0 })
  const placed = placePendingCard(wide, anchor.angle, [wide], 380, 240, anchor)
  assert.equal(placed.y + placed.height, -40)
  assert.ok(rectIsClear(placed, [wide]))

  const blocked = [wide, placed]
  const swung = placePendingCard(wide, anchor.angle, blocked, 380, 240, anchor)
  assert.ok(rectIsClear(swung, blocked))
  assert.notEqual(swung.x, placed.x)
})

test('successive content updates keep acquired space and are stable under repeated measurements', () => {
  let rect: CardRect = current
  const obstacles = [{ x: -1000, y: 500, width: 2400, height: 100 }]
  for (const height of [250, 300, 450, 600, 800]) {
    const before = rect
    rect = resizeCardLocally(rect, 380, () => height, obstacles)
    assert.ok(rect.height >= before.height)
    assert.ok(rectIsClear(rect, obstacles))
    assert.deepEqual(resizeCardLocally(rect, 380, () => height, obstacles), rect)
  }
  assert.deepEqual(resizeCardLocally(rect, 380, () => 790, obstacles), rect, 'small Markdown shrink does not bounce the rectangle')
})

test('local resizing preserves margins across varied nearby obstacle configurations', () => {
  let seed = 321
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
  for (let trial = 0; trial < 120; trial++) {
    const obstacles = Array.from({ length: 18 }, () => ({ x: random() * 2000 - 800, y: random() * 2000 - 800,
      width: 100 + random() * 300, height: 100 + random() * 300 })).filter(o => rectIsClear(current, [o]))
    const next = resizeCardLocally(current, 520, width => 500 + (520 - width), obstacles)
    assert.ok(rectIsClear(next, obstacles))
    assert.ok(next.width <= 520 && next.width > 0 && next.height > 0)
  }
})


test('resizing recovers incrementally after a user drags the placeholder into a neighbour margin', () => {
  let rect = { x: -190, y: -146, width: 380, height: 240 }
  const obstacles = [{ x: 125, y: 75, width: 360, height: 280 }]
  const target = resizeCardLocally(rect, 520, () => 1200, obstacles)
  assert.ok(rectIsClear(target, obstacles))
  for (let i = 0; i < 180; i++) rect = stepCardRect(rect, target, obstacles, 16)
  assert.deepEqual(rect, target)
})

test('nearestEdgeAnchor picks the closest edge and places vertical children at CARD_MARGIN without width inflation', () => {
  const wide = { x: 0, y: 0, width: 520, height: 240 }
  const anchor = nearestEdgeAnchor(wide, { x: 260, y: 30 })
  assert.equal(anchor.angle, -Math.PI / 2)
  assert.deepEqual(anchor.edge, { x: 260, y: 0 })
  const placed = placePendingCard(wide, anchor.angle, [wide], 380, 240, anchor)
  assert.equal(placed.y + placed.height, -40)
  assert.ok(rectIsClear(placed, [wide]))

  const blocked = [wide, placed]
  const swung = placePendingCard(wide, anchor.angle, blocked, 380, 240, anchor)
  assert.ok(rectIsClear(swung, blocked))
  assert.notEqual(swung.x, placed.x)
})
