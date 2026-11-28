import { useState } from "react"
import { ArrowLeft, Save, Trash2 } from "lucide-react"
import { Link, Navigate, useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"

import { Field } from "@/components/form-field"
import { TagPicker } from "@/components/tag-picker"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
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

function toDraft(row: Row): Draft {
  return {
    id: row.id,
    title: row.title,
    tags: row.tags ?? [],
    types: row.types ?? [],
  }
}

/** Rota /fileiras/:id — encontra a fileira em rows.json. */
export default function RowDetailPage() {
  const { id } = useParams()
  const { rows } = useWorkspace()

  if (!id) return <Navigate to="/fileiras" replace />

  const rowId = decodeURIComponent(id)
  const row = rows.find((current) => current.id === rowId)

  if (!row) {
    return (
      <div className="flex flex-col items-start gap-3">
        <h1 className="text-xl font-semibold tracking-tight">
          Fileira não encontrada
        </h1>
        <p className="text-sm text-muted-foreground">
          {rowId} não existe em rows.json.
        </p>
        <Button variant="outline" asChild>
          <Link to="/fileiras">
            <ArrowLeft aria-hidden />
            Voltar para Fileiras
          </Link>
        </Button>
      </div>
    )
  }

  return <RowDetail key={row.id} row={row} />
}

/** Edição da fileira: só campos e ações. O caminho fica no breadcrumb. */
function RowDetail({ row }: { row: Row }) {
  const { rows, setRows, allTags } = useWorkspace()
  const navigate = useNavigate()
  const [draft, setDraft] = useState<Draft>(() => toDraft(row))
  const [error, setError] = useState<string | null>(null)

  const initial = toDraft(row)
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial)

  const update = (patch: Partial<Draft>) =>
    setDraft((current) => ({ ...current, ...patch }))

  const toggleType = (type: MediaType) =>
    setDraft((current) => ({
      ...current,
      types: current.types.includes(type)
        ? current.types.filter((value) => value !== type)
        : [...current.types, type],
    }))

  const reset = () => {
    setDraft(initial)
    setError(null)
  }

  const save = () => {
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
    if (rows.some((current) => current.id === id && current.id !== row.id)) {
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
    const next: Row = {
      ...row,
      id,
      title,
      tags: tags.length > 0 ? tags : undefined,
      types: draft.types.length > 0 ? draft.types : undefined,
    }

    setRows(rows.map((current) => (current.id === row.id ? next : current)))
    setDraft(toDraft(next))
    setError(null)
    toast.success("Fileira atualizada", {
      description: `${next.title} · publique para enviar ao GitHub.`,
    })

    if (next.id !== row.id) {
      navigate(`/fileiras/${encodeURIComponent(next.id)}`, { replace: true })
    }
  }

  const remove = () => {
    if (!window.confirm(`Excluir a fileira "${row.title}" de rows.json?`)) return
    setRows(rows.filter((current) => current.id !== row.id))
    toast("Fileira removida", {
      description: `${row.title} · publique para confirmar.`,
    })
    navigate("/fileiras", { replace: true })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="sticky top-0 z-10 flex items-center gap-2 bg-card p-3 md:p-4">
        <Button
          variant="ghost"
          size="icon-sm"
          asChild
          aria-label="Voltar para a lista"
        >
          <Link to="/fileiras">
            <ArrowLeft aria-hidden />
          </Link>
        </Button>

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
            aria-label="Excluir fileira"
            title="Excluir fileira"
          >
            <Trash2 aria-hidden />
          </Button>
        </div>
      </div>

      <div className="w-full columns-1 gap-x-8 px-4 pt-1 pb-6 sm:columns-2 md:px-6 xl:columns-3">
        <div className="mb-4 break-inside-avoid">
          <Field label="Título">
            <Input
              value={draft.title}
              onChange={(event) => update({ title: event.target.value })}
              placeholder="Ex.: Samba de raiz"
              className="rounded-lg"
            />
          </Field>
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

        <div className="mb-4 flex flex-col gap-1.5 break-inside-avoid">
          <span className="text-xs font-medium text-muted-foreground">
            Tags
          </span>
          <TagPicker
            value={draft.tags}
            options={allTags}
            onChange={(tags) => update({ tags })}
          />
        </div>

        <div className="mb-4 flex flex-col gap-1.5 break-inside-avoid">
          <span className="text-xs font-medium text-muted-foreground">
            Tipos de mídia
          </span>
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
        </div>
      </div>

      {error && (
        <p className="mx-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive md:mx-6">
          {error}
        </p>
      )}
    </div>
  )
}
