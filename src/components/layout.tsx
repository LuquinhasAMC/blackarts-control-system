import { useEffect, useMemo, useState } from "react"
import { Link, Outlet, useLocation } from "react-router-dom"
import {
  ChevronRight,
  FilePlus2,
  Loader2,
  Menu,
  RefreshCw,
  Save,
  TriangleAlert,
} from "lucide-react"

import { Sidebar } from "@/components/sidebar"
import { Button } from "@/components/ui/button"
import { MEDIA_LABELS, isMediaType } from "@/lib/data"
import { repoLabel, repoUrl, useRepo } from "@/lib/repo"
import {
  setSkipVaultRestore,
  setToken,
  shouldSkipVaultRestore,
  useToken,
} from "@/lib/token"
import { readVaultMeta, unlockVault } from "@/lib/vault"
import { useWorkspace } from "@/lib/workspace"
import { cn } from "@/lib/utils"
import ConnectPage from "@/pages/connect"
import UnlockPage from "@/pages/unlock"

const SIDEBAR_KEY = "blackarts-control:sidebar-collapsed"

type GateState = "checking" | "none" | "locked"

/**
 * Sem token na sessão, tenta restaurar o token salvo no dispositivo: com
 * senha, mostra a tela de desbloqueio; sem senha, abre direto. Sem nada
 * salvo, mostra a tela de conexão.
 */
export function ConnectGate() {
  const token = useToken()
  const [gate, setGate] = useState<GateState>("checking")

  useEffect(() => {
    if (token) return
    if (shouldSkipVaultRestore()) {
      setGate("none")
      return
    }
    let active = true
    setGate("checking")

    void (async () => {
      try {
        const meta = await readVaultMeta()
        if (!active) return
        if (!meta) {
          setGate("none")
          return
        }
        if (meta.hasPassword) {
          setGate("locked")
          return
        }
        const saved = await unlockVault()
        if (!active) return
        setToken(saved)
      } catch {
        if (active) setGate("locked")
      }
    })()

    return () => {
      active = false
    }
  }, [token])

  if (token) return <Outlet />
  if (gate === "none") return <ConnectPage />
  if (gate === "locked") return <UnlockPage onForget={() => setGate("none")} />

  return (
    <div className="flex min-h-dvh items-center justify-center">
      <Loader2
        className="size-6 animate-spin text-muted-foreground"
        aria-label="Verificando token salvo"
      />
    </div>
  )
}

function useCollapsedSidebar() {
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem(SIDEBAR_KEY) === "1"
  )

  useEffect(() => {
    localStorage.setItem(SIDEBAR_KEY, collapsed ? "1" : "0")
  }, [collapsed])

  return [collapsed, setCollapsed] as const
}

/** Caminho atual: seção da barra lateral → registro → detalhe. */
function Breadcrumbs() {
  const { pathname } = useLocation()
  const { itemsFor, rows } = useWorkspace()

  const crumbs = useMemo(() => {
    const parts = pathname.split("/").filter(Boolean)
    const trail: { label: string; to?: string }[] = []

    if (parts[0] === "catalogo") {
      trail.push({ label: "Catálogo", to: "/catalogo/audio" })
      const type = parts[1]
      if (isMediaType(type)) {
        trail.push({ label: MEDIA_LABELS[type], to: `/catalogo/${type}` })
        if (parts[2]) {
          const id = decodeURIComponent(parts[2])
          const item = itemsFor(type).find((current) => current.id === id)
          trail.push({ label: item?.title ?? id })
        }
      }
    } else if (parts[0] === "fileiras") {
      trail.push({ label: "Catálogo", to: "/catalogo/audio" })
      trail.push({ label: "Fileiras", to: "/fileiras" })
      if (parts[1]) {
        const id = decodeURIComponent(parts[1])
        const row = rows.find((current) => current.id === id)
        trail.push({ label: row?.title ?? id })
      }
    } else if (parts[0] === "configuracoes") {
      trail.push({ label: "Sistema" })
      trail.push({ label: "Configurações" })
    } else if (parts[0] === "lixeira") {
      trail.push({ label: "Sistema" })
      trail.push({ label: "Lixeira" })
    }

    return trail
  }, [pathname, itemsFor, rows])

  return (
    <nav
      aria-label="Caminho"
      className="flex min-w-0 items-center gap-1 text-sm"
    >
      {crumbs.map((crumb, index) => {
        const last = index === crumbs.length - 1
        return (
          <span key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1">
            {index > 0 && (
              <ChevronRight
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-hidden
              />
            )}
            {last || !crumb.to ? (
              <span className="truncate font-medium">{crumb.label}</span>
            ) : (
              <Link
                to={crumb.to}
                className="truncate text-muted-foreground transition-colors hover:text-foreground"
              >
                {crumb.label}
              </Link>
            )}
          </span>
        )
      })}
    </nav>
  )
}

/** Estrutura do Control System: barra lateral recolhível + área de edição. */
export function Layout() {
  const {
    status,
    error,
    saving,
    dirtyFiles,
    publish,
    reload,
    missingFiles,
    configProblem,
    createStructure,
  } = useWorkspace()
  const repo = useRepo()
  const [collapsed, setCollapsed] = useCollapsedSidebar()
  const [mobileOpen, setMobileOpen] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  const handleReload = () => {
    if (
      dirtyFiles.length > 0 &&
      !window.confirm(
        "Descartar as alterações não publicadas e recarregar do GitHub?"
      )
    ) {
      return
    }
    void reload()
  }

  const handleDisconnect = () => {
    if (
      dirtyFiles.length > 0 &&
      !window.confirm(
        "Há alterações não publicadas. Desconectar mesmo assim e descartá-las?"
      )
    ) {
      return
    }
    setSkipVaultRestore(true)
    setToken(null)
  }

  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onToggleCollapsed={() => setCollapsed((current) => !current)}
      />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 bg-background px-3 md:px-6">
          <Button
            variant="ghost"
            size="icon-sm"
            className="md:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Abrir barra lateral"
          >
            <Menu aria-hidden />
          </Button>
          <Breadcrumbs />

          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-xs text-muted-foreground lg:block">
              {dirtyFiles.length > 0
                ? `${dirtyFiles.length} arquivo(s) com alterações`
                : "Tudo publicado"}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={handleReload}
              disabled={saving || status === "loading"}
              title="Recarregar do GitHub"
            >
              <RefreshCw
                className={cn(status === "loading" && "animate-spin")}
                aria-hidden
              />
              <span className="hidden sm:inline">Recarregar</span>
            </Button>
            <Button
              size="sm"
              onClick={() => void publish()}
              disabled={saving || dirtyFiles.length === 0}
            >
              {saving ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : (
                <Save aria-hidden />
              )}
              Publicar
              {dirtyFiles.length > 0 ? ` (${dirtyFiles.length})` : ""}
            </Button>
          </div>
        </header>

        <main className="flex min-h-0 flex-1 flex-col pr-2.5 pb-2.5 pl-2.5 md:pr-4 md:pb-4 md:pl-0">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border/60 bg-card">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {status === "loading" && (
            <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
              <Loader2
                className="size-6 animate-spin text-muted-foreground"
                aria-hidden
              />
              <p className="text-sm text-muted-foreground">
                Lendo os arquivos do repositório…
              </p>
            </div>
          )}

          {status === "error" && (
            <div className="mx-auto flex max-w-xl flex-col items-center gap-3 py-10 text-center">
                <TriangleAlert
                  className="size-7 text-muted-foreground"
                  aria-hidden
                />
                <p className="text-sm font-medium">
                  Não foi possível carregar os dados
                </p>
                <p className="max-w-md text-sm text-muted-foreground">{error}</p>
                <div className="mt-1 flex flex-wrap justify-center gap-2">
                  <Button variant="outline" onClick={handleReload}>
                    <RefreshCw aria-hidden />
                    Tentar novamente
                  </Button>
                  <Button variant="ghost" onClick={handleDisconnect}>
                    Trocar token
                  </Button>
                </div>
                <a
                  href={repoUrl(repo)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                >
                  {repoLabel(repo)}
                </a>
            </div>
          )}

          {status === "ready" && (
            <>
              {(configProblem || missingFiles.length > 0) && (
                <div className="mx-3 mt-3 flex flex-col gap-2 rounded-xl border border-dashed border-border bg-muted/30 p-3 sm:flex-row sm:items-center sm:justify-between md:mx-4 md:mt-4">
                  <div className="flex items-start gap-2">
                    <TriangleAlert
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                      aria-hidden
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        Estrutura incompleta no repositório
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {configProblem === "missing" && "falta config.json"}
                        {configProblem === "invalid" && "config.json inválido"}
                        {configProblem && missingFiles.length > 0 && "; "}
                        {missingFiles.length > 0 &&
                          `faltam ${missingFiles.join(", ")}`}
                        {" — dá para criar os arquivos vazios pelo GitHub."}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="shrink-0"
                    onClick={() => void createStructure()}
                    disabled={saving}
                  >
                    {saving ? (
                      <Loader2 className="animate-spin" aria-hidden />
                    ) : (
                      <FilePlus2 aria-hidden />
                    )}
                    Criar estrutura
                  </Button>
                </div>
              )}
              <Outlet />
            </>
          )}
          </div>
          </div>
        </main>
      </div>
    </div>
  )
}
