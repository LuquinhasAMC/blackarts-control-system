/**
 * Endereços dos arquivos de dados (config.json → dataUrls).
 *
 * O config.json do repositório pode apontar cada JSON para qualquer URL
 * pública; quando não aponta, o Control System assume os arquivos na raiz do
 * próprio repositório. URLs do tipo /blob/ do GitHub são convertidas para
 * /raw/ antes de serem usadas como fonte de dados.
 */

import type { RepoRef } from "@/lib/repo"

export const REPO_BRANCH = "main"

export const DATA_KEYS = ["audio", "video", "image", "text", "rows"] as const

export type DataKey = (typeof DATA_KEYS)[number]

export type DataUrls = Partial<Record<DataKey, string>>

const FILE_NAMES: Record<DataKey, string> = {
  audio: "audio.json",
  video: "video.json",
  image: "image.json",
  text: "text.json",
  rows: "rows.json",
}

export function fileName(key: DataKey): string {
  return FILE_NAMES[key]
}

/** URL raw de um arquivo na raiz do repositório. */
export function defaultDataUrl(repo: RepoRef, key: DataKey): string {
  return `https://raw.githubusercontent.com/${repo.owner}/${repo.name}/${REPO_BRANCH}/${fileName(key)}`
}

export function defaultDataUrls(repo: RepoRef): Record<DataKey, string> {
  return Object.fromEntries(
    DATA_KEYS.map((key) => [key, defaultDataUrl(repo, key)])
  ) as Record<DataKey, string>
}

/** Converte um link /blob/ do GitHub no /raw/ equivalente. */
export function toRawUrl(url: string): string {
  const match = url.match(
    /^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^?#]+)(.*)$/i
  )
  if (!match) return url
  const [, owner, repo, rest, suffix] = match
  return `https://raw.githubusercontent.com/${owner}/${repo}/${rest}${suffix}`
}

/** Mantém só as chaves conhecidas que têm URL em texto. */
export function sanitizeDataUrls(value: unknown): DataUrls {
  if (!value || typeof value !== "object") return {}
  const record = value as Record<string, unknown>
  const result: DataUrls = {}
  for (const key of DATA_KEYS) {
    const entry = record[key]
    if (typeof entry === "string" && entry.trim()) {
      result[key] = entry.trim()
    }
  }
  return result
}

/** Mescla os endereços informados com os padrões do repositório. */
export function mergeDataUrls(
  value: DataUrls,
  repo: RepoRef
): Record<DataKey, string> {
  const merged = defaultDataUrls(repo)
  for (const key of DATA_KEYS) {
    const url = value[key]
    if (typeof url === "string" && url.trim()) merged[key] = url.trim()
  }
  return merged
}

/**
 * Caminho interno do arquivo quando a URL aponta para o mesmo repositório
 * (raw ou blob); `null` quando o arquivo mora em outro lugar.
 */
export function sameRepoPath(url: string, repo: RepoRef): string | null {
  const cleaned = url.trim().split(/[?#]/)[0]
  const patterns = [
    /^https?:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/[^/]+\/(.+)$/i,
    /^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/[^/]+\/(.+)$/i,
  ]

  for (const pattern of patterns) {
    const match = cleaned.match(pattern)
    if (!match) continue
    const [, owner, name, path] = match
    if (owner.toLowerCase() !== repo.owner.toLowerCase()) continue
    if (name.toLowerCase() !== repo.name.toLowerCase()) continue
    try {
      return decodeURIComponent(path)
    } catch {
      return path
    }
  }
  return null
}
