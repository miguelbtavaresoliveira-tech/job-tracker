# Job Tracker

Sistema para gerenciar candidaturas a vagas de emprego, feito para ser usado por você
**e pelo Claude**, juntos.

- **backend/** — API REST em TypeScript + Fastify, arquitetura MVC, MySQL
- **frontend/** — Next.js (App Router) + React
- **mcp/** — servidor MCP que expõe a API como ferramentas para o Claude
- **CLAUDE.md** — protocolo que o Claude segue para operar o sistema

## Requisitos
- Node.js 20+
- MySQL 8 (ou MariaDB 10.6+) rodando localmente

## Instalação

```bash
npm install
```

```bash
cp backend/.env.example backend/.env
```

Edite `backend/.env` com o usuário e senha do seu MySQL, depois crie o banco e as tabelas:

```bash
npm run db:migrate
```

> **Erro `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`?** O MySQL 8 usa o login `caching_sha2_password`,
> que, sem TLS, precisa buscar a chave do servidor. Confira se o seu `backend/.env` tem
> `DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true` (já vem no `.env.example`). A opção só vale quando
> `DB_HOST` é `localhost`/`127.0.0.1`. Para um MySQL em outra máquina, use TLS.

## Rodando

Em um terminal:

```bash
npm run dev:api
```

Em outro:

```bash
npm run dev:web
```

Abra http://localhost:3000.

## Integração com o Claude

O Claude acessa o sistema pelo servidor MCP em `mcp/`. O arquivo `.mcp.json` já está
configurado: basta abrir o **Claude Code dentro desta pasta** (com a API rodando) e
aprovar o servidor `job-tracker` quando ele perguntar. O `CLAUDE.md` é carregado
automaticamente e diz ao Claude como agir.

Exemplos do que você pode dizer:
- "Me inscrevi nessa vaga: https://..." → o Claude lê a página, registra tudo e agenda o follow-up.
- "A recrutadora da Acme me chamou pra entrevista dia 5 às 10h" → muda status, registra a entrevista.
- "O que mudou nas minhas vagas?" → verifica as páginas e resume as novidades.

Para usar no **Claude Desktop**, adicione em `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "job-tracker": {
      "command": "npx",
      "args": ["tsx", "/CAMINHO/ABSOLUTO/job-tracker/mcp/src/index.ts"],
      "env": { "JOB_TRACKER_API_URL": "http://127.0.0.1:3333" }
    }
  }
}
```

### Ferramentas MCP
| Ferramenta | O que faz |
|---|---|
| `tracker_overview` | Totais por status, últimos 7 dias, próximas ações |
| `list_applications` | Lista com filtros (status, busca, ativas) |
| `get_application` | Detalhe + linha do tempo |
| `create_application` | Registra candidatura (409 se a URL já existe) |
| `update_application` | Edita campos |
| `update_status` | Muda status e registra na linha do tempo |
| `add_event` | Anotação, entrevista, e-mail, contato, tarefa |
| `check_posting` | Verifica a página de uma vaga agora |
| `check_due_postings` | Verifica todas as vagas ativas pendentes |
| `recent_events` | O que aconteceu desde uma data |
| `get_posting_snapshot` | Texto salvo da vaga (útil quando ela sai do ar) |

Tudo que o Claude grava fica marcado como **Claude** na linha do tempo, separado do
que você fez e do que o sistema detectou sozinho.

## Monitoramento das vagas

O backend baixa a página de cada vaga ativa, extrai o texto, ignora ruído (ex.:
"publicada há 3 dias", "120 candidatos") e compara com a captura anterior:

- **mudou** → evento `page_change` com as linhas adicionadas/removidas
- **encerrada** (HTTP 404/410 ou textos como "vaga encerrada", "no longer accepting
  applications") → evento `posting_closed`. O status não muda sozinho: você ou o
  Claude confirmam.

Disparo: botão "Verificar vagas" no front, ferramenta `check_due_postings` do Claude,
ou automático definindo `CHECK_INTERVAL_MINUTES` no `backend/.env`.

**Limitação:** páginas que exigem login ou que só renderizam com JavaScript (LinkedIn
principalmente) podem não ser legíveis. Nesses casos o Claude abre a página com as
próprias ferramentas e registra o que encontrou manualmente.

## API REST

| Método | Rota | Descrição |
|---|---|---|
| GET | `/health` | Status da API |
| GET | `/applications?status=&q=&active=&sort=&order=&limit=&offset=` | Lista |
| POST | `/applications` | Cria |
| GET | `/applications/:id` | Detalhe + eventos |
| PATCH | `/applications/:id` | Edita campos |
| PATCH | `/applications/:id/status` | `{ status, note?, author?, occurred_at? }` |
| DELETE | `/applications/:id` | Exclui |
| GET | `/applications/:id/snapshot` | Texto capturado da página |
| GET/POST | `/applications/:id/events` | Lista / cria evento |
| DELETE | `/events/:id` | Exclui evento |
| GET | `/events/recent?since=&limit=` | Eventos de todas as candidaturas |
| POST | `/applications/:id/check` | Verifica a página da vaga |
| GET | `/tracking/due?olderThanHours=` | Vagas pendentes de verificação |
| POST | `/tracking/check-due?olderThanHours=` | Verifica todas as pendentes |
| GET | `/stats` | Resumo |

Se `API_KEY` estiver definida no `.env`, envie o header `x-api-key` (e configure
`JOB_TRACKER_API_KEY` no MCP e `NEXT_PUBLIC_API_KEY` no front).

## Estrutura do backend (MVC)

```
backend/src/
├── models/        # acesso ao MySQL (SQL parametrizado)
├── views/         # serialização das respostas JSON
├── controllers/   # recebem a requisição, validam, chamam services/models
├── services/      # regras de negócio (eventos automáticos, verificação de páginas)
├── schemas/       # validação com zod
├── routes/        # mapeamento rota → controller
├── database/      # conexão, schema.sql, migração
└── config/        # variáveis de ambiente
```
