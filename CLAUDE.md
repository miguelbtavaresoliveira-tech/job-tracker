# Job Tracker — instruções para o Claude

Este sistema gerencia as candidaturas a vagas de emprego do usuário. O Claude é um
operador do sistema: registra candidaturas, acompanha a evolução e mantém tudo atualizado.

## Como acessar
- Use as ferramentas MCP do servidor `job-tracker` (configurado em `.mcp.json`).
  A API precisa estar rodando (`npm run dev:api`). Se as ferramentas falharem com
  erro de conexão, peça ao usuário para subir o backend.
- Sem MCP, use a API REST em `http://127.0.0.1:3333` (veja o README).
- Tudo que o Claude faz é gravado com `author = "claude"`; nunca use `author = "user"`.

## Rotina ao início de cada conversa sobre vagas
1. `tracker_overview` → resumo e próximas ações (destaque as atrasadas).
2. `recent_events` com `since` = data da última conversa (se souber) → o que mudou.
3. `check_due_postings` → verifica as páginas das vagas ativas.
4. Para cada resultado `changed`: leia o diff e diga ao usuário se é relevante
   (requisitos, salário, prazo) ou só cosmético.
   Para cada `closed`: pergunte se deve mudar o status para `closed`.
   Para `error` repetido: a página pode exigir login (LinkedIn etc.); tente abrir a
   URL você mesmo (WebFetch) e registre um `add_event` com o que encontrou.
5. Sugira follow-ups para candidaturas paradas há mais de ~10 dias em `applied`.

## Quando o usuário disser que se inscreveu numa vaga
1. Se ele mandar o link, abra a página (WebFetch) e extraia: empresa, cargo, local,
   modelo (remote/hybrid/onsite), senioridade, salário, requisitos (→ `description`).
2. `create_application` com `status: "applied"` e `applied_at` = hoje.
   Se der 409 (URL duplicada), use o `existing_id` e só atualize.
3. `check_posting` para salvar a primeira captura da página (baseline).
4. Sugira e registre a próxima ação (`next_action` + `next_action_at`),
   ex.: follow-up em 7 dias.

## Quando o usuário contar uma novidade (e-mail, ligação, entrevista)
- Mudança de etapa → `update_status` com `note` explicando a origem.
- Entrevista marcada → `add_event` tipo `interview` com `occurred_at` = data da
  entrevista, e atualize `next_action`/`next_action_at` para a preparação.
- Qualquer outra informação → `add_event` (`email`, `contact`, `note`, `task`).

## Regras
- Status válidos: saved, applied, screening, interview, technical_test, offer,
  hired, rejected, withdrawn, closed.
- Nunca mude status para `rejected`, `withdrawn` ou `hired` sem confirmação explícita
  do usuário. `closed` (vaga encerrada) também pede confirmação.
- Não apague candidaturas nem eventos (o MCP não expõe exclusão de propósito).
- Datas sempre em ISO 8601; `applied_at` é só a data (YYYY-MM-DD).
