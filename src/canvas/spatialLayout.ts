/** Canvas coordinates, independent of providers, React and the viewport. */
export interface CardRect { x: number; y: number; width: number; height: number }
export const CARD_MARGIN = 40
const right = (r: CardRect) => r.x + r.width
const bottom = (r: CardRect) => r.y + r.height
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

export function rectIsClear(rect: CardRect, obstacles: readonly CardRect[], margin = CARD_MARGIN) {
  return obstacles.every(o => right(rect) <= o.x - margin + .01 || rect.x >= right(o) + margin - .01 ||
    bottom(rect) <= o.y - margin + .01 || rect.y >= bottom(o) + margin - .01)
}

export function nearestEdgeAnchor(source: CardRect, point: { x: number; y: number }): {
  origin: { x: number; y: number }
  edge: { x: number; y: number }
  angle: number
} {
  const cx = clamp(point.x, source.x, source.x + source.width)
  const cy = clamp(point.y, source.y, source.y + source.height)
  const candidates = [
    { d: Math.abs(point.x - source.x), edge: { x: source.x, y: cy }, angle: Math.PI },
    { d: Math.abs(source.x + source.width - point.x), edge: { x: source.x + source.width, y: cy }, angle: 0 },
    { d: Math.abs(point.y - source.y), edge: { x: cx, y: source.y }, angle: -Math.PI / 2 },
    { d: Math.abs(source.y + source.height - point.y), edge: { x: cx, y: source.y + source.height }, angle: Math.PI / 2 },
  ]
  const best = candidates.reduce((a, b) => (b.d < a.d ? b : a))
  return { origin: point, edge: best.edge, angle: best.angle }
}

/** Only used to place the immediate placeholder. Never used to resize an answer. */
export function placePendingCard(
  source: CardRect,
  angle: number,
  obstacles: readonly CardRect[],
  width = 380,
  height = 240,
  anchor?: { origin: { x: number; y: number }; edge: { x: number; y: number } },
): CardRect {
  const cx = anchor ? anchor.origin.x : source.x + source.width / 2
  const cy = anchor ? anchor.origin.y : source.y + source.height / 2
  let radius = anchor
    ? Math.hypot(anchor.edge.x - anchor.origin.x, anchor.edge.y - anchor.origin.y) +
      (Math.abs(Math.cos(angle)) * width + Math.abs(Math.sin(angle)) * height) / 2 +
      CARD_MARGIN
    : Math.max(source.width, source.height) / 2 + 50
  let step = 0
  for (let attempt = 0; attempt < 1000; attempt++, radius += 4, step += .15) {
    const direction = angle + Math.sin(step * 2) * Math.PI * .4
    const rect = { x: cx + Math.cos(direction) * radius - width / 2, y: cy + Math.sin(direction) * radius - height / 2, width, height }
    if (rectIsClear(rect, obstacles)) return rect
  }
  return { x: Math.max(right(source), ...obstacles.map(right)) + CARD_MARGIN, y: source.y, width, height }
}

interface Region { left: number; right: number; top: number; bottom: number }

/**
 * Enumerate local empty regions containing the current card's centre. Sweeping
 * obstacle edges discovers alternate expansion directions without a new global
 * placement search. The anchor cannot jump across a neighbouring card.
 */
function localRegions(current: CardRect, desiredWidth: number, obstacles: readonly CardRect[], margin: number): Region[] {
  const ax = current.x + current.width / 2, ay = current.y + current.height / 2
  const boxes = obstacles.map(o => ({ left: o.x - margin, right: right(o) + margin, top: o.y - margin, bottom: bottom(o) + margin }))
    .filter(o => o.right > ax - desiredWidth && o.left < ax + desiredWidth)
  const lefts = new Set([ax - desiredWidth, Math.min(ax, current.x), Math.min(ax, right(current) - desiredWidth)])
  for (const o of boxes) {
    if (o.right <= ax && o.right >= ax - desiredWidth) lefts.add(o.right)
    if (o.left >= ax && o.left - desiredWidth <= ax) lefts.add(o.left - desiredWidth)
  }
  const ordered = boxes.filter(o => o.left >= ax).sort((a, b) => a.left - b.left)
  const regions: Region[] = []
  for (const left of lefts) {
    let top = -Infinity, floor = Infinity, blocked = false
    const include = (o: Region) => {
      if (o.bottom <= ay) top = Math.max(top, o.bottom)
      else if (o.top >= ay) floor = Math.min(floor, o.top)
      else blocked = true
    }
    for (const o of boxes) if (o.left < ax && o.right > left) include(o)
    if (blocked) continue
    const emit = (r: number) => {
      if (r > ax && r > left && floor > top) regions.push({ left, right: r, top, bottom: floor })
    }
    for (const o of ordered) {
      if (o.left >= left + desiredWidth) break
      emit(o.left)
      include(o)
      if (blocked) break
    }
    if (!blocked) emit(left + desiredWidth)
  }
  return regions.sort((a, b) => (b.right - b.left) - (a.right - a.left))
}

/**
 * Prefer complete visible content, then the requested width, then the least
 * movement from the current rectangle. Natural heights are measured lazily at
 * each candidate width; the ordinary unconstrained case needs just one read.
 */
export function resizeCardLocally(current: CardRect, desiredWidth: number, heightAtWidth: (width: number) => number,
  obstacles: readonly CardRect[], margin = CARD_MARGIN): CardRect {
  const heights = new Map<number, number>()
  let best: { rect: CardRect; visible: number; movement: number } | undefined
  for (const region of localRegions(current, desiredWidth, obstacles, margin)) {
    const width = Math.min(desiredWidth, Math.floor(region.right - region.left))
    if (width < Math.min(200, current.width, desiredWidth)) continue
    // A narrower region cannot improve a complete answer at a wider width.
    if (best?.visible === 1 && width < best.rect.width) continue
    let natural = heights.get(width)
    if (natural === undefined) {
      natural = Math.max(100, Math.ceil(heightAtWidth(width)))
      heights.set(width, natural)
    }
    // Keep already acquired vertical space. Token boundaries, status changes
    // and small Markdown reflows must not make the card breathe in and out.
    const height = Math.min(Math.max(current.height, natural), region.bottom - region.top)
    if (height < Math.min(100, current.height)) continue
    const rect = { x: clamp(current.x, region.left, region.right - width),
      y: clamp(current.y, region.top, region.bottom - height), width, height }
    if (!rectIsClear(rect, obstacles, margin)) continue
    const visible = Math.min(1, height / natural)
    const movement = Math.hypot(rect.x - current.x, rect.y - current.y)
    if (!best || visible > best.visible + .0001 || (Math.abs(visible - best.visible) <= .0001 &&
      (width > best.rect.width || (width === best.rect.width && movement < best.movement - .01)))) best = { rect, visible, movement }
  }
  // If the user has dragged another card onto this card, hold it in place;
  // automatic sizing must never become a second global placement algorithm.
  return best?.rect ?? current
}

/** Safe, bounded geometry steps: shrink through the intersection before a turn. */
export function stepCardRect(current: CardRect, target: CardRect, obstacles: readonly CardRect[], elapsedMs: number): CardRect {
  const union = { x: Math.min(current.x, target.x), y: Math.min(current.y, target.y),
    width: Math.max(right(current), right(target)) - Math.min(current.x, target.x),
    height: Math.max(bottom(current), bottom(target)) - Math.min(current.y, target.y) }
  let waypoint = target
  if (!rectIsClear(union, obstacles)) {
    const x = Math.max(current.x, target.x), y = Math.max(current.y, target.y)
    const intersection = { x, y, width: Math.min(right(current), right(target)) - x, height: Math.min(bottom(current), bottom(target)) - y }
    if (intersection.width <= 0 || intersection.height <= 0) return current
    waypoint = intersection
  }
  const edges = [current.x, current.y, right(current), bottom(current)]
  const ends = [waypoint.x, waypoint.y, right(waypoint), bottom(waypoint)]
  const distance = Math.max(...edges.map((n, i) => Math.abs(n - ends[i])))
  if (distance < .5) return waypoint
  const fraction = Math.min(1, 48 * Math.max(1, elapsedMs) / 16 / distance, 1 - Math.exp(-Math.max(1, elapsedMs) / 45))
  const next = edges.map((n, i) => n + (ends[i] - n) * fraction)
  const rect = { x: next[0], y: next[1], width: next[2] - next[0], height: next[3] - next[1] }
  if (rectIsClear(rect, obstacles)) return rect
  // A user can drag cards into each other's margins while waiting. In that
  // case allow strictly decreasing overlap instead of freezing the animation
  // until its first frame is already completely clear.
  const overlap = (r: CardRect) => obstacles.reduce((area, o) => area +
    Math.max(0, Math.min(right(r), right(o) + CARD_MARGIN) - Math.max(r.x, o.x - CARD_MARGIN)) *
    Math.max(0, Math.min(bottom(r), bottom(o) + CARD_MARGIN) - Math.max(r.y, o.y - CARD_MARGIN)), 0)
  return !rectIsClear(current, obstacles) && overlap(rect) < overlap(current) - .001 ? rect : current
}
