import { useSyncExternalStore } from "react"

import type { Item, MediaType } from "@/lib/data"

/**
 * Lixeira local do catálogo. Obras excluídas ficam só neste navegador
 * (localStorage) até serem restauradas ou apagadas definitivamente — nada
 * disso vai para o repositório enquanto não for publicado como alteração.
 */

const STORAGE_KEY = "blackarts-control:trash"

const MEDIA = new Set<string>(["audio", "video", "image", "text"])

export interface TrashEntry {
  /** `${type}:${id}` — identifica a obra dentro da lixeira. */
  key: string
  type: MediaType
  item: Item
  deletedAt: string
}

function entryKey(type: MediaType, id: string): string {
  return `${type}:${id}`
}

function isEntry(value: unknown): value is TrashEntry {
  if (!value || typeof value !== "object") return false
  const entry = value as Partial<TrashEntry>
  return (
    typeof entry.key === "string" &&
    typeof entry.type === "string" &&
    MEDIA.has(entry.type) &&
    typeof entry.deletedAt === "string" &&
    !!entry.item &&
    typeof entry.item === "object" &&
    typeof entry.item.id === "string" &&
    entry.item.id.length > 0 &&
    entry.item.type === entry.type
  )
}

function readTrash(): TrashEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(isEntry)
      .sort((a, b) => b.deletedAt.localeCompare(a.deletedAt))
  } catch {
    return []
  }
}

let entries: TrashEntry[] = readTrash()

const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
  } catch {
    // localStorage indisponível: a lixeira continua só em memória
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function getSnapshot(): TrashEntry[] {
  return entries
}

/** Move obras para a lixeira (substitui a entrada anterior do mesmo item). */
export function addToTrash(next: { type: MediaType; item: Item }[]): void {
  if (next.length === 0) return
  const now = new Date().toISOString()
  const map = new Map(entries.map((entry) => [entry.key, entry]))
  for (const { type, item } of next) {
    map.set(entryKey(type, item.id), {
      key: entryKey(type, item.id),
      type,
      item,
      deletedAt: now,
    })
  }
  entries = [...map.values()].sort((a, b) =>
    b.deletedAt.localeCompare(a.deletedAt)
  )
  persist()
  emit()
}

/** Remove entradas da lixeira (apagar definitivamente). */
export function deleteFromTrash(keys: string[]): void {
  if (keys.length === 0) return
  const remove = new Set(keys)
  entries = entries.filter((entry) => !remove.has(entry.key))
  persist()
  emit()
}

export function useTrash(): TrashEntry[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
