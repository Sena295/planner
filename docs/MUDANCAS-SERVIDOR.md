# Mudanças deste projeto para rodar como servidor 24h

> Nota para qualquer IA/agente que abrir esta pasta depois: este arquivo existe
> para você não se perder se procurar algo que "devia estar aqui" e não achar
> mais no lugar óbvio. Tudo que foi movido ou alterado está mapeado abaixo.

## O que mudou

1. **Containerizado em Docker.** Antes rodava como serviço Windows (NSSM). Agora
   roda dentro de um container, construído por `Dockerfile` + `docker-compose.yml`
   + `.dockerignore` (criados nesta pasta em 2026-10-23).
2. **`preview-server.cjs`**: adicionada a constante `HOST` (lida de
   `process.env.HOST`, padrão `127.0.0.1`). O `.listen()` passou a usar `HOST`
   em vez do literal `'127.0.0.1'`.
   - **Por quê**: dentro de um container, o app precisa escutar em `0.0.0.0`
     pro Docker conseguir repassar a porta pra fora (ver explicação completa
     no `MUDANCAS-SERVIDOR.md` do projeto Conversor, é o mesmo motivo).
   - Segurança preservada: `docker-compose.yml` publica a porta como
     `127.0.0.1:8877:8877`, igual era antes com o serviço nativo.
3. **Dependência do "Manual das Agências" (drive de rede corporativo
   `G:\COMERCIAL\...`)**: esse recurso (`Dashboard Agencias.py` via drive de
   rede da GOL) **já não funcionava neste servidor antes da migração** — o
   drive `G:\` nunca existiu nesta máquina. Containerizar não quebrou nada
   que já funcionasse aqui; o código já tratava essa ausência sem travar
   (`try/catch` em volta das checagens de arquivo).
4. **Protegido por senha** (Caddy `basicauth`) desde a primeira configuração
   do servidor, porque lida com dados de planejamento pessoal/corporativo e
   não tinha autenticação própria. Isso não mudou com a containerização.

## Onde as coisas estão agora

| O quê | Onde |
|---|---|
| Serviço Windows antigo (NSSM `Planner`) | **Removido.** Não existe mais. |
| Como rodar/parar agora | `docker compose up -d` / `docker compose down` dentro desta pasta |
| Logs do container | `docker logs planner-web-1` |
| Porta exposta no host | `127.0.0.1:8877` (igual antes) |
| Roteamento público + senha (Caddy) | `C:\Cloud\Backup\Main - Pessoal\Servidor\Caddyfile`, bloco da porta `9003` |
| Credenciais da senha | `.auth.servidor` nesta pasta (permissão de arquivo restrita) |

## O que NÃO mudou

- `index.html`, `build.cjs`, `src/*.js` (o app em si) não foram tocados.
- A senha de acesso continua a mesma gerada na configuração original do servidor.

## 2026-10-25 — Captura com IA e dados fora do container

- Versão nova com a área **Captura** (ver `MUDANCAS-CAPTURA.md`). Cópia da versão anterior em `backup-antes-captura-20261025/`.
- **Dados agora persistem no disco**: antes o `sena-planner-data.json` vivia só dentro do container e um rebuild voltava ao arquivo da pasta. Agora o compose monta `./dados:/app/dados` e o app grava em `DATA_FILE=/app/dados/sena-planner-data.json`. O `sena-planner-data.json` da raiz ficou só como cópia antiga.
- `atualizar-servidor.cmd`: na primeira vez faz `docker cp` dos dados vivos do container para `dados/`, guarda um backup datado e roda `docker compose up -d --build`.
- A imagem agora instala o Claude Code (`@anthropic-ai/claude-code`) para a IA usar a assinatura via `CLAUDE_CODE_OAUTH_TOKEN`.
- Credenciais da IA ficam em `.env` (modelo em `.env.exemplo`). `.env`, `.auth.servidor` e `dados/` estão no `.dockerignore` e não entram na imagem. Antes o `.auth.servidor` era copiado para dentro da imagem.
