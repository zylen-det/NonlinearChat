import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { DraftContext } from './drafts'

export function DraftProvider({ children }: { children: ReactNode }) {
  const [drafts, setDrafts] = useState<Set<string>>(() => new Set())
  const mark = useCallback((id: string, dirty: boolean) => {
    setDrafts(current => {
      if (current.has(id) === dirty) return current
      const next = new Set(current)
      if (dirty) next.add(id)
      else next.delete(id)
      return next
    })
  }, [])
  const value = useMemo(() => ({ dirty: drafts.size > 0, mark }), [drafts, mark])
  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>
}
