# Instalar o Planner em outro computador

Este repositório contém **só o código**. Segredos (`.env`) e dados pessoais (`dados/`) **não estão aqui, de propósito**. Siga os passos na ordem.

## O que você precisa antes

- Git
- Docker Desktop (Windows/macOS) ou Docker Engine + Compose (Linux)
- Opcional, para rodar sem Docker: Node.js 22 ou superior

## Passo a passo (Docker, recomendado)

1. Baixe o código:
   ```powershell
   git clone https://github.com/Sena295/planner.git
   cd planner
   ```
2. Crie o arquivo de segredos a partir do modelo:
   ```powershell
   copy .env.example .env
   ```
   Abra o `.env` e preencha **uma** das opções de IA (o arquivo explica cada uma):
   - `CLAUDE_CODE_OAUTH_TOKEN`: gere com `claude setup-token` (usa a assinatura Claude).
   - ou `ANTHROPIC_API_KEY`: chave paga da API.
   Sem nenhuma das duas o Planner abre, mas a captura por IA fica desligada.
3. Suba o Planner:
   ```powershell
   docker compose -f docker/docker-compose.yml up -d --build
   ```
4. Abra `http://127.0.0.1:8877`.

## Sem Docker

```powershell
npm ci
npm start
```
O app sobe em `http://127.0.0.1:8877` (a porta pode mudar com a variável `PORT`).

## Seus dados (projetos, tarefas, notas)

Ficam na pasta `dados/`, que **não vai para o GitHub**. Para continuar de onde parou em outro computador, copie o arquivo `dados/sena-planner-data.json` do computador antigo (ou um backup de `dados/backups/`) para a mesma pasta no novo. Sem isso o Planner começa vazio.

## Testar

```powershell
npm test
```

## Atualizar depois

```powershell
git pull
docker compose -f docker/docker-compose.yml up -d --build
```
