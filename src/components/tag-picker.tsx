import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Check, Plus, Search, X } from "lucide-react"
import { createPortal } from "react-dom"

import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

/** Comparação de tags sem diferenciar maiúsculas/minúsculas. */
const normalize = (value: string) => value.trim().toLowerCase()

/** Altura máxima da lista flutuante. */
const MAX_LIST_HEIGHT = 224

interface DropdownPosition {
  top: number
  left: number
  width: number
  maxHeight: number
}

/**
 * Seletor de tags: campo com busca que abre uma lista de seleção múltipla
 * com as tags existentes. Se o texto digitado ainda não existir, a lista
 * oferece criá-lo. As tags escolhidas aparecem abaixo do campo.
 *
 * A lista é desenhada em um portal com posição fixa: não entra no fluxo
 * do formulário nem interfere nas colunas.
 */
export function TagPicker({
  value,
  options,
  onChange,
  inline = false,
}: {
  value: string[]
  options: string[]
  onChange: (tags: string[]) => void
  /**
   * Renderiza a lista no próprio fluxo (posição absoluta) em vez do portal
   * fixo. Necessário dentro de diálogos: o Radix bloqueia a rolagem de
   * conteúdo fora do diálogo (portal no body).
   */
  inline?: boolean
}) {
  const [query, setQuery] = useState("")
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState<DropdownPosition | null>(null)
  const [inlinePlacement, setInlinePlacement] = useState<"below" | "above">(
    "below"
  )
  const [inlineMaxHeight, setInlineMaxHeight] = useState(MAX_LIST_HEIGHT)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const selected = useMemo(() => new Set(value), [value])

  // Todas as tags do catálogo + as já escolhidas (para poder desmarcar).
  const all = useMemo(() => {
    const known = new Set(options)
    for (const tag of value) known.add(tag)
    return [...known].sort((a, b) => a.localeCompare(b, "pt-BR"))
  }, [options, value])

  const term = query.trim()
  const matches = useMemo(() => {
    if (!term) return all
    const needle = normalize(term)
    return all.filter((tag) => normalize(tag).includes(needle))
  }, [all, term])

  const alreadyExists = all.some((tag) => normalize(tag) === normalize(term))
  const canCreate = term.length > 0 && !alreadyExists

  const updatePosition = useCallback(() => {
    const input = inputRef.current
    if (!input) return
    const rect = input.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom - 12
    setPosition({
      top: rect.bottom + 4,
      left: rect.left,
      width: rect.width,
      maxHeight: Math.min(MAX_LIST_HEIGHT, Math.max(96, spaceBelow)),
    })
  }, [])

  // Reposiciona a lista junto com a página e fecha ao clicar fora dela.
  useEffect(() => {
    if (!open) {
      setPosition(null)
      return
    }

    if (!inline) {
      updatePosition()
      window.addEventListener("scroll", updatePosition, true)
      window.addEventListener("resize", updatePosition)
    } else {
      // Dentro do diálogo: abre para baixo e, se faltar espaço, para cima,
      // sem estourar a altura disponível (evita criar rolagem no modal).
      const input = inputRef.current
      if (input) {
        const rect = input.getBoundingClientRect()
        const dialog = input.closest('[data-slot="dialog-content"]')
        const bounds = dialog
          ? dialog.getBoundingClientRect()
          : { top: 0, bottom: window.innerHeight }
        const below = bounds.bottom - rect.bottom - 8
        const above = rect.top - bounds.top - 8
        const placement = below < 140 && above > below ? "above" : "below"
        setInlinePlacement(placement)
        setInlineMaxHeight(
          Math.min(MAX_LIST_HEIGHT, Math.max(96, placement === "below" ? below : above))
        )
      }
    }

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (
        !containerRef.current?.contains(target) &&
        !listRef.current?.contains(target)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener("pointerdown", onPointerDown)

    return () => {
      window.removeEventListener("scroll", updatePosition, true)
      window.removeEventListener("resize", updatePosition)
      document.removeEventListener("pointerdown", onPointerDown)
    }
  }, [inline, open, updatePosition])

  const toggle = (tag: string) => {
    onChange(
      selected.has(tag)
        ? value.filter((current) => current !== tag)
        : [...value, tag]
    )
  }

  const create = () => {
    if (!canCreate) return
    onChange([...value, term])
    setQuery("")
  }

  const remove = (tag: string) =>
    onChange(value.filter((current) => current !== tag))

  const list = (
    <div
      ref={listRef}
      id="tag-picker-list"
      role="listbox"
      aria-multiselectable="true"
      style={
        inline
          ? { maxHeight: inlineMaxHeight }
          : {
              top: position?.top,
              left: position?.left,
              width: position?.width,
              maxHeight: position?.maxHeight,
            }
      }
      className={cn(
        "z-50 flex flex-col gap-0.5 overflow-y-auto rounded-lg bg-popover p-1 text-popover-foreground shadow-lg ring-1 ring-foreground/10",
        inline
          ? cn(
              "absolute inset-x-0",
              inlinePlacement === "above"
                ? "bottom-full mb-1"
                : "top-full mt-1"
            )
          : "fixed max-h-56"
      )}
    >
      {canCreate && (
        <button
          type="button"
          onClick={create}
          className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs font-medium transition-colors hover:bg-muted"
        >
          <Plus className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate">Criar tag “{term}”</span>
        </button>
      )}

      {matches.map((tag) => {
        const active = selected.has(tag)
        return (
          <button
            key={tag}
            type="button"
            role="option"
            aria-selected={active}
            onClick={() => toggle(tag)}
            className={cn(
              "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted",
              active && "font-medium"
            )}
          >
            <span
              className={cn(
                "flex size-3.5 shrink-0 items-center justify-center rounded-[3px] border transition-colors",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-input"
              )}
            >
              {active && <Check className="size-2.5" aria-hidden />}
            </span>
            <span className="truncate">{tag}</span>
          </button>
        )
      })}

      {matches.length === 0 && !canCreate && (
        <p className="px-2 py-3 text-xs text-muted-foreground">
          {all.length === 0
            ? "Nenhuma tag no catálogo. Digite para criar a primeira."
            : "Nenhuma tag corresponde à busca."}
        </p>
      )}
    </div>
  )

  return (
    <div ref={containerRef} className="flex flex-col gap-2">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          ref={inputRef}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setOpen(false)
              return
            }
            if (event.key !== "Enter") return
            event.preventDefault()
            if (canCreate) create()
            else if (matches.length > 0) toggle(matches[0])
          }}
          placeholder="Buscar ou criar tag"
          className="rounded-lg pl-9"
          spellCheck={false}
          role="combobox"
          aria-expanded={open}
          aria-controls="tag-picker-list"
          aria-autocomplete="list"
        />

        {open && inline && list}
      </div>

      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((tag) => (
            <Badge key={tag} variant="secondary" className="gap-0.5 pr-0.5">
              {tag}
              <button
                type="button"
                onClick={() => remove(tag)}
                className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
                aria-label={`Remover a tag ${tag}`}
              >
                <X className="size-2.5" aria-hidden />
              </button>
            </Badge>
          ))}
        </div>
      )}

      {open && !inline && position && createPortal(list, document.body)}
    </div>
  )
}
