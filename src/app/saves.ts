import { openDB } from 'idb'
import { readSnapshot, type Snapshot } from './snapshot'

export const manualSlots = ['Slot 1', 'Slot 2', 'Slot 3']
export const autoSlots = ['Autosave 1', 'Autosave 2', 'Autosave 3']

function openSaves() {
  return openDB('hansa-campaigns', 1, {
    upgrade(db) { db.createObjectStore('games') },
  })
}

export async function hasSaves() {
  const db = await openSaves()
  try { return (await db.count('games')) > 0 }
  finally { db.close() }
}

export interface SavedSlot {
  name: string
  save?: Snapshot
  error?: string
}

export async function listSaves(): Promise<SavedSlot[]> {
  const db = await openSaves()
  try {
    const tx = db.transaction('games')
    const names = [...manualSlots, ...autoSlots, ...manualSlots.map(name => name + ' backup')]
    const slots = await Promise.all(names.map(async name => {
      const value = await tx.store.get(name)
      if (value === undefined) return { name }
      try {
        return { name, save: readSnapshot(value) }
      } catch (error) {
        return { name, error: (error as Error).message }
      }
    }))
    return slots.filter(row => manualSlots.includes(row.name) || 'save' in row || 'error' in row)
  } finally { db.close() }
}

// Back up the previous valid manual slot and write its replacement in the same
// transaction. If a browser rejects the write, neither change is committed.
export async function writeSave(save: Snapshot, slot?: string) {
  const value = readSnapshot(save)
  const db = await openSaves()
  try {
    const tx = db.transaction('games', 'readwrite')
    const update = async () => {
      if (slot) {
        const old = await tx.store.get(slot)
        let backup: Snapshot | undefined
        if (old) {
          try { backup = readSnapshot(old) } catch { /* Keep the last working backup. */ }
        }
        if (backup) await tx.store.put(backup, slot + ' backup')
        await tx.store.put(value, slot)
      } else {
        const index = (await tx.store.get('rotation')) ?? 0
        await tx.store.put(value, autoSlots[index])
        await tx.store.put((index + 1) % autoSlots.length, 'rotation')
      }
    }
    try {
      await Promise.all([update(), tx.done])
    } catch (error) {
      // A synchronous error can leave the transaction open after the backup.
      try { tx.abort() } catch { /* The browser already aborted it. */ }
      throw error
    }
  } finally { db.close() }
}
