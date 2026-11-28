import { useEffect, useRef, useState } from "react"
import {
  Database,
  Eye,
  EyeOff,
  GitBranch,
  KeyRound,
  Loader2,
  LockKeyhole,
  LogOut,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { filePath } from "@/lib/data"
import {
  defaultDataUrl,
  type DataKey,
  type DataUrls,
} from "@/lib/data-url"
import {
  parseRepoInput,
  repoLabel,
  repoUrl,
  setRepo,
  useRepo,
} from "@/lib/repo"
import {
  setSkipVaultRestore,
  setToken,
  useToken,
} from "@/lib/token"
import {
  readVaultMeta,
  removeVault,
  saveTokenToVault,
  unlockVault,
  type VaultMeta,
} from "@/lib/vault"
import {
  DATA_KEY_ORDER,
  DATA_LABELS,
  useWorkspace,
} from "@/lib/workspace"

/** Configurações: conexão, estado das alterações e publicação. */
export default function SettingsPage() {
  const {
    status,
    error,
    saving,
    dirtyFiles,
    publish,
    reload,
    configuredDataUrls,
    configProblem,
    saveDataUrls,
  } = useWorkspace()
  const repo = useRepo()
  const token = useToken()
  const [vaultMeta, setVaultMeta] = useState<VaultMeta | null>(null)
  const [vaultPassword, setVaultPassword] = useState("")
  const [vaultNewPassword, setVaultNewPassword] = useState("")
  const [currentVisible, setCurrentVisible] = useState(false)
  const [newVisible, setNewVisible] = useState(false)
  const [vaultBusy, setVaultBusy] = useState(false)
  const [repoValue, setRepoValue] = useState(() => repoUrl(repo))
  const [urls, setUrls] = useState<DataUrls>(() => configuredDataUrls)
  const detectedRef = useRef(false)

  const urlsChanged = DATA_KEY_ORDER.some(
    (key) => (urls[key] ?? "").trim() !== (configuredDataUrls[key] ?? "")
  )

  const labels = (keys: DataKey[]) => keys.map((key) => DATA_LABELS[key]).join(", ")

  /** Explica de onde vieram os endereços sempre que os campos são preenchidos. */
  const reportDetection = (fromConfig: DataKey[], fromDefault: DataKey[]) => {
    if (configProblem === "missing") {
      toast.warning("config.json não encontrado", {
        description:
          "Preenchi os campos com os endereços padrão do repositório. Revise e salve para criar o config.json.",
      })
      return
    }
    if (configProblem === "invalid") {
      toast.error("config.json inválido", {
        description:
          "Não consegui ler os endereços do arquivo. Preenchi com o padrão do repositório; salve para corrigir o config.json.",
      })
      return
    }
    if (fromDefault.length === 0) {
      toast.success("Endereços carregados do config.json", {
        description: `${labels(fromConfig)} vieram do repositório.`,
      })
      return
    }
    if (fromConfig.length > 0) {
      toast.info("Endereços parcialmente preenchidos", {
        description: `${labels(fromConfig)} vieram do config.json; ${labels(fromDefault)} não estavam definidos e usam o padrão do repositório.`,
      })
      return
    }
    toast.info("config.json sem endereços definidos", {
      description: `${labels(fromDefault)} preenchidos com o padrão do repositório. Salve para gravá-los no config.json.`,
    })
  }

  // Ao abrir a página, completa os campos vazios com o que está no config.json
  // remoto — ou com o padrão do repositório quando ele não define/está ausente.
  useEffect(() => {
    if (status !== "ready" || detectedRef.current) return
    detectedRef.current = true

    const absent = DATA_KEY_ORDER.filter((key) => !configuredDataUrls[key])
    if (absent.length === 0 && !configProblem) return

    const next: DataUrls = {}
    for (const key of DATA_KEY_ORDER) {
      next[key] = configuredDataUrls[key] ?? defaultDataUrl(repo, key)
    }
    setUrls(next)
    reportDetection(
      [],
      absent.filter((key) => !configuredDataUrls[key])
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, configuredDataUrls, configProblem, repo])

  /** Botão manual: preenche só o que estiver vazio e informa cada caso. */
  const detectUrls = () => {
    const emptyKeys = DATA_KEY_ORDER.filter((key) => !(urls[key] ?? "").trim())
    if (emptyKeys.length === 0) {
      toast("Todos os campos já estão preenchidos")
      return
    }

    const next: DataUrls = { ...urls }
    const fromConfig: DataKey[] = []
    const fromDefault: DataKey[] = []

    for (const key of emptyKeys) {
      const configured = configuredDataUrls[key]
      if (configured) {
        next[key] = configured
        fromConfig.push(key)
      } else {
        next[key] = defaultDataUrl(repo, key)
        fromDefault.push(key)
      }
    }

    setUrls(next)
    reportDetection(fromConfig, fromDefault)
  }

  const handleSaveUrls = () => {
    const next: DataUrls = {}
    for (const key of DATA_KEY_ORDER) {
      const value = (urls[key] ?? "").trim()
      if (!value) continue
      if (!/^https?:\/\//i.test(value)) {
        toast.error(`Endereço inválido para ${DATA_LABELS[key]}`, {
          description: "Use uma URL pública começando com https://",
        })
        return
      }
      next[key] = value
    }

    if (
      dirtyFiles.length > 0 &&
      !window.confirm(
        "Salvar os endereços recarrega os dados e descarta as alterações não publicadas. Continuar?"
      )
    ) {
      return
    }

    void saveDataUrls(next)
  }

  useEffect(() => {
    let active = true
    void readVaultMeta()
      .then((meta) => {
        if (active) setVaultMeta(meta)
      })
      .catch(() => {
        // IndexedDB indisponível: a opção de salvar fica sem estado.
      })
    return () => {
      active = false
    }
  }, [])

  /** Confere a senha atual do cofre (quando existe uma). */
  const verifyVaultPassword = async (password: string) => {
    try {
      await unlockVault(password)
      return true
    } catch {
      return false
    }
  }

  /** Opção 1: guardar (ou não) o token neste dispositivo. */
  const handleToggleVault = async (checked: boolean) => {
    if (!token) {
      toast.error("Nenhum token na sessão para salvar")
      return
    }

    if (!checked && vaultMeta?.hasPassword) {
      const password = vaultPassword.trim()
      if (!password) {
        toast.error("Informe a senha atual para desligar o salvamento")
        return
      }
      setVaultBusy(true)
      const valid = await verifyVaultPassword(password)
      setVaultBusy(false)
      if (!valid) {
        toast.error("Senha incorreta")
        return
      }
    }

    setVaultBusy(true)
    try {
      if (checked) {
        const meta = await saveTokenToVault(token)
        setVaultMeta(meta)
        toast.success("Token salvo neste dispositivo", {
          description:
            "Criptografado com a chave deste navegador. Defina uma senha abaixo para proteger melhor.",
        })
      } else {
        await removeVault()
        setVaultMeta(null)
        setVaultPassword("")
        setVaultNewPassword("")
        toast("Token salvo removido deste dispositivo")
      }
    } catch (cause) {
      toast.error("Não foi possível alterar o token salvo", {
        description: cause instanceof Error ? cause.message : "Erro inesperado.",
      })
    } finally {
      setVaultBusy(false)
    }
  }

  /** Opção 2: senha que protege o token já salvo. */
  const handleSetPassword = async () => {
    if (!token || !vaultMeta) {
      toast.error("Salve o token neste dispositivo primeiro")
      return
    }

    const current = vaultPassword.trim()
    const isChanging = vaultMeta.hasPassword
    const next = isChanging ? vaultNewPassword.trim() : current

    if (!next) {
      toast.error(isChanging ? "Informe a nova senha" : "Informe a senha")
      return
    }
    if (next.length < 6) {
      toast.error("A senha precisa ter pelo menos 6 caracteres")
      return
    }

    setVaultBusy(true)
    try {
      if (isChanging) {
        if (!current) {
          toast.error("Informe a senha atual para trocar")
          return
        }
        const valid = await verifyVaultPassword(current)
        if (!valid) {
          toast.error("Senha atual incorreta")
          return
        }
      }

      const meta = await saveTokenToVault(token, next)
      setVaultMeta(meta)
      setVaultPassword("")
      setVaultNewPassword("")
      toast.success(isChanging ? "Senha atualizada" : "Senha definida", {
        description: "Será pedida ao abrir o Control System.",
      })
    } catch (cause) {
      toast.error("Não foi possível salvar a senha", {
        description: cause instanceof Error ? cause.message : "Erro inesperado.",
      })
    } finally {
      setVaultBusy(false)
    }
  }

  const handleRemovePassword = async () => {
    if (!token || !vaultMeta?.hasPassword) return
    const current = vaultPassword.trim()
    if (!current) {
      toast.error("Informe a senha atual para remover")
      return
    }

    setVaultBusy(true)
    try {
      const valid = await verifyVaultPassword(current)
      if (!valid) {
        toast.error("Senha atual incorreta")
        return
      }
      if (
        !window.confirm(
          "Remover a senha? O token continua salvo, protegido apenas pela chave deste navegador."
        )
      ) {
        return
      }

      const meta = await saveTokenToVault(token)
      setVaultMeta(meta)
      setVaultPassword("")
      setVaultNewPassword("")
      toast("Senha removida", {
        description:
          "O token segue salvo e criptografado com a chave deste navegador.",
      })
    } catch (cause) {
      toast.error("Não foi possível remover a senha", {
        description: cause instanceof Error ? cause.message : "Erro inesperado.",
      })
    } finally {
      setVaultBusy(false)
    }
  }

  const handleSaveRepo = () => {
    const next = parseRepoInput(repoValue)
    if (!next) {
      toast.error("Link inválido", {
        description:
          "Use um link do GitHub, ex.: https://github.com/usuario/BlackArts-data",
      })
      return
    }
    if (next.owner === repo.owner && next.name === repo.name) {
      toast("Esse já é o repositório atual")
      return
    }
    if (
      dirtyFiles.length > 0 &&
      !window.confirm(
        "Trocar de repositório recarrega do GitHub e descarta as alterações não publicadas desta sessão. Continuar?"
      )
    ) {
      return
    }
    setRepo(next)
    toast.success("Repositório atualizado", { description: repoLabel(next) })
  }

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
    toast("Token removido desta aba")
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <section className="flex flex-col p-4 md:p-6">
        <div className="pb-4">
          <h2 className="text-sm font-semibold">Conexão e publicação</h2>
        </div>

        <div className="flex flex-col">
          <div className="flex flex-col gap-2 py-4 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <GitBranch
                className="mt-0.5 size-4 text-muted-foreground"
                aria-hidden
              />
              <div>
                <p className="text-sm font-medium">Repositório de dados</p>
                <p className="text-xs text-muted-foreground">
                  Onde as obras e fileiras são publicadas na branch main.
                </p>
              </div>
            </div>
            <div className="flex w-full flex-col gap-2 sm:max-w-md sm:flex-row">
              <Input
                value={repoValue}
                onChange={(event) => setRepoValue(event.target.value)}
                placeholder="https://github.com/usuario/BlackArts-data"
                spellCheck={false}
                autoComplete="off"
                aria-label="Link do repositório de dados"
              />
              <Button
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={handleSaveRepo}
                disabled={repoValue.trim() === repoUrl(repo)}
              >
                Salvar
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <KeyRound
                className="mt-0.5 size-4 text-muted-foreground"
                aria-hidden
              />
              <div>
                <p className="text-sm font-medium">Token do GitHub</p>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <ShieldCheck className="size-3.5" aria-hidden />
                  Ativo apenas no sessionStorage desta aba; não fica salvo no
                  navegador.
                </p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={handleDisconnect}>
              <LogOut aria-hidden />
              Desconectar
            </Button>
          </div>

          <div className="flex flex-col gap-2 py-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <LockKeyhole
                className="mt-0.5 size-4 text-muted-foreground"
                aria-hidden
              />
              <div>
                <p className="text-sm font-medium">
                  Token neste dispositivo
                </p>
                <p className="text-xs text-muted-foreground">
                  {vaultMeta
                    ? "Salvo no IndexedDB e criptografado (AES-GCM)."
                    : "Não salvo — o token existe apenas nesta aba (sessionStorage)."}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:pl-7">
              <Switch
                id="save-token-device"
                checked={Boolean(vaultMeta)}
                onCheckedChange={(checked) => void handleToggleVault(checked)}
                disabled={vaultBusy || !token}
                aria-label="Salvar token neste dispositivo"
              />
              <label
                htmlFor="save-token-device"
                className="text-sm text-muted-foreground"
              >
                Salvar
              </label>
            </div>
          </div>

          <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <KeyRound
                className="mt-0.5 size-4 text-muted-foreground"
                aria-hidden
              />
              <div>
                <p className="text-sm font-medium">Senha do token salvo</p>
                <p className="text-xs text-muted-foreground">
                  {!vaultMeta
                    ? "Salve o token neste dispositivo para poder definir uma senha."
                    : vaultMeta.hasPassword
                      ? "Senha ativa: pedida ao abrir o Control System."
                      : "Sem senha: protegido apenas pela chave deste navegador."}
                </p>
              </div>
            </div>

            <div className="flex w-full flex-col gap-2 sm:max-w-xs">
              <div className="relative">
                <Input
                  type={currentVisible ? "text" : "password"}
                  value={vaultPassword}
                  onChange={(event) => setVaultPassword(event.target.value)}
                  placeholder={
                    vaultMeta?.hasPassword ? "Senha atual" : "Definir senha"
                  }
                  autoComplete={
                    vaultMeta?.hasPassword ? "current-password" : "new-password"
                  }
                  aria-label="Senha do token salvo"
                  disabled={!vaultMeta || vaultBusy}
                  className="pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground"
                  onClick={() => setCurrentVisible((current) => !current)}
                  aria-label={
                    currentVisible ? "Ocultar senha" : "Mostrar senha"
                  }
                  disabled={!vaultMeta || vaultBusy}
                >
                  {currentVisible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                </Button>
              </div>

              {vaultMeta?.hasPassword && (
                <div className="relative">
                  <Input
                    type={newVisible ? "text" : "password"}
                    value={vaultNewPassword}
                    onChange={(event) => setVaultNewPassword(event.target.value)}
                    placeholder="Nova senha"
                    autoComplete="new-password"
                    aria-label="Nova senha do token salvo"
                    disabled={vaultBusy}
                    className="pr-10"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground"
                    onClick={() => setNewVisible((current) => !current)}
                    aria-label={
                      newVisible ? "Ocultar nova senha" : "Mostrar nova senha"
                    }
                    disabled={vaultBusy}
                  >
                    {newVisible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                  </Button>
                </div>
              )}

              <div className="flex shrink-0 justify-end gap-2">
                {vaultMeta?.hasPassword && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleRemovePassword()}
                    disabled={vaultBusy || !vaultPassword.trim()}
                  >
                    <Trash2 aria-hidden />
                    Remover
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void handleSetPassword()}
                  disabled={
                    vaultBusy ||
                    !vaultMeta ||
                    !vaultPassword.trim() ||
                    (vaultMeta.hasPassword && !vaultNewPassword.trim())
                  }
                >
                  <Save aria-hidden />
                  {vaultMeta?.hasPassword ? "Trocar" : "Definir"}
                </Button>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 py-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                <Database
                  className="mt-0.5 size-4 text-muted-foreground"
                  aria-hidden
                />
                <div>
                  <p className="text-sm font-medium">Alterações pendentes</p>
                  <p className="text-xs text-muted-foreground">
                    {dirtyFiles.length > 0
                      ? "Estes arquivos serão enviados em um commit ao publicar."
                      : "Nada pendente: o que está em memória já foi publicado."}
                  </p>
                </div>
              </div>
              <span className="text-xs text-muted-foreground">
                {status === "loading" && "Lendo do GitHub…"}
                {status === "error" && "Falha ao carregar"}
                {status === "ready" &&
                  `${dirtyFiles.length} arquivo(s) alterado(s)`}
              </span>
            </div>

            {dirtyFiles.length > 0 && (
              <ul className="flex flex-wrap gap-1.5 pl-7">
                {dirtyFiles.map((file) => (
                  <li
                    key={file}
                    className="rounded-md bg-muted px-2 py-1 font-mono text-[11px] text-muted-foreground"
                  >
                    {filePath(file)}
                  </li>
                ))}
              </ul>
            )}

            {status === "error" && error && (
              <p className="pl-7 text-xs text-destructive">{error}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-4 pb-0">
            <Button
              variant="outline"
              onClick={handleReload}
              disabled={saving || status === "loading"}
            >
              <RefreshCw aria-hidden />
              Recarregar do GitHub
            </Button>
            <Button
              onClick={() => void publish()}
              disabled={saving || dirtyFiles.length === 0}
            >
              {saving ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : (
                <Save aria-hidden />
              )}
              Publicar alterações
            </Button>
          </div>
        </div>
      </section>

      <section className="flex flex-col border-t border-border/60 p-4 md:p-6">
        <div className="pb-4">
          <h2 className="text-sm font-semibold">Endereços dos dados</h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {DATA_KEY_ORDER.map((key) => (
            <label key={key} className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                {DATA_LABELS[key]}
              </span>
              <Input
                value={urls[key] ?? ""}
                onChange={(event) =>
                  setUrls((previous) => ({
                    ...previous,
                    [key]: event.target.value,
                  }))
                }
                placeholder={defaultDataUrl(repo, key)}
                spellCheck={false}
                autoComplete="off"
                className="font-mono text-xs"
              />
            </label>
          ))}
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-4">
          <Button
            variant="ghost"
            onClick={detectUrls}
            disabled={saving || status !== "ready"}
          >
            <RefreshCw aria-hidden />
            Detectar endereços
          </Button>
          <Button
            variant="outline"
            onClick={handleSaveUrls}
            disabled={saving || !urlsChanged}
          >
            <Save aria-hidden />
            Salvar endereços
          </Button>
        </div>
      </section>
    </div>
  )
}
