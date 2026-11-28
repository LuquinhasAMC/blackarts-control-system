import {
  AudioLines,
  BookOpen,
  Clapperboard,
  GitBranch,
  Image,
  PanelLeft,
  Rows3,
  Settings,
  Trash2,
  type LucideIcon,
} from "lucide-react"
import { Link, NavLink } from "react-router-dom"

import { Button } from "@/components/ui/button"
import { MEDIA_LABELS, MEDIA_TYPES, type MediaType } from "@/lib/data"
import { repoLabel, repoUrl, useRepo } from "@/lib/repo"
import { useTrash } from "@/lib/trash"
import { useWorkspace } from "@/lib/workspace"
import { cn } from "@/lib/utils"

// Mesmos ícones usados pelo app BlackArts para identificar cada mídia.
const MEDIA_ICONS: Record<MediaType, LucideIcon> = {
  audio: AudioLines,
  video: Clapperboard,
  image: Image,
  text: BookOpen,
}

const CATALOG = MEDIA_TYPES.map((type) => ({
  to: `/catalogo/${type}`,
  label: MEDIA_LABELS[type],
  icon: MEDIA_ICONS[type],
  type,
}))

interface SidebarProps {
  collapsed: boolean
  mobileOpen: boolean
  onCloseMobile: () => void
  onToggleCollapsed: () => void
}

/** Barra lateral: catálogo por mídia, fileiras e configurações. */
export function Sidebar({
  collapsed,
  mobileOpen,
  onCloseMobile,
  onToggleCollapsed,
}: SidebarProps) {
  const { itemsFor, rows } = useWorkspace()
  const trash = useTrash()
  const repo = useRepo()

  return (
    <>
      <div
        aria-hidden
        onClick={onCloseMobile}
        className={cn(
          "fixed inset-0 z-40 bg-background/70 backdrop-blur-sm md:hidden",
          mobileOpen ? "block" : "hidden"
        )}
      />

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col bg-background transition-[width,transform] duration-200 md:sticky md:top-0 md:h-dvh md:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
          collapsed ? "md:w-[4.25rem]" : "md:w-64"
        )}
      >
        <div
          className={cn(
            "flex h-14 items-center gap-2 px-2",
            collapsed && "md:justify-center md:px-0"
          )}
        >
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0 md:hidden"
            onClick={onCloseMobile}
            aria-label="Fechar barra lateral"
          >
            <PanelLeft aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="hidden shrink-0 md:inline-flex"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? "Expandir barra lateral" : "Recolher barra lateral"}
          >
            <PanelLeft aria-hidden />
          </Button>
          <Link
            to="/catalogo/audio"
            onClick={onCloseMobile}
            className={cn("min-w-0", collapsed && "md:hidden")}
            aria-label="Control System"
          >
            <span className="block truncate text-sm font-semibold">
              Control System
            </span>
          </Link>
        </div>

        <nav className="flex flex-1 flex-col gap-5 overflow-y-auto p-2">
          <div className="flex flex-col gap-0.5">
            <p
              className={cn(
                "px-2 pb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase",
                collapsed && "md:hidden"
              )}
            >
              Catálogo
            </p>

            {CATALOG.map((entry) => (
              <NavItem
                key={entry.to}
                to={entry.to}
                label={entry.label}
                icon={entry.icon}
                count={itemsFor(entry.type).length}
                collapsed={collapsed}
                onNavigate={onCloseMobile}
              />
            ))}

            <NavItem
              to="/fileiras"
              label="Fileiras"
              icon={Rows3}
              count={rows.length}
              collapsed={collapsed}
              onNavigate={onCloseMobile}
            />
          </div>

          <div className="h-px shrink-0 bg-border" aria-hidden />

          <div className="flex flex-col gap-0.5">
            <p
              className={cn(
                "px-2 pb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase",
                collapsed && "md:hidden"
              )}
            >
              Sistema
            </p>
            <NavItem
              to="/configuracoes"
              label="Configurações"
              icon={Settings}
              collapsed={collapsed}
              onNavigate={onCloseMobile}
            />
            <NavItem
              to="/lixeira"
              label="Lixeira"
              icon={Trash2}
              count={trash.length}
              collapsed={collapsed}
              onNavigate={onCloseMobile}
            />
          </div>
        </nav>

        <div className="mx-2 h-px shrink-0 bg-border" aria-hidden />

        <div className="p-2">
          <a
            href={repoUrl(repo)}
            target="_blank"
            rel="noreferrer"
            title={repoLabel(repo)}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-2 py-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
              collapsed && "md:justify-center md:px-0"
            )}
          >
            <GitBranch className="size-4 shrink-0" aria-hidden />
            <span className={cn("truncate", collapsed && "md:hidden")}>
              {repoLabel(repo)}
            </span>
          </a>
        </div>
      </aside>
    </>
  )
}

function NavItem({
  to,
  label,
  icon: Icon,
  count,
  collapsed,
  onNavigate,
}: {
  to: string
  label: string
  icon: LucideIcon
  count?: number
  collapsed: boolean
  onNavigate: () => void
}) {
  return (
    <NavLink
      to={to}
      title={label}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          "flex h-9 items-center gap-2.5 rounded-lg px-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
          isActive && "bg-muted font-medium text-foreground",
          collapsed && "md:justify-center md:px-0"
        )
      }
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className={cn("truncate", collapsed && "md:hidden")}>{label}</span>
      {typeof count === "number" && (
        <span
          className={cn(
            "ml-auto text-xs text-muted-foreground tabular-nums",
            collapsed && "md:hidden"
          )}
        >
          {count}
        </span>
      )}
    </NavLink>
  )
}
