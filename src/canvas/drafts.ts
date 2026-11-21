import { createContext, useContext, useEffect } from 'react'

export const DraftContext = createContext<{ dirty: boolean; mark: (id: string, dirty: boolean) => void }>({ dirty: false, mark: () => {} })
export const useDraftState = () => useContext(DraftContext)

export function useCardDraft(id: string, dirty: boolean) {
  const { mark } = useDraftState()
  useEffect(() => { mark(id, dirty) }, [id, dirty, mark])
  useEffect(() => () => mark(id, false), [id, mark])
}
