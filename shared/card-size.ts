export const CARD_WIDTHS = { compact: 280, standard: 380, wide: 520 } as const
export type CardWidth = keyof typeof CARD_WIDTHS
export function isCardWidth(value: unknown): value is CardWidth {
  return value === 'compact' || value === 'standard' || value === 'wide'
}
