import { useState, type FormEvent } from "react"
import { Eye, EyeOff, KeyRound, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Field } from "@/components/form-field"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { describeError, getRepo } from "@/lib/github"
import {
  parseRepoInput,
  readSavedRepo,
  repoUrl,
  setRepo,
} from "@/lib/repo"
import { setToken } from "@/lib/token"
import { readVaultMeta, removeVault, saveTokenToVault } from "@/lib/vault"

/**
 * Tela inicial: a pessoa informa o repositório de dados (os projetos são
 * abertos, então qualquer fork serve) e o token do GitHub (fine-grained).
 * O app confere o acesso antes de liberar a edição.
 */
export default function ConnectPage() {
  // Só preenche com o que já foi salvo neste navegador: o repositório de
  // outra pessoa nunca aparece como valor inicial.
  const [repoValue, setRepoValue] = useState(() => {
    const saved = readSavedRepo()
    return saved ? repoUrl(saved) : ""
  })
  const [value, setValue] = useState("")
  const [visible, setVisible] = useState(false)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [remember, setRemember] = useState(false)
  const [password, setPassword] = useState("")
  const [passwordVisible, setPasswordVisible] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const repo = parseRepoInput(repoValue)
    if (!repo) {
      setError(
        "Informe o link do repositório de dados, ex.: https://github.com/usuario/BlackArts-data"
      )
      return
    }

    if (remember && password.trim() && password.trim().length < 6) {
      setError("A senha precisa ter pelo menos 6 caracteres.")
      return
    }

    const token = value.trim()
    if (!token) {
      setError("Cole o token do GitHub para conectar.")
      return
    }

    setChecking(true)
    setError(null)

    try {
      const info = await getRepo(token, repo)
      setRepo(repo)
      setToken(token)

      if (remember) {
        try {
          const meta = await saveTokenToVault(token, password.trim() || undefined)
          toast.success(
            meta.hasPassword
              ? "Token salvo e protegido por senha"
              : "Token salvo neste dispositivo",
            {
              description: meta.hasPassword
                ? "Será pedido a senha ao abrir o Control System."
                : "Criptografado com a chave deste navegador — defina uma senha nas configurações para proteger melhor.",
            }
          )
        } catch (cause) {
          toast.error("Não foi possível salvar o token", {
            description:
              cause instanceof Error ? cause.message : "Erro inesperado.",
          })
        }
      } else if (await readVaultMeta().catch(() => null)) {
        // Conectar sem "salvar" mantém sessão e cofre coerentes.
        await removeVault().catch(() => undefined)
        toast("Token salvo anterior removido deste dispositivo")
      }

      toast.success("Conectado ao repositório", { description: info.full_name })
    } catch (cause) {
      setError(describeError(cause))
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold tracking-tight">
          BlackArts Control System
        </h1>
        <form onSubmit={submit} className="mt-8 flex flex-col gap-4">
          <Field
            label="Repositório de dados"
            hint="Link do repositório que guarda obras e fileiras — o mesmo que o app lê. Qualquer fork serve."
          >
            <Input
              value={repoValue}
              onChange={(event) => setRepoValue(event.target.value)}
              placeholder="https://github.com/usuario/BlackArts-data"
              spellCheck={false}
              autoComplete="off"
              className="rounded-lg"
            />
          </Field>

          <Field
            label="Token do GitHub"
            hint="Token fine-grained com Contents: Read and write. Fica só no sessionStorage desta aba."
          >
            <div className="relative">
              <Input
                type={visible ? "text" : "password"}
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder="github_pat_..."
                autoComplete="off"
                spellCheck={false}
                className="pr-10 font-mono text-xs"
                autoFocus
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground"
                onClick={() => setVisible((current) => !current)}
                aria-label={visible ? "Ocultar token" : "Mostrar token"}
              >
                {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
              </Button>
            </div>
          </Field>

          <div className="flex items-start gap-2">
            <Checkbox
              id="remember-token"
              checked={remember}
              onCheckedChange={(checked) => setRemember(checked === true)}
              className="mt-0.5"
            />
            <div className="grid gap-1">
              <label
                htmlFor="remember-token"
                className="text-sm font-medium leading-none"
              >
                Salvar token neste dispositivo
              </label>
              <p className="text-xs text-muted-foreground">
                Fica criptografado no IndexedDB. Sem senha, a chave também fica
                neste navegador.
              </p>
            </div>
          </div>

          {remember && (
            <Field
              label="Senha (recomendada)"
              hint="Opcional. A senha não é salva; se esquecer, remova o token salvo e conecte de novo."
            >
              <div className="relative">
                <Input
                  type={passwordVisible ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Mínimo de 6 caracteres"
                  autoComplete="new-password"
                  className="pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground"
                  onClick={() => setPasswordVisible((current) => !current)}
                  aria-label={passwordVisible ? "Ocultar senha" : "Mostrar senha"}
                >
                  {passwordVisible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                </Button>
              </div>
            </Field>
          )}

          {error && (
            <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}

          <Button type="submit" disabled={checking} className="w-full">
            {checking ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <KeyRound aria-hidden />
            )}
            {checking ? "Verificando acesso…" : "Conectar"}
          </Button>
        </form>

        <div className="mt-6 flex flex-col gap-2 text-xs text-muted-foreground">
          <a
            href="https://github.com/settings/personal-access-tokens/new"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Criar um token fine-grained no GitHub
          </a>
          <span>
            Os projetos são abertos: informe o link do seu repositório de
            dados (um fork de BlackArts-data).
          </span>
        </div>
      </div>
    </div>
  )
}
