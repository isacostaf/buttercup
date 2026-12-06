# 🌼 Buttercup

Caderno de receitas pessoal, feito para usar no iPhone como app da Tela de Início (PWA).

HTML + CSS + JavaScript puro — sem build, sem dependências.

## Estrutura

```
public/
  index.html     metatags de PWA para iPhone
  styles.css     visual (cores, tamanhos, safe areas)
  app.js         telas: lista, receita, nova/editar
  lib.js         funções puras (porções, seções, busca, nome…), testadas
  config.js      URL e chave do Supabase (vazio = só no aparelho)
  db.js          Supabase + cache local (IndexedDB)
  sw.js          funciona offline
  manifest.json  nome, cores e ícones do app
  icon-*.png     ícones (gerados por scripts/make-icons.mjs)
api/parse.js   lê uma receita de um link (usado pelo app)
api/share.js   importa e salva direto (usado pelo Atalho do iPhone)
supabase/schema.sql   tabela e regras de segurança
tests/           testes unitários (npm test)
vercel.json      publica a pasta public/
```

## Publicar na Vercel

1. Suba a pasta `buttercup` para um repositório no GitHub.
2. Na Vercel: **Add New → Project**, escolha o repositório, framework **Other**. Não precisa de build.
3. Deploy.

## Instalar no iPhone

1. Abra o link da Vercel no **Safari**.
2. Toque em **Compartilhar → Adicionar à Tela de Início**.
3. Abra sempre pelo ícone. As receitas ficam guardadas *dentro do app instalado*, que é separado do Safari.

## Supabase (nuvem)

1. Crie um projeto em supabase.com.
2. **SQL Editor → New query**: cole o conteúdo de `supabase/schema.sql` e clique em **Run**.
3. **Authentication → Sign In / Providers**: deixe **Allow new users to sign up** ligado
   (assim qualquer pessoa cria a própria conta na tela de entrada, em **Criar conta**).
   - Com **Confirm email** ligado, a pessoa recebe um link para ativar a conta antes de entrar.
     Desligado, ela entra direto depois de criar a conta.
4. **Authentication → URL Configuration**: em **Site URL** coloque o endereço do app
   (ex.: `https://SEU-APP.vercel.app`). É para onde vão os links de "confirmar conta" e "esqueci minha senha".
5. **Project Settings → API**: copie a *Project URL* e a *anon public key* para `public/config.js`.
6. Faça commit e push. No iPhone, abra o app e entre (ou crie sua conta) — só na primeira vez.

### E-mails com o nome Buttercup

Os e-mails de "confirmar conta" e "esqueci minha senha" saem do Supabase. Para eles virem com a cara e o nome do Buttercup:

**Texto e visual** — Supabase → **Authentication → Emails → Templates**:

| Modelo | Assunto | Corpo (aba *Source*) |
|---|---|---|
| **Confirm signup** | `Confirme sua conta no Buttercup` | conteúdo de `supabase/emails/confirmar-conta.html` |
| **Reset password** | `Crie uma senha nova no Buttercup` | conteúdo de `supabase/emails/senha-nova.html` |

**Remetente "Buttercup"** — o nome e o endereço de quem envia só mudam com um servidor de e-mail próprio (SMTP).
O jeito mais simples é usar um Gmail só para o app:

1. Crie um Gmail novo para o app (ex.: `buttercup.receitas@gmail.com`).
2. Nessa conta: **Gerenciar sua Conta Google → Segurança** → ative a **Verificação em duas etapas** →
   procure **Senhas de app** → crie uma chamada "Supabase" e copie a senha de 16 letras.
3. Supabase → **Authentication → Emails → SMTP Settings** → **Enable custom SMTP**:
   - Sender email: o Gmail novo · Sender name: `Buttercup`
   - Host: `smtp.gmail.com` · Port: `465`
   - Username: o Gmail novo · Password: a senha de app do passo 2
4. Salve. Bônus: o e-mail padrão do Supabase só manda poucos e-mails por hora; com o Gmail o limite passa para centenas por dia.

Cada conta só vê as próprias receitas (regra `own recipes` do `schema.sql`). Ao tocar em **Sair**,
o app apaga deste aparelho as receitas e o nome da conta, para a próxima pessoa que entrar.

Na primeira entrada, as receitas que já estavam no iPhone são enviadas para a nuvem automaticamente.

## Importar receitas (ReciMe e sites de receita)

**Dentro do app:** toque em **+** → cole o link em *Importar de um link*. O app preenche nome, ingredientes,
modo de preparo, rendimento, fonte e foto; você confere e salva.

**Direto do ReciMe (botão Compartilhar → Buttercup):** usa um Atalho do iPhone.

1. Na Vercel → projeto → **Settings → Environment Variables**, crie:
   - `BUTTERCUP_IMPORT_TOKEN` = o código que está em `.env.local` (ou qualquer senha longa)
   - `SUPABASE_SECRET_KEY` = Supabase → Project Settings → API Keys → **Secret key** (`sb_secret_…`)
   - Opcional: `BUTTERCUP_USER_ID` = id da conta que recebe as receitas do Atalho.
     Sem ela, o Atalho salva na conta mais antiga (a primeira criada).

   Depois: **Deployments → ⋯ → Redeploy**.
2. No iPhone, app **Atalhos** → **+**:
   - Toque no nome no topo → **Buttercup**. Em ⓘ **Detalhes**: ative **Mostrar na Folha de Compartilhamento**.
   - No topo, em "Receber **qualquer** entrada", deixe só **Texto** e **URLs**. "Se não houver entrada": **Parar e Responder**.
   - Ação **Obter Conteúdo do URL**:
     - URL: `https://SEU-APP.vercel.app/api/share`
     - Mostrar mais → Método **POST** → Corpo da Solicitação **JSON**, dois campos de texto:
       `text` = *Entrada do Atalho* · `token` = o mesmo código do passo 1
   - Ação **Mostrar Notificação** → texto: *Conteúdo do URL*.
3. No ReciMe: **Exportar/Compartilhar → Buttercup**. Aparece "🌼 … salva no Buttercup" e a receita
   já está no app na próxima vez que abrir.

## Rodar no computador

`npm run dev` serve o app e as rotas `/api` em http://localhost:4173.

## Testes

`npm test` roda os testes unitários (test runner do próprio Node, sem instalar nada):

- `tests/lib.test.mjs`: porções (½, 2×…), quantidades, seções, busca e filtros, links da fonte, nome da saudação.
- `tests/import.test.mjs`: leitura de links, legendas do TikTok e receitas de sites (schema.org).
- `tests/api.test.mjs`: rotas `/api/share` (código do Atalho) e `/api/parse` (login), e conversão receita ⇄ Supabase.

Nenhum teste acessa a internet: as respostas dos sites e do Supabase são falsas (`tests/helpers.mjs`).

## Sobre os dados

- **Com Supabase:** as receitas ficam na nuvem (com backup) e uma cópia fica no aparelho para abrir rápido
  e ler sem internet. Criar/editar precisa de internet.
- **Sem Supabase** (`config.js` vazio): tudo fica só no aparelho e some se você apagar o app da Tela de Início.
