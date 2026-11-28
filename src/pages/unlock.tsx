import { useState, type FormEvent } from "react"
import { Eye, EyeOff, Loader2, LockKeyhole, ShieldQuestion } from "lucide-react"
import { toast } from "sonner"

import { Field } from "@/components/form-field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { setToken } from "@/lib/token"
import { removeVault, unlockVault } from "@/lib/vault"

/**
 * Tela de desbloqueio: há um token salvo neste dispositivo protegido por
 * senha. Também permite esquecer o token salvo e conectar outro.
 */
export default function UnlockPage({
  onForget,
}: {
  /** Chamado depois de apagar o token salvo. */
  onForget: () => void
}) {
  const [password, setPassword] = useState("")
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!password.trim()) {
      setError("Informe a senha para desbloquear.")
      return
    }

    setBusy(true)
    setError(null)
    try {
      const token = await unlockVault(password)
      setToken(token)
      toast.success("Sessão desbloqueada")
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Não foi possível desbloquear."
      )
    } finally {
      setBusy(false)
    }
  }

  const forget = async () => {
    if (
      !window.confirm(
        "Apagar o token salvo neste dispositivo? Você poderá conectar novamente com um token novo."
      )
    ) {
      return
    }
    await removeVault()
    toast("Token salvo removido deste dispositivo")
    onForget()
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold tracking-tight">
          BlackArts Control System
        </h1>

        <form onSubmit={submit} className="mt-8 flex flex-col gap-4">
          <Field
            label="Senha do token salvo"
            hint="O token está criptografado neste dispositivo. A senha não é armazenada."
          >
            <div className="relative">
              <Input
                type={visible ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Sua senha"
                autoComplete="current-password"
                className="pr-10"
                autoFocus
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground"
                onClick={() => setVisible((current) => !current)}
                aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
              >
                {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
              </Button>
            </div>
          </Field>

          {error && (
            <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}

          <Button type="submit" disabled={busy} className="w-full">
            {busy ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <LockKeyhole aria-hidden />
            )}
            {busy ? "Desbloqueando…" : "Desbloquear"}
          </Button>
        </form>

        <div className="mt-6 flex flex-col gap-2 text-xs text-muted-foreground">
          <button
            type="button"
            onClick={() => void forget()}
            className="flex items-center gap-1.5 self-start underline underline-offset-2 hover:text-foreground"
          >
            <ShieldQuestion className="size-3.5" aria-hidden />
            Esqueci a senha — apagar token salvo
          </button>
        </div>
      </div>
    </div>
  )
}
