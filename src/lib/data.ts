/** Tipos de mídia do catálogo BlackArts. */
export const MEDIA_TYPES = ["audio", "video", "image", "text"] as const

export type MediaType = (typeof MEDIA_TYPES)[number]

export const MEDIA_LABELS: Record<MediaType, string> = {
  audio: "Áudio",
  video: "Vídeo",
  image: "Imagem",
  text: "Texto",
}

/** Obra do catálogo (mesma estrutura lida pelo app BlackArts). */
export interface Item {
  id: string
  type: MediaType
  url: string
  title?: string
  creator?: string
  year?: string
  tags?: string[]
}

/** Fileira de conteúdo da tela inicial. */
export interface Row {
  id: string
  title: string
  tags?: string[]
  types?: MediaType[]
}

/** Arquivos versionados no repositório de dados. */
export const DATA_FILES = [
  { key: "audio", path: "audio.json", kind: "items" },
  { key: "video", path: "video.json", kind: "items" },
  { key: "image", path: "image.json", kind: "items" },
  { key: "text", path: "text.json", kind: "items" },
  { key: "rows", path: "rows.json", kind: "rows" },
] as const

export type FileKey = (typeof DATA_FILES)[number]["key"]

export const FILE_BY_KEY = Object.fromEntries(
  DATA_FILES.map((file) => [file.key, file])
) as Record<FileKey, (typeof DATA_FILES)[number]>

export function filePath(key: FileKey): string {
  return FILE_BY_KEY[key].path
}

const MEDIA_SET = new Set<string>(MEDIA_TYPES)

/** Confere se um trecho de rota corresponde a um tipo de mídia. */
export function isMediaType(value: string | undefined): value is MediaType {
  return !!value && MEDIA_SET.has(value)
}

/** Uma obra entra na fileira por tag em comum ou por tipo de mídia. */
export function matchesRow(row: Row, item: Item): boolean {
  const tags = new Set(row.tags ?? [])
  const byTag = (item.tags ?? []).some((tag) => tags.has(tag))
  return byTag || (row.types ?? []).includes(item.type)
}

function isItem(value: unknown): value is Item {
  if (!value || typeof value !== "object") return false
  const item = value as Record<string, unknown>
  return (
    typeof item.id === "string" &&
    item.id.length > 0 &&
    typeof item.type === "string" &&
    MEDIA_SET.has(item.type)
  )
}

function isRow(value: unknown): value is Row {
  if (!value || typeof value !== "object") return false
  const row = value as Record<string, unknown>
  return (
    typeof row.id === "string" &&
    row.id.length > 0 &&
    typeof row.title === "string"
  )
}

/** Lê a lista de obras de um arquivo (mantém campos extras desconhecidos). */
export function parseItems(content: string, path: string): Item[] {
  const parsed: unknown = JSON.parse(content)
  if (!Array.isArray(parsed)) {
    throw new Error(`${path}: esperava uma lista de obras`)
  }
  const items = parsed.filter(isItem)
  if (items.length !== parsed.length) {
    throw new Error(`${path}: há obras com formato inválido (id/type)`)
  }
  return items
}

/** Lê a lista de fileiras de um arquivo. */
export function parseRows(content: string, path: string): Row[] {
  const parsed: unknown = JSON.parse(content)
  if (!Array.isArray(parsed)) {
    throw new Error(`${path}: esperava uma lista de fileiras`)
  }
  const rows = parsed.filter(isRow)
  if (rows.length !== parsed.length) {
    throw new Error(`${path}: há fileiras com formato inválido (id/title)`)
  }
  return rows
}

/** Serializa um arquivo no mesmo formato versionado (2 espaços + newline). */
export function serialize(data: unknown): string {
  return `${JSON.stringify(data, null, 2)}\n`
}

/** Converte "a, b, a" em ["a", "b"] (trim + sem repetições). */
export function parseTagsInput(value: string): string[] {
  return [...new Set(value.split(",").map((tag) => tag.trim()).filter(Boolean))]
}
