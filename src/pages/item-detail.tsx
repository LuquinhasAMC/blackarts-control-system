import { useRef, useState } from "react"
import { ArrowLeft, Download, Loader2, Save, Trash2 } from "lucide-react"
import { Link, Navigate, useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"

import { Field } from "@/components/form-field"
import {
  fetchArchiveItem,
  identifierFromUrl,
  type ArchiveItemInfo,
} from "@/lib/archive"
import { TagPicker } from "@/components/tag-picker"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  filePath,
  isMediaType,
  MEDIA_LABELS,
  type Item,
  type MediaType,
} from "@/lib/data"
import { appItemUrl } from "@/lib/links"
import { addToTrash } from "@/lib/trash"
import { useWorkspace } from "@/lib/workspace"
import { cn } from "@/lib/utils"

interface Draft {
  id: string
  title: string
  creator: string
  year: string
  tags: string[]
  url: string
}

/** Campo que o botão de puxar informações preenche ("all" = todos). */
type PullTarget = "all" | "title" | "creator" | "year" | "tags"

/** Abas da edição: formulário e as duas páginas da obra. */
type DetailTab = "editor" | "archive" | "app"

const TABS: { value: DetailTab; label: string }[] = [
  { value: "editor", label: "Editor" },
  { value: "archive", label: "Internet Archive" },
  { value: "app", label: "BlackArts" },
]

function toDraft(item: Item): Draft {
  return {
    id: item.id,
    title: item.title ?? "",
    creator: item.creator ?? "",
    year: item.year ?? "",
    tags: item.tags ?? [],
    url: item.url,
  }
}

/** Rota /catalogo/:type/:id — encontra a obra no catálogo carregado. */
export default function ItemDetailPage() {
  const { type: rawType, id } = useParams()
  const { itemsFor } = useWorkspace()

  if (!isMediaType(rawType) || !id) {
    return <Navigate to="/catalogo/audio" replace />
  }

  const itemId = decodeURIComponent(id)
  const item = itemsFor(rawType).find((current) => current.id === itemId)

  if (!item) {
    return <MissingRecord type={rawType} id={itemId} />
  }

  return <ItemDetail key={`${rawType}:${item.id}`} type={rawType} item={item} />
}

function MissingRecord({ type, id }: { type: MediaType; id: string }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <h1 className="text-xl font-semibold tracking-tight">Obra não encontrada</h1>
      <p className="text-sm text-muted-foreground">
        {id} não existe em {filePath(type)}.
      </p>
      <Button variant="outline" asChild>
        <Link to={`/catalogo/${type}`}>
          <ArrowLeft aria-hidden />
          Voltar para {MEDIA_LABELS[type]}
        </Link>
      </Button>
    </div>
  )
}

/** Edição da obra: só campos e ações. O caminho fica no breadcrumb. */
function ItemDetail({ type, item }: { type: MediaType; item: Item }) {
  const { itemsFor, setItems, allTags } = useWorkspace()
  const navigate = useNavigate()
  const [draft, setDraft] = useState<Draft>(() => toDraft(item))
  const [error, setError] = useState<string | null>(null)
  const [pulling, setPulling] = useState<PullTarget | null>(null)
  const [tab, setTab] = useState<DetailTab>("editor")
  const archiveCache = useRef<{
    identifier: string
    info: ArchiveItemInfo
  } | null>(null)

  const items = itemsFor(type)
  const initial = toDraft(item)
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial)

  const update = (patch: Partial<Draft>) =>
    setDraft((current) => ({ ...current, ...patch }))

  const reset = () => {
    setDraft(initial)
    setError(null)
  }

  const save = () => {
    const id = draft.id.trim()

    if (!id) {
      setError("O identificador é obrigatório.")
      return
    }
    if (/\s/.test(id)) {
      setError("O identificador não pode conter espaços.")
      return
    }
    if (items.some((current) => current.id === id && current.id !== item.id)) {
      setError("Já existe uma obra com esse identificador neste arquivo.")
      return
    }

    const tags = [
      ...new Set(draft.tags.map((tag) => tag.trim()).filter(Boolean)),
    ]
    const next: Item = {
      ...item,
      id,
      url: draft.url.trim() || `https://archive.org/details/${id}`,
      title: draft.title.trim() || undefined,
      creator: draft.creator.trim() || undefined,
      year: draft.year.trim() || undefined,
      tags: tags.length > 0 ? tags : undefined,
    }

    setItems(
      type,
      items.map((current) => (current.id === item.id ? next : current))
    )
    setDraft(toDraft(next))
    setError(null)
    toast.success("Obra atualizada", {
      description: `${next.title ?? next.id} · publique para enviar ao GitHub.`,
    })

    if (next.id !== item.id) {
      navigate(`/catalogo/${type}/${encodeURIComponent(next.id)}`, {
        replace: true,
      })
    }
  }

  const archiveIdentifier = identifierFromUrl(draft.url)
  const typedUrl = draft.url.trim()
  const archiveUrl = /^https?:\/\//i.test(typedUrl)
    ? typedUrl
    : archiveIdentifier
      ? `https://archive.org/details/${encodeURIComponent(archiveIdentifier)}`
      : null
  const identifier = draft.id.trim() || archiveIdentifier
  const pageUrl =
    tab === "archive"
      ? archiveUrl
      : tab === "app" && identifier
        ? appItemUrl(identifier)
        : null

  /** Uma requisição por identificador; os campos seguintes usam o cache. */
  const loadArchiveInfo = async (identifier: string) => {
    if (archiveCache.current?.identifier === identifier) {
      return archiveCache.current.info
    }
    const info = await fetchArchiveItem(identifier)
    archiveCache.current = { identifier, info }
    return info
  }

  const pullInformation = async (target: PullTarget) => {
    if (!archiveIdentifier) return
    setPulling(target)
    try {
      const info = await loadArchiveInfo(archiveIdentifier)
      setDraft((current) => {
        if (target === "title") {
          return { ...current, title: info.title ?? current.title }
        }
        if (target === "creator") {
          return { ...current, creator: info.creator ?? current.creator }
        }
        if (target === "year") {
          return { ...current, year: info.year ?? current.year }
        }
        if (target === "tags") {
          return {
            ...current,
            tags: [...new Set([...current.tags, ...info.tags])],
          }
        }
        return {
          ...current,
          id: current.id.trim() || info.identifier,
          title: info.title ?? current.title,
          creator: info.creator ?? current.creator,
          year: info.year ?? current.year,
          tags: [...new Set([...current.tags, ...info.tags])],
        }
      })
      toast.success(
        target === "all"
          ? "Informações puxadas do Internet Archive"
          : "Campo preenchido pelo Internet Archive",
        { description: info.title ?? archiveIdentifier }
      )
    } catch (cause) {
      toast.error("Não foi possível puxar as informações", {
        description:
          cause instanceof Error ? cause.message : "Erro inesperado.",
      })
    } finally {
      setPulling(null)
    }
  }

  const pullButton = (target: Exclude<PullTarget, "all">, label: string) => (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      onClick={() => void pullInformation(target)}
      disabled={!archiveIdentifier || pulling !== null}
      title={`Puxar ${label} do Internet Archive`}
      aria-label={`Puxar ${label} do Internet Archive`}
    >
      {pulling === target ? (
        <Loader2 className="animate-spin" aria-hidden />
      ) : (
        <Download aria-hidden />
      )}
    </Button>
  )

  const remove = () => {
    const label = item.title ?? item.id
    if (!window.confirm(`Excluir "${label}" de ${filePath(type)}?`)) return
    addToTrash([{ type, item }])
    setItems(
      type,
      items.filter((current) => current.id !== item.id)
    )
    toast("Obra movida para a lixeira", {
      description: `${label} · publique para confirmar.`,
    })
    navigate(`/catalogo/${type}`, { replace: true })
  }

  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 flex-col",
        tab === "editor" ? "overflow-y-auto" : "overflow-hidden"
      )}
    >
      <div className="sticky top-0 z-10 flex items-center gap-2 bg-card p-3 md:p-4">
        <Button
          variant="ghost"
          size="icon-sm"
          asChild
          aria-label="Voltar para a lista"
        >
          <Link to={`/catalogo/${type}`}>
            <ArrowLeft aria-hidden />
          </Link>
        </Button>

        <div className="flex items-center rounded-full bg-muted/60 p-0.5">
          {TABS.map((entry) => (
            <button
              key={entry.value}
              type="button"
              onClick={() => setTab(entry.value)}
              aria-pressed={tab === entry.value}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors",
                tab === entry.value
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {entry.label}
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={reset} disabled={!dirty}>
            Descartar
          </Button>
          <Button size="sm" onClick={save} disabled={!dirty}>
            <Save aria-hidden />
            Salvar
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-destructive hover:text-destructive"
            onClick={remove}
            aria-label="Excluir obra"
            title="Excluir obra"
          >
            <Trash2 aria-hidden />
          </Button>
        </div>
      </div>

      <div className={cn("contents", tab !== "editor" && "hidden")}>
      <div className="w-full columns-1 gap-x-8 px-4 pt-1 pb-6 sm:columns-2 md:px-6 xl:columns-3">
        <div className="mb-4 break-inside-avoid">
          <Field label="Título" action={pullButton("title", "o título")}>
            <Input
              value={draft.title}
              onChange={(event) => update({ title: event.target.value })}
              placeholder="Título exibido no catálogo"
              className="rounded-lg"
            />
          </Field>
        </div>

        <Field
          label="Criador"
          className="mb-4 break-inside-avoid"
          action={pullButton("creator", "o criador")}
        >
          <Input
            value={draft.creator}
            onChange={(event) => update({ creator: event.target.value })}
            placeholder="Artista ou autor"
            className="rounded-lg"
          />
        </Field>

        <Field
          label="Ano"
          className="mb-4 break-inside-avoid"
          action={pullButton("year", "o ano")}
        >
          <Input
            value={draft.year}
            onChange={(event) => update({ year: event.target.value })}
            placeholder="1976"
            inputMode="numeric"
            className="rounded-lg"
          />
        </Field>

        <div className="mb-4 flex flex-col gap-1.5 break-inside-avoid">
          <span className="flex min-h-5 items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Tags
            </span>
            {pullButton("tags", "as tags")}
          </span>
          <TagPicker
            value={draft.tags}
            options={allTags}
            onChange={(tags) => update({ tags })}
          />
        </div>

        <div className="mb-4 break-inside-avoid">
          <Field label="Identificador">
            <Input
              value={draft.id}
              onChange={(event) => update({ id: event.target.value })}
              spellCheck={false}
              className="rounded-lg font-mono text-xs"
            />
          </Field>
        </div>

        <div className="mb-4 flex flex-col gap-2 break-inside-avoid">
          <Field label="URL">
            <Input
              value={draft.url}
              onChange={(event) => update({ url: event.target.value })}
              placeholder="https://archive.org/details/..."
              className="rounded-lg"
            />
          </Field>

          {archiveIdentifier && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 truncate font-mono text-[11px] text-muted-foreground">
                {archiveIdentifier}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void pullInformation("all")}
                disabled={pulling !== null}
              >
                {pulling === "all" ? (
                  <Loader2 className="animate-spin" aria-hidden />
                ) : (
                  <Download aria-hidden />
                )}
                Puxar informações
              </Button>
            </div>
          )}
        </div>
      </div>

      {error && (
        <p className="mx-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive md:mx-6">
          {error}
        </p>
      )}
      </div>

      {tab !== "editor" && (
        <div className="min-h-0 flex-1">
          {pageUrl ? (
            <iframe
              src={pageUrl}
              title={draft.title || item.id}
              className="size-full bg-background"
            />
          ) : (
            <div className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">
              Informe a URL da obra no editor para ver a página aqui.
            </div>
          )}
        </div>
      )}
    </div>
  )
}
