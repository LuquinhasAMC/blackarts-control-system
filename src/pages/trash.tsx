import { useMemo, useState } from "react"
import { RotateCcw, Search, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
import { MEDIA_LABELS, type Item, type MediaType } from "@/lib/data"
import { deleteFromTrash, useTrash, type TrashEntry } from "@/lib/trash"
import { useWorkspace } from "@/lib/workspace"

const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
})

function labelOf(entry: TrashEntry): string {
  return entry.item.title ?? entry.item.id
}

/** Lixeira local: obras excluídas, com restaurar e apagar definitivamente. */
export default function TrashPage() {
  const entries = useTrash()
  const { itemsFor, setItems } = useWorkspace()
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState<Set<string>>(() => new Set())

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return entries
    return entries.filter((entry) =>
      `${entry.item.title ?? ""} ${entry.item.id} ${entry.item.creator ?? ""} ${(entry.item.tags ?? []).join(" ")} ${MEDIA_LABELS[entry.type]}`
        .toLowerCase()
        .includes(term)
    )
  }, [entries, query])

  const visibleKeys = visible.map((entry) => entry.key)
  const allVisibleSelected =
    visibleKeys.length > 0 && visibleKeys.every((key) => selected.has(key))
  const someVisibleSelected = visibleKeys.some((key) => selected.has(key))

  const toggleSelected = (key: string) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const toggleAllVisible = () => {
    setSelected((current) => {
      const next = new Set(current)
      if (allVisibleSelected) {
        for (const key of visibleKeys) next.delete(key)
      } else {
        for (const key of visibleKeys) next.add(key)
      }
      return next
    })
  }

  const restore = (chosen: TrashEntry[]) => {
    if (chosen.length === 0) return

    const byType = new Map<MediaType, Item[]>()
    let alreadyPresent = 0
    for (const entry of chosen) {
      const list = byType.get(entry.type) ?? [...itemsFor(entry.type)]
      if (list.some((item) => item.id === entry.item.id)) {
        alreadyPresent += 1
      } else {
        list.push(entry.item)
      }
      byType.set(entry.type, list)
    }

    for (const [type, list] of byType) setItems(type, list)
    deleteFromTrash(chosen.map((entry) => entry.key))
    setSelected(new Set())

    toast.success(
      chosen.length === 1 ? "Obra restaurada" : `${chosen.length} obras restauradas`,
      {
        description:
          alreadyPresent > 0
            ? `${alreadyPresent} já existia(m) no catálogo. Publique para confirmar.`
            : "Publique para enviar a restauração ao GitHub.",
      }
    )
  }

  const purge = (chosen: TrashEntry[]) => {
    if (chosen.length === 0) return
    if (
      !window.confirm(
        chosen.length === 1
          ? `Apagar "${labelOf(chosen[0])}" definitivamente? Não dá para desfazer.`
          : `Apagar ${chosen.length} obras definitivamente? Não dá para desfazer.`
      )
    ) {
      return
    }
    deleteFromTrash(chosen.map((entry) => entry.key))
    setSelected(new Set())
    toast(
      chosen.length === 1
        ? "Obra apagada definitivamente"
        : `${chosen.length} obras apagadas definitivamente`
    )
  }

  const selectedEntries = entries.filter((entry) => selected.has(entry.key))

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
            placeholder="Buscar na lixeira"
            className="pl-9"
          />
        </div>
        <span className="text-xs text-muted-foreground">
          {query.trim()
            ? `${visible.length} de ${entries.length} obra(s)`
            : `${entries.length} obra(s)`}
        </span>

        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground">
              {selected.size} selecionada(s)
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => restore(selectedEntries)}
            >
              <RotateCcw aria-hidden />
              Restaurar
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => purge(selectedEntries)}
            >
              <Trash2 aria-hidden />
              Apagar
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
                <TableHead className="hidden sm:table-cell">Tipo</TableHead>
                <TableHead className="hidden md:table-cell">
                  Excluída em
                </TableHead>
                <TableHead className="w-24 text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((entry) => (
                <TableRow key={entry.key}>
                  <TableCell>
                    <Checkbox
                      checked={selected.has(entry.key)}
                      onCheckedChange={() => toggleSelected(entry.key)}
                      aria-label={`Selecionar ${labelOf(entry)}`}
                    />
                  </TableCell>
                  <TableCell className="max-w-[22rem]">
                    <div className="flex flex-col">
                      <span className="truncate font-medium">
                        {labelOf(entry)}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {entry.item.id}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Badge variant="secondary">
                      {MEDIA_LABELS[entry.type]}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground tabular-nums md:table-cell">
                    {dateFormat.format(new Date(entry.deletedAt))}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => restore([entry])}
                        title="Restaurar obra"
                        aria-label={`Restaurar ${labelOf(entry)}`}
                      >
                        <RotateCcw aria-hidden />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        className="text-destructive hover:text-destructive"
                        onClick={() => purge([entry])}
                        title="Apagar definitivamente"
                        aria-label={`Apagar ${labelOf(entry)} definitivamente`}
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {visible.length === 0 && (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground md:px-6">
              {entries.length === 0
                ? "A lixeira está vazia. Obras excluídas aparecem aqui (só neste navegador)."
                : "Nenhuma obra corresponde à busca."}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
