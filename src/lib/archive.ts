/**
 * Cliente mínimo da API de metadados do Internet Archive, usado para
 * preencher título/criador/ano/tags a partir da URL da obra.
 */

const METADATA_URL = "https://archive.org/metadata"
const REQUEST_TIMEOUT_MS = 15_000

export interface ArchiveItemInfo {
  identifier: string
  title?: string
  creator?: string
  year?: string
  tags: string[]
}

/** Aceita a URL da obra (details/download/metadata) ou o próprio id. */
export function identifierFromUrl(value: string): string | null {
  const input = value.trim()
  if (!input) return null

  const match = input.match(
    /archive\.org\/(?:details|download|metadata|embed)\/([^/?#\s]+)/i
  )
  if (match) return decodeURIComponent(match[1])

  if (/^https?:\/\//i.test(input) || /[\s/]/.test(input)) return null
  // Campo com apenas o identificador do item.
  return decodeURIComponent(input)
}

/** Primeiro valor textual de um campo (string, número ou lista). */
function firstString(value: unknown): string | undefined {
  if (typeof value === "string") {
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : undefined
  }
  if (typeof value === "number") return String(value)
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = firstString(entry)
      if (found) return found
    }
  }
  return undefined
}

/** Junta criadores/assuntos que vêm como string ou lista de strings. */
function joinValues(value: unknown, separator: string): string | undefined {
  if (typeof value === "string") {
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : undefined
  }
  if (Array.isArray(value)) {
    const parts = value
      .map((entry) => (typeof entry === "string" ? entry.trim() : ""))
      .filter(Boolean)
    return parts.length > 0 ? parts.join(separator) : undefined
  }
  return undefined
}

/** Tags a partir de `subject` (lista ou texto separado por ; ou ,). */
function tagsFromSubject(value: unknown): string[] {
  const raw = Array.isArray(value)
    ? value.flatMap((entry) => (typeof entry === "string" ? [entry] : []))
    : typeof value === "string"
      ? value.split(/[;,]/)
      : []

  return [
    ...new Set(
      raw
        .map((tag) => tag.trim())
        .filter((tag) => tag.length > 0)
    ),
  ]
}

function yearFrom(metadata: Record<string, unknown>): string | undefined {
  const direct = firstString(metadata.year)
  if (direct) {
    const match = direct.match(/\d{4}/)
    return match ? match[0] : direct
  }
  const date = firstString(metadata.date) ?? firstString(metadata.publicdate)
  const match = date?.match(/\d{4}/)
  return match ? match[0] : undefined
}

/** Busca os metadados do item e devolve só o que preenche a obra. */
export async function fetchArchiveItem(
  identifier: string
): Promise<ArchiveItemInfo> {
  const controller = new AbortController()
  const timeout = setTimeout(
    () => controller.abort(new Error("timeout")),
    REQUEST_TIMEOUT_MS
  )

  try {
    const response = await fetch(
      `${METADATA_URL}/${encodeURIComponent(identifier)}`,
      { signal: controller.signal, headers: { Accept: "application/json" } }
    )

    if (response.status === 404) {
      throw new Error("Item não encontrado no Internet Archive.")
    }
    if (!response.ok) {
      throw new Error(
        `A API do Internet Archive respondeu com status ${response.status}.`
      )
    }

    const data = (await response.json()) as {
      metadata?: Record<string, unknown>
    }
    const metadata = data.metadata
    if (!metadata) {
      throw new Error("O Internet Archive não devolveu metadados deste item.")
    }

    return {
      identifier: firstString(metadata.identifier) ?? identifier,
      title: firstString(metadata.title),
      creator: joinValues(metadata.creator, ", "),
      year: yearFrom(metadata),
      tags: tagsFromSubject(metadata.subject),
    }
  } finally {
    clearTimeout(timeout)
  }
}
