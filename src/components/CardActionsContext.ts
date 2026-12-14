import { createContext } from 'react'

export const CardActionsContext = createContext<{
  target: HTMLElement | null
  setTarget: (target: HTMLDivElement | null) => void
  openReadMode: (id: string) => void
}>(null!)
