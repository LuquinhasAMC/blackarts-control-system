import { useSyncExternalStore } from "react"

/**
 * Repositório de dados do catálogo. Por ser um projeto aberto, o Control
 * System não assume um único repositório: a pessoa informa o link na tela
 * de conexão e a escolha fica no localStorage deste navegador.
 */

export interface RepoRef {
  owner: string
  name: string
}

/** Repositório usado quando nada foi informado ainda. */
export const DEFAULT_REPO: RepoRef = {
  owner: "LuquinhasAMC",
  name: "BlackArts-data",
}

const REPO_KEY = "blackarts-control:repo"

/** Aceita "https://github.com/dono/repo", "github.com/dono/repo" ou "dono/repo". */
export function parseRepoInput(value: string): RepoRef | null {
  const input = value.trim()
  if (!input) return null

  const urlMatch = input.match(/github\.com\/([^/\s]+)\/([^/\s#?]+)/i)
  const pair = urlMatch
    ? { owner: urlMatch[1], name: urlMatch[2] }
    : (() => {
        const parts = input.split("/").filter(Boolean)
        return parts.length === 2
          ? { owner: parts[0], name: parts[1] }
          : null
      })()

  if (!pair) return null

  const owner = pair.owner.trim()
  const name = pair.name.trim().replace(/\.git$/i, "")
  if (!owner || !name) return null

  return { owner, name }
}

export function repoUrl(repo: RepoRef): string {
  return `https://github.com/${repo.owner}/${repo.name}`
}

export function repoLabel(repo: RepoRef): string {
  return `${repo.owner}/${repo.name}`
}

/** Repositório salvo neste navegador, se houver. */
export function readSavedRepo(): RepoRef | null {
  try {
    const raw = localStorage.getItem(REPO_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RepoRef>
      if (
        typeof parsed.owner === "string" &&
        parsed.owner &&
        typeof parsed.name === "string" &&
        parsed.name
      ) {
        return { owner: parsed.owner, name: parsed.name }
      }
    }
  } catch {
    // localStorage indisponível ou valor inválido
  }
  return null
}

function readRepo(): RepoRef {
  return readSavedRepo() ?? DEFAULT_REPO
}

let currentRepo: RepoRef = readRepo()

const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function getSnapshot(): RepoRef {
  return currentRepo
}

export function setRepo(repo: RepoRef): void {
  currentRepo = repo
  try {
    localStorage.setItem(REPO_KEY, JSON.stringify(repo))
  } catch {
    // sem localStorage: a escolha continua só em memória
  }
  emit()
}

export function useRepo(): RepoRef {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
