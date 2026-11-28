import { useMemo, useState, type FormEvent } from "react"
import { ChevronRight, Plus, Search, Trash2 } from "lucide-react"
import { Link, useNavigate } from "react-router-dom"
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
  matchesRow,
  MEDIA_LABELS,
  MEDIA_TYPES,
  type MediaType,
  type Row,
} from "@/lib/data"
import { useWorkspace } from "@/lib/workspace"
import { cn } from "@/lib/utils"

interface Draft {
  id: string
  title: string
  tags: string[]
  types: MediaType[]
}

const EMPTY_DRAFT: Draft = { id: "", title: "", tags: [], types: [] }

/** Formulário de criação de uma fileira. */
function NewRowDialog({
  open,
  onOpenChange,
  takenIds,
  availableTags,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  takenIds: string[]
  availableTags: string[]
  onSubmit: (row: Row) => void
}) {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [error, setError] = useState<string | null>(null)

  const toggleType = (type: MediaType) =>
    setDraft((current) => ({
      ...current,
      types: current.types.includes(type)
        ? current.types.filter((value) => value !== type)
        : [...current.types, type],
    }))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const id = draft.id.trim()
    const title = draft.title.trim()

    if (!id) {
      setError("O identificador é obrigatório.")
      return
    }
    if (/\s/.test(id)) {
      setError("O identificador não pode conter espaços.")
      return
    }
    if (takenIds.includes(id)) {
      setError("Já existe uma fileira com esse identificador.")
      return
    }
    if (!title) {
      setError("O título da fileira é obrigatório.")
      return
    }

    const tags = [
      ...new Set(draft.tags.map((tag) => tag.trim()).filter(Boolean)),
    ]
    onSubmit({
      id,
      title,
      tags: tags.length > 0 ? tags : undefined,
      types: draft.types.length > 0 ? draft.types : undefined,
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nova fileira</DialogTitle>
          <DialogDescription>
            Será gravada em rows.json. Depois de criar, você continua a edição
            na página da fileira.
          </DialogDescription>
        </DialogHeader>

        <form id="new-row-form" onSubmit={submit} className="flex flex-col gap-4">
          <Field label="Título">
            <Input
              value={draft.title}
              onChange={(event) =>
                setDraft((current) => ({ ...current, title: event.target.value }))
              }
              placeholder="Ex.: Samba de raiz"
              autoFocus
            />
          </Field>

          <Field label="Identificador" hint="Ex.: samba-de-raiz (sem espaços).">
            <Input
              value={draft.id}
              onChange={(event) =>
                setDraft((current) => ({ ...current, id: event.target.value }))
              }
              placeholder="identificador-da-fileira"
              spellCheck={false}
            />
          </Field>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Tags
            </span>
            <TagPicker
              inline
              value={draft.tags}
              options={availableTags}
              onChange={(tags) =>
                setDraft((current) => ({ ...current, tags }))
              }
            />
          </div>

          <Field label="Tipos de mídia" hint="Opcional: obras desses tipos também entram.">
            <div className="flex flex-wrap gap-2">
              {MEDIA_TYPES.map((type) => {
                const active = draft.types.includes(type)
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => toggleType(type)}
                    aria-pressed={active}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {MEDIA_LABELS[type]}
                  </button>
                )
              })}
            </div>
          </Field>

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
          <Button type="submit" form="new-row-form">
            Criar fileira
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Tabela das fileiras (rows.json); cada linha abre a fileira. */
export default function RowsPage() {
  const { rows, setRows, itemsFor, allTags } = useWorkspace()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [query, setQuery] = useState("")

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return rows
    return rows.filter((row) =>
      `${row.title} ${row.id} ${(row.tags ?? []).join(" ")} ${(row.types ?? [])
        .map((type) => MEDIA_LABELS[type])
        .join(" ")}`
        .toLowerCase()
        .includes(term)
    )
  }, [query, rows])

  // Fileiras sem obras correspondentes não dizem muito: mostra quantas
  // obras cada uma alcança com o catálogo atual.
  const reach = useMemo(() => {
    const counts: Record<string, number> = {}
    const items = MEDIA_TYPES.flatMap((type) => itemsFor(type))
    for (const row of rows) {
      counts[row.id] = items.filter((item) => matchesRow(row, item)).length
    }
    return counts
  }, [itemsFor, rows])

  const allVisibleSelected =
    filtered.length > 0 && filtered.every((row) => selected.has(row.id))
  const someVisibleSelected = filtered.some((row) => selected.has(row.id))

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
        for (const row of filtered) next.delete(row.id)
      } else {
        for (const row of filtered) next.add(row.id)
      }
      return next
    })
  }

  const removeSelected = () => {
    if (selected.size === 0) return
    if (
      !window.confirm(
        `Excluir ${selected.size} fileira(s) de rows.json? As alterações só vão ao GitHub ao publicar.`
      )
    ) {
      return
    }
    setRows(rows.filter((row) => !selected.has(row.id)))
    toast("Fileiras removidas", {
      description: `${selected.size} fileira(s) · publique para confirmar.`,
    })
    setSelected(new Set())
  }

  const handleCreate = (row: Row) => {
    setRows([...rows, row])
    toast.success("Fileira criada", {
      description: `${row.title} · publique para enviar ao GitHub.`,
    })
    navigate(`/fileiras/${encodeURIComponent(row.id)}`)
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
            placeholder="Buscar por título, id, tag ou tipo"
            className="pl-9"
          />
        </div>
        <span className="text-xs text-muted-foreground">
          {query.trim()
            ? `${filtered.length} de ${rows.length} fileira(s)`
            : `${rows.length} fileira(s)`}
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
          Nova fileira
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
                  aria-label="Selecionar todas as fileiras"
                />
              </TableHead>
              <TableHead>Fileira</TableHead>
              <TableHead className="hidden md:table-cell">Tipos</TableHead>
              <TableHead className="hidden lg:table-cell">Tags</TableHead>
              <TableHead className="hidden sm:table-cell text-right">
                Obras
              </TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((row) => (
              <TableRow
                key={row.id}
                className="cursor-pointer"
                onClick={() => navigate(`/fileiras/${encodeURIComponent(row.id)}`)}
              >
                <TableCell>
                  <Checkbox
                    checked={selected.has(row.id)}
                    onCheckedChange={() => toggleSelected(row.id)}
                    onClick={(event) => event.stopPropagation()}
                    aria-label={`Selecionar ${row.title}`}
                  />
                </TableCell>
                <TableCell className="max-w-[22rem]">
                  <Link
                    to={`/fileiras/${encodeURIComponent(row.id)}`}
                    className="flex flex-col"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <span className="truncate font-medium">{row.title}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {row.id}
                    </span>
                  </Link>
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  <div className="flex flex-wrap gap-1">
                    {(row.types ?? []).map((type) => (
                      <Badge key={type} variant="outline">
                        {MEDIA_LABELS[type]}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell className="hidden max-w-[18rem] lg:table-cell">
                  <div className="flex flex-wrap gap-1">
                    {(row.tags ?? []).slice(0, 3).map((tag) => (
                      <Badge key={tag} variant="secondary">
                        {tag}
                      </Badge>
                    ))}
                    {(row.tags ?? []).length > 3 && (
                      <span className="text-xs text-muted-foreground">
                        +{(row.tags ?? []).length - 3}
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
                  {reach[row.id] ?? 0}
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

          {filtered.length === 0 && (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground md:px-6">
              {rows.length === 0
                ? "Nenhuma fileira em rows.json. Adicione a primeira."
                : "Nenhuma fileira corresponde à busca."}
            </p>
          )}
        </div>
      </div>

      {creating && (
        <NewRowDialog
          open
          onOpenChange={(open) => {
            if (!open) setCreating(false)
          }}
          takenIds={rows.map((row) => row.id)}
          availableTags={allTags}
          onSubmit={handleCreate}
        />
      )}
    </div>
  )
}
