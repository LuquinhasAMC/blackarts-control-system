/**
 * Cofre local do token do GitHub.
 *
 * O token é criptografado com AES-GCM e guardado no IndexedDB. A chave vem de
 * uma senha (PBKDF2 + salt aleatório) quando a pessoa define uma; sem senha, é
 * usada uma chave aleatória guardada no mesmo IndexedDB — o que protege contra
 * leitura casual, mas não contra alguém com acesso ao navegador.
 *
 * A senha nunca é salva: apenas o salt e o texto cifrado.
 */

const DB_NAME = "blackarts-control"
const DB_VERSION = 1
const STORE = "vault"
const TOKEN_ID = "token"
const DEVICE_KEY_ID = "__device_key__"
const PBKDF2_ITERATIONS = 210_000

export interface VaultMeta {
  hasPassword: boolean
  updatedAt: string
}

interface VaultRecord {
  id: string
  ciphertext: ArrayBuffer
  iv: Uint8Array<ArrayBuffer>
  salt: Uint8Array<ArrayBuffer> | null
  hasPassword: boolean
  updatedAt: string
}

interface DeviceKeyRecord {
  id: string
  key: ArrayBuffer
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()

function assertCrypto(): void {
  if (!globalThis.crypto?.subtle) {
    throw new Error(
      "Este navegador não oferece criptografia (WebCrypto). Use HTTPS ou localhost."
    )
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB indisponível"))
    request.onblocked = () => reject(new Error("IndexedDB bloqueado"))
  })
}

function requestDone<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () =>
      reject(request.error ?? new Error("Falha no IndexedDB"))
  })
}

async function getRecord<T>(id: string): Promise<T | null> {
  const db = await openDb()
  try {
    const store = db.transaction(STORE, "readonly").objectStore(STORE)
    const value = await requestDone<T | undefined>(store.get(id))
    return value ?? null
  } finally {
    db.close()
  }
}

async function putRecord(value: unknown): Promise<void> {
  const db = await openDb()
  try {
    const store = db.transaction(STORE, "readwrite").objectStore(STORE)
    await requestDone(store.put(value))
  } finally {
    db.close()
  }
}

async function deleteRecord(id: string): Promise<void> {
  const db = await openDb()
  try {
    const store = db.transaction(STORE, "readwrite").objectStore(STORE)
    await requestDone(store.delete(id))
  } finally {
    db.close()
  }
}

async function deriveKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>
): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  )
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  )
}

async function getDeviceKey(): Promise<CryptoKey> {
  const existing = await getRecord<DeviceKeyRecord>(DEVICE_KEY_ID)
  if (existing) {
    return crypto.subtle.importKey("raw", existing.key, "AES-GCM", false, [
      "encrypt",
      "decrypt",
    ])
  }

  const raw = crypto.getRandomValues(new Uint8Array(32))
  await putRecord({ id: DEVICE_KEY_ID, key: raw.buffer } satisfies DeviceKeyRecord)
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ])
}

/** Criptografa e guarda o token. `password` vazio = chave do navegador. */
export async function saveTokenToVault(
  token: string,
  password?: string
): Promise<VaultMeta> {
  assertCrypto()
  const trimmed = password?.trim() ?? ""
  const hasPassword = trimmed.length > 0
  const salt = hasPassword ? crypto.getRandomValues(new Uint8Array(16)) : null
  const key = hasPassword
    ? await deriveKey(trimmed, salt as Uint8Array<ArrayBuffer>)
    : await getDeviceKey()
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoder.encode(token)
  )

  const record: VaultRecord = {
    id: TOKEN_ID,
    ciphertext,
    iv,
    salt,
    hasPassword,
    updatedAt: new Date().toISOString(),
  }
  await putRecord(record)

  return { hasPassword, updatedAt: record.updatedAt }
}

/** Metadados do cofre (sem descriptografar). `null` = nada salvo. */
export async function readVaultMeta(): Promise<VaultMeta | null> {
  if (typeof indexedDB === "undefined") return null
  const record = await getRecord<VaultRecord>(TOKEN_ID)
  if (!record) return null
  return { hasPassword: record.hasPassword, updatedAt: record.updatedAt }
}

/** Descriptografa o token salvo (senha obrigatória quando ela foi usada). */
export async function unlockVault(password?: string): Promise<string> {
  assertCrypto()
  const record = await getRecord<VaultRecord>(TOKEN_ID)
  if (!record) throw new Error("Nenhum token salvo neste dispositivo.")

  let key: CryptoKey
  if (record.hasPassword) {
    const trimmed = password?.trim() ?? ""
    if (!trimmed) throw new Error("Informe a senha para desbloquear o token.")
    if (!record.salt) throw new Error("Registro do cofre está corrompido.")
    key = await deriveKey(trimmed, record.salt)
  } else {
    key = await getDeviceKey()
  }

  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: record.iv },
      key,
      record.ciphertext
    )
    return decoder.decode(plain)
  } catch {
    throw new Error("Senha incorreta.")
  }
}

/** Apaga o token salvo (a chave do dispositivo é mantida). */
export async function removeVault(): Promise<void> {
  if (typeof indexedDB === "undefined") return
  await deleteRecord(TOKEN_ID)
}
