import { useMemo, useRef, useState, type FormEvent } from "react"
import { ChevronRight, Download, Loader2, Plus, Search, Trash2 } from "lucide-react"
import { Link, Navigate, useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"

import { Field } from "@/components/form-field"
import { TagPicker } from "@/components/tag-picker"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  fetchArchiveItem,
  identifierFromUrl,
  type ArchiveItemInfo,
} from "@/lib/archive"
import {
  filePath,
  isMediaType,
  MEDIA_LABELS,
  type Item,
  type MediaType,
} from "@/lib/data"
import { addToTrash } from "@/lib/trash"
import { useWorkspace } from "@/lib/workspace"

interface Draft {
  id: string
  title: string
  creator: string
  year: string
  tags: string[]
  url: string
}

const EMPTY_DRAFT: Draft = {
  id: "",
  title: "",
  creator: "",
  year: "",
  tags: [],
  url: "",
}

/** Campo que o botão de puxar informações preenche ("all" = todos). */
type PullTarget = "all" | "title" | "creator" | "year" | "tags"

/** Formulário de criação de uma obra, com validação básica. */
function NewItemDialog({
  open,
  onOpenChange,
  type,
  takenIds,
  availableTags,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  type: MediaType
  takenIds: string[]
  availableTags: string[]
  onSubmit: (item: Item) => void
}) {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [error, setError] = useState<string | null>(null)
  const [pulling, setPulling] = useState<PullTarget | null>(null)
  const archiveCache = useRef<{
    identifier: string
    info: ArchiveItemInfo
  } | null>(null)

  const update = (patch: Partial<Draft>) =>
    setDraft((current) => ({ ...current, ...patch }))

  const archiveIdentifier = identifierFromUrl(draft.url)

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

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const id = draft.id.trim()

    if (!id) {
      setError("O identificador é obrigatório.")
      return
    }
    if (/\s/.test(id)) {
      setError("O identificador não pode conter espaços.")
      return
    }
    if (takenIds.includes(id)) {
      setError("Já existe uma obra com esse identificador neste arquivo.")
      return
    }

    const tags = [...new Set(draft.tags.map((tag) => tag.trim()).filter(Boolean))]
    onSubmit({
      id,
      type,
      url: draft.url.trim() || `https://archive.org/details/${id}`,
      title: draft.title.trim() || undefined,
      creator: draft.creator.trim() || undefined,
      year: draft.year.trim() || undefined,
      tags: tags.length > 0 ? tags : undefined,
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nova obra</DialogTitle>
          <DialogDescription>
            {MEDIA_LABELS[type]} · será gravada em {filePath(type)}. Depois de
            criar, você continua a edição na página da obra.
          </DialogDescription>
        </DialogHeader>

        <form id="new-item-form" onSubmit={submit} className="flex flex-col gap-4">
          <Field
            label="Identificador no Internet Archive"
            hint="Ex.: 01CartolaOMundoEUmMoinho (sem espaços)."
          >
            <Input
              value={draft.id}
              onChange={(event) => update({ id: event.target.value })}
              placeholder="identificador-do-item"
              autoFocus
              spellCheck={false}
            />
          </Field>

          <Field label="Título" action={pullButton("title", "o título")}>
            <Input
              value={draft.title}
              onChange={(event) => update({ title: event.target.value })}
              placeholder="Título exibido no catálogo"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Criador" action={pullButton("creator", "o criador")}>
              <Input
                value={draft.creator}
                onChange={(event) => update({ creator: event.target.value })}
                placeholder="Artista ou autor"
              />
            </Field>
            <Field label="Ano" action={pullButton("year", "o ano")}>
              <Input
                value={draft.year}
                onChange={(event) => update({ year: event.target.value })}
                placeholder="1976"
                inputMode="numeric"
              />
            </Field>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="flex min-h-5 items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                Tags
              </span>
              {pullButton("tags", "as tags")}
            </span>
            <TagPicker
              inline
              value={draft.tags}
              options={availableTags}
              onChange={(tags) => update({ tags })}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Field
              label="URL"
              hint="Em branco: gera a página do item no Internet Archive."
            >
              <Input
                value={draft.url}
                onChange={(event) => update({ url: event.target.value })}
                placeholder="https://archive.org/details/..."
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

          {error && <p className="text-sm text-destructive">{error}</p>}
        </form>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" form="new-item-form">
            Criar obra
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Tabela de obras de um tipo de mídia; cada linha abre a obra. */
export default function ItemsPage() {
  const { type: rawType } = useParams()
  if (!isMediaType(rawType)) return <Navigate to="/catalogo/audio" replace />
  return <ItemsTable key={rawType} type={rawType} />
}

function ItemsTable({ type }: { type: MediaType }) {
  const { itemsFor, setItems, allTags } = useWorkspace()
  const navigate = useNavigate()
  const [query, setQuery] = useState("")
  const [creating, setCreating] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())

  const all = itemsFor(type)

  const items = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return all
    return all.filter((item) =>
      `${item.title ?? ""} ${item.id} ${item.creator ?? ""} ${(item.tags ?? []).join(" ")}`
        .toLowerCase()
        .includes(term)
    )
  }, [all, query])

  const visibleIds = items.map((item) => item.id)
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selected.has(id))
  const someVisibleSelected = visibleIds.some((id) => selected.has(id))

  const toggleSelected = (id: string) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleAllVisible = () => {
    setSelected((current) => {
      const next = new Set(current)
      if (allVisibleSelected) {
        for (const id of visibleIds) next.delete(id)
      } else {
        for (const id of visibleIds) next.add(id)
      }
      return next
    })
  }

  const removeSelected = () => {
    if (selected.size === 0) return
    if (
      !window.confirm(
        `Excluir ${selected.size} obra(s) de ${filePath(type)}? As alterações só vão ao GitHub ao publicar.`
      )
    ) {
      return
    }
    const removed = all.filter((item) => selected.has(item.id))
    addToTrash(removed.map((item) => ({ type, item })))
    setItems(
      type,
      all.filter((item) => !selected.has(item.id))
    )
    toast("Obras movidas para a lixeira", {
      description: `${removed.length} obra(s) · publique para confirmar.`,
    })
    setSelected(new Set())
  }

  const handleCreate = (item: Item) => {
    setItems(type, [...all, item])
    toast.success("Obra criada", {
      description: `${item.title ?? item.id} · publique para enviar ao GitHub.`,
    })
    navigate(`/catalogo/${type}/${encodeURIComponent(item.id)}`)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 p-3 md:p-4">
        <div className="relative w-full max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por título, id, criador ou tag"
            className="pl-9"
          />
        </div>
        <span className="text-xs text-muted-foreground">
          {query.trim()
            ? `${items.length} de ${all.length} obra(s)`
            : `${all.length} obra(s)`}
        </span>

        {selected.size > 0 && (
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground">
              {selected.size} selecionada(s)
            </span>
            <Button variant="destructive" size="sm" onClick={removeSelected}>
              <Trash2 aria-hidden />
              Excluir
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelected(new Set())}
            >
              Limpar
            </Button>
          </div>
        )}

        <Button className="ml-auto" onClick={() => setCreating(true)}>
          <Plus aria-hidden />
          Nova obra
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pb-4 [&_td]:px-4 [&_th]:px-4 md:[&_td]:px-6 md:[&_th]:px-6">
        <div className="overflow-hidden rounded-lg">
          <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-10">
                <Checkbox
                  checked={
                    allVisibleSelected
                      ? true
                      : someVisibleSelected
                        ? "indeterminate"
                        : false
                  }
                  onCheckedChange={toggleAllVisible}
                  aria-label="Selecionar todas as obras visíveis"
                />
              </TableHead>
              <TableHead>Obra</TableHead>
              <TableHead className="hidden md:table-cell">Criador</TableHead>
              <TableHead className="hidden sm:table-cell">Ano</TableHead>
              <TableHead className="hidden lg:table-cell">Tags</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow
                key={item.id}
                className="cursor-pointer"
                onClick={() =>
                  navigate(`/catalogo/${type}/${encodeURIComponent(item.id)}`)
                }
              >
                <TableCell>
                  <Checkbox
                    checked={selected.has(item.id)}
                    onCheckedChange={() => toggleSelected(item.id)}
                    onClick={(event) => event.stopPropagation()}
                    aria-label={`Selecionar ${item.title ?? item.id}`}
                  />
                </TableCell>
                <TableCell className="max-w-[22rem]">
                  <Link
                    to={`/catalogo/${type}/${encodeURIComponent(item.id)}`}
                    className="flex flex-col"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <span className="truncate font-medium">
                      {item.title ?? item.id}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {item.id}
                    </span>
                  </Link>
                </TableCell>
                <TableCell className="hidden max-w-[12rem] truncate text-muted-foreground md:table-cell">
                  {item.creator ?? "—"}
                </TableCell>
                <TableCell className="hidden text-muted-foreground tabular-nums sm:table-cell">
                  {item.year ?? "—"}
                </TableCell>
                <TableCell className="hidden lg:table-cell">
                  <div className="flex flex-wrap gap-1">
                    {(item.tags ?? []).slice(0, 3).map((tag) => (
                      <Badge key={tag} variant="secondary">
                        {tag}
                      </Badge>
                    ))}
                    {(item.tags ?? []).length > 3 && (
                      <span className="text-xs text-muted-foreground">
                        +{(item.tags ?? []).length - 3}
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <ChevronRight
                    className="size-4 text-muted-foreground"
                    aria-hidden
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          </Table>

          {items.length === 0 && (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground md:px-6">
              {all.length === 0
                ? `Nenhuma obra em ${filePath(type)}. Adicione a primeira.`
                : "Nenhuma obra corresponde à busca."}
            </p>
          )}
        </div>
      </div>

      {creating && (
        <NewItemDialog
          open
          onOpenChange={(open) => {
            if (!open) setCreating(false)
          }}
          type={type}
          takenIds={all.map((item) => item.id)}
          availableTags={allTags}
          onSubmit={handleCreate}
        />
      )}
    </div>
  )
}
