import { useSyncExternalStore } from "react"

/**
 * Token do GitHub informado pela pessoa usuária. Fica apenas no
 * sessionStorage (some ao fechar a aba) e nunca vai para outro lugar
 * além da api.github.com.
 */
const TOKEN_KEY = "blackarts-control:token"

function readToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

let currentToken: string | null = readToken()

/**
 * Depois de "Desconectar", a sessão não deve ser restaurada automaticamente
 * pelo token salvo. Some ao recarregar a página.
 */
let skipVaultRestore = false

export function setSkipVaultRestore(value: boolean): void {
  skipVaultRestore = value
}

export function shouldSkipVaultRestore(): boolean {
  return skipVaultRestore
}

const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function getSnapshot(): string | null {
  return currentToken
}

export function setToken(value: string | null): void {
  const next = value?.trim() ? value.trim() : null
  currentToken = next
  try {
    if (next) {
      sessionStorage.setItem(TOKEN_KEY, next)
    } else {
      sessionStorage.removeItem(TOKEN_KEY)
    }
  } catch {
    // sessionStorage indisponível: o token continua só em memória
  }
  emit()
}

export function useToken(): string | null {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
