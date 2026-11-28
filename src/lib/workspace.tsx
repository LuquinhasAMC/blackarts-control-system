import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { toast } from "sonner"

import {
  DATA_FILES,
  FILE_BY_KEY,
  MEDIA_TYPES,
  parseItems,
  parseRows,
  serialize,
  type FileKey,
  type Item,
  type MediaType,
  type Row,
} from "@/lib/data"
import {
  DATA_KEYS,
  mergeDataUrls,
  sameRepoPath,
  type DataKey,
  type DataUrls,
} from "@/lib/data-url"
import {
  bumpConfig,
  CONFIG_PATH,
  describeError,
  getConfig,
  getFile,
  GitHubError,
  putFile,
  serializeConfig,
  type RepoConfig,
} from "@/lib/github"
import { useRepo, type RepoRef } from "@/lib/repo"
import { useToken } from "@/lib/token"

type Status = "idle" | "loading" | "ready" | "error"

interface FileEntry {
  /** Dados editáveis em memória. */
  data: unknown[]
  /** Sha do último conteúdo conhecido no GitHub (`null` se não existe). */
  sha: string | null
  /** Snapshot serializado do que está publicado (para detectar alterações). */
  base: string
  /** Arquivo ainda não existe no repositório. */
  missing: boolean
}

type Files = Record<FileKey, FileEntry>

type ConfigProblem = "missing" | "invalid" | null

interface ConfigEntry {
  data: RepoConfig
  sha: string | null
  problem: ConfigProblem
}

interface WorkspaceValue {
  status: Status
  error: string | null
  saving: boolean
  dirtyFiles: FileKey[]
  itemsFor: (type: MediaType) => Item[]
  setItems: (type: MediaType, items: Item[]) => void
  rows: Row[]
  setRows: (rows: Row[]) => void
  /** Todas as tags usadas pelas obras, sem repetição. */
  allTags: string[]
  /** Endereços efetivos de cada arquivo (config.json + padrões). */
  dataUrls: Record<DataKey, string>
  /** Endereços exatamente como estão no config.json (sem os padrões). */
  configuredDataUrls: DataUrls
  missingFiles: FileKey[]
  configProblem: ConfigProblem
  publish: () => Promise<void>
  reload: () => Promise<void>
  /** Cria config.json e os arquivos que faltarem (precisa de escrita). */
  createStructure: () => Promise<void>
  /** Salva os endereços no config.json e recarrega os dados. */
  saveDataUrls: (urls: DataUrls) => Promise<void>
}

const WorkspaceContext = createContext<WorkspaceValue | null>(null)

const EMPTY_CONFIG: RepoConfig = {
  version: 0,
  updatedAt: null,
  dataUrls: {},
}

/** Caminho no repositório para um endereço do config.json. */
function pathFor(
  key: FileKey,
  urls: Record<DataKey, string>,
  repo: RepoRef
): string {
  return sameRepoPath(urls[key], repo) ?? FILE_BY_KEY[key].path
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const token = useToken()
  const repo = useRepo()
  const [files, setFiles] = useState<Files | null>(null)
  const [config, setConfig] = useState<ConfigEntry | null>(null)
  const [status, setStatus] = useState<Status>("idle")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const dataUrls = useMemo(
    () => mergeDataUrls(config?.data.dataUrls ?? {}, repo),
    [config, repo]
  )

  const reload = useCallback(async () => {
    if (!token) return
    setStatus("loading")
    setError(null)

    try {
      const remote = await getConfig(token, repo)
      const configEntry: ConfigEntry = {
        data: remote.data,
        sha: remote.sha,
        problem: remote.invalid
          ? "invalid"
          : remote.sha === null
            ? "missing"
            : null,
      }

      const urls = mergeDataUrls(configEntry.data.dataUrls, repo)

      const entries = await Promise.all(
        DATA_FILES.map(async (file) => {
          const path = pathFor(file.key, urls, repo)
          try {
            const remote = await getFile(token, repo, path)
            const data: unknown[] =
              file.kind === "items"
                ? parseItems(remote.content, path)
                : parseRows(remote.content, path)
            return [
              file.key,
              { data, sha: remote.sha, base: JSON.stringify(data), missing: false },
            ] as const
          } catch (cause) {
            // Arquivo ausente: o repositório ainda pode ser estruturado.
            if (cause instanceof GitHubError && cause.status === 404) {
              return [
                file.key,
                { data: [], sha: null, base: "[]", missing: true },
              ] as const
            }
            throw cause
          }
        })
      )

      setFiles(Object.fromEntries(entries) as Files)
      setConfig(configEntry)
      setStatus("ready")
    } catch (cause) {
      setError(describeError(cause))
      setStatus("error")
    }
  }, [repo, token])

  useEffect(() => {
    if (!token) {
      setFiles(null)
      setConfig(null)
      setStatus("idle")
      setError(null)
      return
    }
    void reload()
  }, [token, reload])

  const dirtyFiles = useMemo<FileKey[]>(() => {
    if (!files) return []
    return DATA_FILES.filter(
      (file) => JSON.stringify(files[file.key].data) !== files[file.key].base
    ).map((file) => file.key)
  }, [files])

  const missingFiles = useMemo<FileKey[]>(() => {
    if (!files) return []
    return DATA_FILES.filter((file) => files[file.key].missing).map(
      (file) => file.key
    )
  }, [files])

  const configProblem = config?.problem ?? null
  const configuredDataUrls = config?.data.dataUrls ?? {}

  const itemsFor = useCallback(
    (type: MediaType): Item[] => (files?.[type].data ?? []) as Item[],
    [files]
  )

  const setItems = useCallback((type: MediaType, next: Item[]) => {
    setFiles((previous) =>
      previous
        ? { ...previous, [type]: { ...previous[type], data: next } }
        : previous
    )
  }, [])

  const rows = useMemo<Row[]>(
    () => (files?.rows.data ?? []) as Row[],
    [files]
  )

  const allTags = useMemo(() => {
    const tags = new Set<string>()
    if (files) {
      for (const type of MEDIA_TYPES) {
        for (const item of files[type].data as Item[]) {
          for (const tag of item.tags ?? []) tags.add(tag)
        }
      }
    }
    return [...tags].sort((a, b) => a.localeCompare(b, "pt-BR"))
  }, [files])

  const setRows = useCallback((next: Row[]) => {
    setFiles((previous) =>
      previous
        ? { ...previous, rows: { ...previous.rows, data: next } }
        : previous
    )
  }, [])

  const publish = useCallback(async () => {
    if (!token || !files || saving) return

    const pending = DATA_FILES.filter(
      (file) => JSON.stringify(files[file.key].data) !== files[file.key].base
    )

    if (pending.length === 0) {
      toast("Nada para publicar", {
        description: "Não há alterações pendentes.",
      })
      return
    }

    setSaving(true)
    const nextFiles: Files = { ...files }
    const committed: string[] = []
    const currentConfig: ConfigEntry = config ?? {
      data: EMPTY_CONFIG,
      sha: null,
      problem: "missing",
    }

    try {
      for (const file of pending) {
        const entry = nextFiles[file.key]
        const path = pathFor(file.key, dataUrls, repo)
        const content = serialize(entry.data)
        const nextSha = await putFile(
          token,
          repo,
          path,
          content,
          entry.sha,
          `chore(dados): atualiza ${path} pelo BlackArts Control System`
        )
        nextFiles[file.key] = {
          data: entry.data,
          sha: nextSha,
          base: JSON.stringify(entry.data),
          missing: false,
        }
        committed.push(path)
        setFiles({ ...nextFiles })
      }

      // Toda alteração publicada avança a versão do conteúdo, que o app
      // BlackArts usa para saber se precisa atualizar o banco local.
      const nextConfig = bumpConfig({
        ...currentConfig.data,
        dataUrls,
      })
      const nextConfigSha = await putFile(
        token,
        repo,
        CONFIG_PATH,
        serializeConfig(nextConfig),
        currentConfig.sha,
        `chore(dados): versão ${nextConfig.version} pelo BlackArts Control System`
      )
      setConfig({ data: nextConfig, sha: nextConfigSha, problem: null })
      committed.push(CONFIG_PATH)

      toast.success(
        committed.length === 1
          ? "Alterações publicadas"
          : `${committed.length} arquivos publicados`,
        { description: committed.join(", ") }
      )
    } catch (cause) {
      toast.error("Não foi possível publicar", {
        description: describeError(cause),
      })
    } finally {
      setSaving(false)
    }
  }, [config, dataUrls, files, repo, saving, token])

  const createStructure = useCallback(async () => {
    if (!token || saving) return

    setSaving(true)
    const nextFiles: Files | null = files ? { ...files } : null

    try {
      let created = 0
      if (nextFiles) {
        for (const file of DATA_FILES) {
          const entry = nextFiles[file.key]
          if (!entry?.missing) continue
          const path = pathFor(file.key, dataUrls, repo)
          const nextSha = await putFile(
            token,
            repo,
            path,
            serialize([]),
            null,
            `chore(dados): cria ${path} pelo BlackArts Control System`
          )
          nextFiles[file.key] = {
            data: [],
            sha: nextSha,
            base: "[]",
            missing: false,
          }
          created += 1
          setFiles({ ...nextFiles })
        }
      }

      if (configProblem) {
        const nextConfig = bumpConfig({ ...EMPTY_CONFIG, dataUrls })
        const nextConfigSha = await putFile(
          token,
          repo,
          CONFIG_PATH,
          serializeConfig(nextConfig),
          config?.sha ?? null,
          `chore(dados): ${configProblem === "invalid" ? "corrige" : "cria"} config.json (versão ${nextConfig.version})`
        )
        setConfig({ data: nextConfig, sha: nextConfigSha, problem: null })
        created += 1
      }

      if (created === 0) {
        toast("A estrutura já está completa")
        return
      }

      toast.success("Estrutura criada", {
        description: "O repositório já pode receber obras e fileiras.",
      })
    } catch (cause) {
      toast.error("Não foi possível criar a estrutura", {
        description: describeError(cause),
      })
    } finally {
      setSaving(false)
    }
  }, [config, configProblem, dataUrls, files, repo, saving, token])

  const saveDataUrls = useCallback(
    async (urls: DataUrls) => {
      if (!token || saving) return

      setSaving(true)
      try {
        const nextDataUrls = mergeDataUrls(urls, repo)
        const currentConfig: ConfigEntry = config ?? {
          data: EMPTY_CONFIG,
          sha: null,
          problem: "missing",
        }
        const nextConfig = bumpConfig({
          ...currentConfig.data,
          dataUrls: nextDataUrls,
        })
        const nextConfigSha = await putFile(
          token,
          repo,
          CONFIG_PATH,
          serializeConfig(nextConfig),
          currentConfig.sha,
          `chore(dados): atualiza endereços dos dados (versão ${nextConfig.version})`
        )
        setConfig({ data: nextConfig, sha: nextConfigSha, problem: null })
        toast.success(
          currentConfig.problem === "missing"
            ? "config.json criado"
            : currentConfig.problem === "invalid"
              ? "config.json corrigido"
              : "Endereços atualizados",
          {
            description:
              "A versão do conteúdo avançou; o app baixa a nova configuração.",
          }
        )
        // Os caminhos podem ter mudado: relê os arquivos dos novos endereços.
        await reload()
      } catch (cause) {
        toast.error("Não foi possível salvar os endereços", {
          description: describeError(cause),
        })
      } finally {
        setSaving(false)
      }
    },
    [config, reload, repo, saving, token]
  )

  const value = useMemo<WorkspaceValue>(
    () => ({
      status,
      error,
      saving,
      dirtyFiles,
      itemsFor,
      setItems,
      rows,
      setRows,
      allTags,
      dataUrls,
      configuredDataUrls,
      missingFiles,
      configProblem,
      publish,
      reload,
      createStructure,
      saveDataUrls,
    }),
    [
      status,
      error,
      saving,
      dirtyFiles,
      itemsFor,
      setItems,
      rows,
      setRows,
      allTags,
      dataUrls,
      configuredDataUrls,
      missingFiles,
      configProblem,
      publish,
      reload,
      createStructure,
      saveDataUrls,
    ]
  )

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  )
}

export function useWorkspace(): WorkspaceValue {
  const context = useContext(WorkspaceContext)
  if (!context) {
    throw new Error("useWorkspace precisa estar dentro de WorkspaceProvider")
  }
  return context
}

/** Nomes amigáveis das chaves de dados (usado em avisos e rótulos). */
export const DATA_LABELS: Record<DataKey, string> = {
  audio: "Áudio",
  video: "Vídeo",
  image: "Imagem",
  text: "Texto",
  rows: "Fileiras",
}

/** Chaves de dados na ordem usada pelos formulários. */
export const DATA_KEY_ORDER = DATA_KEYS
