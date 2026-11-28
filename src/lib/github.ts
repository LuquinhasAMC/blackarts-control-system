/**
 * Cliente mínimo da API do GitHub para o repositório de dados do BlackArts.
 * O token (fine-grained, Contents: Read and write) é informado pela pessoa
 * usuária e fica apenas no sessionStorage desta aba.
 */

import {
  REPO_BRANCH,
  sanitizeDataUrls,
  type DataUrls,
} from "@/lib/data-url"
import type { RepoRef } from "@/lib/repo"

export { REPO_BRANCH }

const API = "https://api.github.com"

export class GitHubError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = "GitHubError"
    this.status = status
  }
}

function headers(token: string): HeadersInit {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
  }
}

async function request<T>(
  token: string,
  path: string,
  init?: RequestInit
): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...init,
    cache: "no-store",
    headers: { ...headers(token), ...(init?.headers ?? {}) },
  })

  if (!response.ok) {
    let message = `Falha na API do GitHub (HTTP ${response.status})`
    try {
      const body = (await response.json()) as { message?: unknown }
      if (typeof body.message === "string") message = body.message
    } catch {
      // resposta sem JSON: mantém a mensagem padrão
    }
    throw new GitHubError(response.status, message)
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

/** Mensagem amigável para os erros mais comuns da API. */
export function describeError(cause: unknown): string {
  if (cause instanceof GitHubError) {
    switch (cause.status) {
      case 401:
        return "Token inválido ou expirado. Desconecte e insira outro token."
      case 403:
        return "O token não tem permissão de escrita (Contents: Read and write) ou o limite de requisições foi atingido."
      case 404:
        return "Repositório ou arquivo não encontrado. Verifique o link do repositório e o acesso do token."
      case 409:
      case 422:
        return "O arquivo mudou no GitHub desde que foi carregado. Recarregue antes de publicar."
      default:
        return `${cause.message} (HTTP ${cause.status})`
    }
  }
  return cause instanceof Error ? cause.message : "Erro inesperado."
}

export interface RepoInfo {
  full_name: string
  default_branch: string
  private: boolean
}

/** Confere se o token realmente acessa o repositório. */
export function getRepo(token: string, repo: RepoRef): Promise<RepoInfo> {
  return request<RepoInfo>(token, `/repos/${repo.owner}/${repo.name}`)
}

export interface RemoteFile {
  sha: string
  content: string
}

interface ContentsResponse {
  sha?: unknown
  content?: unknown
  encoding?: unknown
}

function decodeBase64(base64: string): string {
  const binary = atob(base64.replace(/\s/g, ""))
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

function encodeBase64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ""
  const chunkSize = 0x8000
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize))
  }
  return btoa(binary)
}

/** Lê um arquivo do repositório (conteúdo + sha para o commit). */
export async function getFile(
  token: string,
  repo: RepoRef,
  path: string
): Promise<RemoteFile> {
  const data = await request<ContentsResponse>(
    token,
    `/repos/${repo.owner}/${repo.name}/contents/${path}?ref=${REPO_BRANCH}`
  )

  if (typeof data.sha !== "string" || typeof data.content !== "string") {
    throw new Error(`${path}: resposta inesperada da API do GitHub`)
  }

  return {
    sha: data.sha,
    content:
      data.encoding === "base64"
        ? decodeBase64(data.content)
        : data.content,
  }
}

/** Grava um arquivo no repositório e devolve o novo sha. */
export async function putFile(
  token: string,
  repo: RepoRef,
  path: string,
  content: string,
  sha: string | null | undefined,
  message: string
): Promise<string> {
  const data = await request<{ content?: { sha?: unknown } }>(
    token,
    `/repos/${repo.owner}/${repo.name}/contents/${path}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message,
        content: encodeBase64(content),
        ...(sha ? { sha } : {}),
        branch: REPO_BRANCH,
      }),
    }
  )

  const nextSha = data.content?.sha
  if (typeof nextSha !== "string") {
    throw new Error(`${path}: o GitHub não devolveu o novo sha`)
  }
  return nextSha
}

/* ------------------------------------------------------------------ */
/* config.json: versão do conteúdo curado                              */
/* ------------------------------------------------------------------ */

export const CONFIG_PATH = "config.json"

export interface RepoConfig {
  version: number
  updatedAt: string | null
  /** Onde o app BlackArts busca cada arquivo de dados. */
  dataUrls: DataUrls
}

export interface RepoConfigResult {
  data: RepoConfig
  sha: string | null
  /** O arquivo existe mas não pôde ser lido como config.json válido. */
  invalid: boolean
}

const EMPTY_REPO_CONFIG: RepoConfig = {
  version: 0,
  updatedAt: null,
  dataUrls: {},
}

/**
 * Lê config.json. Ausente (404) ou com JSON inválido não interrompem o app:
 * volta com `sha` quando o arquivo existe, para que a correção possa
 * sobrescrevê-lo em vez de tentar criar outro arquivo.
 */
export async function getConfig(
  token: string,
  repo: RepoRef
): Promise<RepoConfigResult> {
  let remote: RemoteFile

  try {
    remote = await getFile(token, repo, CONFIG_PATH)
  } catch (cause) {
    if (cause instanceof GitHubError && cause.status === 404) {
      return { data: EMPTY_REPO_CONFIG, sha: null, invalid: false }
    }
    throw cause
  }

  try {
    const parsed: unknown = JSON.parse(remote.content)
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { data: EMPTY_REPO_CONFIG, sha: remote.sha, invalid: true }
    }
    const record = parsed as {
      version?: unknown
      updatedAt?: unknown
      dataUrls?: unknown
    }
    return {
      data: {
        version: typeof record.version === "number" ? record.version : 0,
        updatedAt:
          typeof record.updatedAt === "string" ? record.updatedAt : null,
        dataUrls: sanitizeDataUrls(record.dataUrls),
      },
      sha: remote.sha,
      invalid: false,
    }
  } catch {
    return { data: EMPTY_REPO_CONFIG, sha: remote.sha, invalid: true }
  }
}

/** Próxima versão do conteúdo: +1 no número e updatedAt agora. */
export function bumpConfig(config: RepoConfig): RepoConfig {
  return {
    ...config,
    version: config.version + 1,
    updatedAt: new Date().toISOString(),
  }
}

/** Serializa config.json no mesmo formato dos demais arquivos. */
export function serializeConfig(config: RepoConfig): string {
  return `${JSON.stringify(config, null, 2)}\n`
}
