import { create } from 'zustand'

export interface HistoryCommand {
  id: string
  description: string
  undo: () => void
  redo: () => void
}

export interface HistoryState {
  past: HistoryCommand[]
  future: HistoryCommand[]
  canUndo: boolean
  canRedo: boolean

  /**
   * Record a command AFTER you've already performed the action.
   * Does NOT call command.redo() — the caller is responsible for
   * having already executed the action before calling push().
   */
  push: (command: HistoryCommand) => void

  /** @deprecated use push() — execute() called redo() causing double-actions */
  execute: (command: HistoryCommand) => void

  undo: () => void
  redo: () => void
  clear: () => void
}

const MAX_HISTORY = 100

export const useHistoryStore = create<HistoryState>()((set, get) => ({
  past: [],
  future: [],
  canUndo: false,
  canRedo: false,

  push: (command) => {
    // Action already performed by caller — just record it
    set((state) => {
      const past = [...state.past, command].slice(-MAX_HISTORY)
      return { past, future: [], canUndo: past.length > 0, canRedo: false }
    })
  },

  // Keep execute as an alias for push (no longer calls redo())
  execute: (command) => {
    set((state) => {
      const past = [...state.past, command].slice(-MAX_HISTORY)
      return { past, future: [], canUndo: past.length > 0, canRedo: false }
    })
  },

  undo: () => {
    const { past } = get()
    if (past.length === 0) return
    const command = past[past.length - 1]
    command.undo()
    set((state) => {
      const newPast = state.past.slice(0, -1)
      const newFuture = [command, ...state.future]
      return {
        past: newPast,
        future: newFuture,
        canUndo: newPast.length > 0,
        canRedo: newFuture.length > 0,
      }
    })
  },

  redo: () => {
    const { future } = get()
    if (future.length === 0) return
    const command = future[0]
    command.redo()
    set((state) => {
      const newPast = [...state.past, command]
      const newFuture = state.future.slice(1)
      return {
        past: newPast,
        future: newFuture,
        canUndo: newPast.length > 0,
        canRedo: newFuture.length > 0,
      }
    })
  },

  clear: () => set({ past: [], future: [], canUndo: false, canRedo: false }),
}))
