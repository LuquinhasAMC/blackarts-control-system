# BlackArts Control System

Editor do catálogo do [BlackArts](../BlackArts): lê e grava os arquivos de
dados (`audio.json`, `video.json`, `image.json`, `text.json`, `rows.json` e
`config.json`) direto no repositório de dados pelo GitHub Contents API.

Stack: React 19 · Vite · TypeScript · Tailwind CSS 4 · shadcn/ui · React Router.

## Como rodar

```bash
npm install
npm run dev       # http://localhost:5174
npm run build     # typecheck + build de produção
```

O app abre na tela de conexão, onde você informa (e pode marcar **Salvar
token neste dispositivo**, opcionalmente com senha — ver
[Token salvo no dispositivo](#token-salvo-no-dispositivo)):

1. **Repositório de dados** — link do repositório que guarda os JSONs (ex.:
   `https://github.com/seu-usuario/BlackArts-data`).
2. **Token do GitHub** — token *fine-grained* com **Contents: Read and write**
   apenas nesse repositório. Ele fica só no `sessionStorage` da aba e nunca é
   enviado para outro servidor além da `api.github.com`.

O repositório escolhido fica salvo no `localStorage` deste navegador e pode ser
trocado depois em **Configurações → Repositório de dados**.

## Token salvo no dispositivo

Por padrão o token vive só no `sessionStorage` e some ao fechar a aba. Na tela
de conexão há a opção de salvá-lo no IndexedDB; em **Configurações** são duas
opções independentes: **Token neste dispositivo** (marcar/desmarcar salva ou
remove o token) e **Senha do token salvo** (definir, trocar ou remover a senha
do que já está salvo).

- **Com senha** — a chave vem da senha via PBKDF2 (210 mil iterações, SHA-256)
  e o token é cifrado com AES-GCM. Ao abrir o Control System, a senha é pedida
  na tela de desbloqueio. A senha nunca é gravada; esquecê-la exige remover o
  token salvo (botão **Remover** ou “Esqueci a senha”) e conectar de novo.
- **Sem senha** — o token também é cifrado com AES-GCM, mas a chave aleatória
  fica no mesmo IndexedDB. Isso protege contra leitura casual dos dados, não
  contra alguém com acesso ao navegador/dispositivo. Por isso a senha é
  recomendada.

Criptografia exige WebCrypto, disponível em HTTPS e em `localhost`. Se o
navegador não oferecer, o app avisa e a conexão continua funcionando apenas com
o token da sessão. **Desconectar** encerra a sessão sem apagar o token salvo, e
conectar sem marcar a opção remove o token salvo anterior para manter sessão e
cofre coerentes.

## O que o repositório de dados precisa ter

Um **`config.json` na raiz do repositório** é obrigatório. Sem ele o app
BlackArts não recebe a versão do conteúdo nem os endereços dos dados. O formato
é:

```json
{
  "version": 3,
  "updatedAt": "2026-11-28T00:34:00.547Z",
  "dataUrls": {
    "audio": "https://raw.githubusercontent.com/dono/BlackArts-data/main/audio.json",
    "image": "https://raw.githubusercontent.com/dono/BlackArts-data/main/image.json",
    "video": "https://raw.githubusercontent.com/dono/BlackArts-data/main/video.json",
    "text": "https://raw.githubusercontent.com/dono/BlackArts-data/main/text.json",
    "rows": "https://raw.githubusercontent.com/dono/BlackArts-data/main/rows.json"
  }
}
```

- `version` e `updatedAt` são controlados pelo Control System: toda publicação
  avança o número e a data. O app compara `version` com a cópia local para
  decidir se baixa o catálogo de novo.
- `dataUrls` é a parte modular: cada chave aponta para onde aquele JSON deve
  ser buscado, podendo ficar em outro repositório, branch ou CDN. Endereços
  `/blob/` do GitHub são convertidos automaticamente para `/raw/`. Chaves
  ausentes caem no padrão `<repositório>/<branch>/<arquivo>.json`.
- Os JSONs são listas: as mídias contêm obras (`id`, `type`, `url`, e campos
  opcionais como `title`, `creator`, `year`, `tags`); `rows.json` contém as
  fileiras da home (`id`, `title`, `tags`, `types`).

`dataUrls` pode ser editado em **Configurações → Endereços dos dados**. A tela
também permite editar o link do repositório. Ao abrir, os campos vazios são
preenchidos automaticamente com os endereços do `config.json` remoto e, quando
um endereço não está definido, com o padrão do repositório — sempre com um
aviso explicando o caso:

- **config.json encontrado** — os endereços são carregados e exibidos.
- **config.json sem endereços** — os campos faltantes recebem o padrão; salvar
grava todos no arquivo.
- **config.json ausente** — os campos recebem o padrão; salvar cria o arquivo.
- **config.json inválido** — os campos recebem o padrão; salvar sobrescreve o
  arquivo com o conteúdo válido (usa o sha existente, sem duplicar).

O botão **Detectar endereços** repete a detecção a qualquer momento, preenchendo
somente os campos vazios.

### Fork ou estudo

O repositório de referência, pronto para ser forkado ou usado como exemplo, é
**[LuquinhasAMC/BlackArts-data](https://github.com/LuquinhasAMC/BlackArts-data)**.
Faça um fork, ajuste o link na tela de conexão e use um token com acesso ao seu
fork.

### Estrutura incompleta (fallback)

Se `config.json` ou algum dos JSONs não existirem, o Control System continua
abrindo com listas vazias e mostra um aviso **“Estrutura incompleta no
repositório”**. O botão **Criar estrutura** grava, via API do GitHub, o
`config.json` e os arquivos ausentes com `[]` — desde que o token tenha
permissão de escrita. Sem essa permissão, crie os arquivos manualmente no
GitHub; o `config.json` pode começar exatamente como no exemplo acima.

## Lixeira local

Obras excluídas vão para **Sistema → Lixeira** em vez de desaparecerem de vez.
A lixeira é local (localStorage deste navegador), em tabela com busca e seleção
múltipla, e permite **restaurar** (a obra volta ao arquivo de mídia) ou **apagar
definitivamente**. As entradas não têm tela de edição. Restaurar e apagar não
alteram o GitHub até você publicar; apagar definitivamente só remove a cópia
local da lixeira.

## Relação com o app BlackArts

O BlackArts lê o `config.json` do repositório e usa o campo `dataUrls`. Como o
app é distribuído também como APK e não recebe um parâmetro de repositório por
API, o link base do repositório fica no arquivo local
`BlackArts/public/config.json`:

```json
{
  "dataBaseUrl": "https://raw.githubusercontent.com/LuquinhasAMC/BlackArts-data/main"
}
```

Quem for fazer fork deve editar esse arquivo no projeto do app (o Control System
não altera o código do BlackArts). O Control System apenas grava o
`config.json` e os JSONs no repositório escolhido.
