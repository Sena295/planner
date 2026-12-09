# Levar o Planner para o servidor (192.168.1.13) e deixar online 24 horas

> **Pasta unificada (28/10/2026).** As antigas `OverAll` (Planner com IA) e `Planner` (versão antiga, sem IA) viraram **uma só: `Planner Agent`**. A versão antiga continua guardada, sem nada apagado, em `Planner Agent\legado\planner-antigo` (com o histórico git e os dados antigos). A versão básica de teste fica em `Planner Agent\legado\planner-basico`. Quem tinha atalho ou caminho para `...\OverAll` ou `...\Planner` precisa apontar para `...\Planner Agent`.

Objetivo: o Planner passa a rodar no Docker do servidor, que fica ligado o tempo todo, e continua em **https://planner.senaz.com.br**. O PC que usa no dia a dia deixa de ser necessário para o site ficar no ar.

> **Quer que o Claude do servidor faça a instalação?** Abra o Claude Code na pasta `Planner Agent` do servidor e cole o conteúdo de [`PROMPT-CLAUDE-SERVIDOR.txt`](PROMPT-CLAUDE-SERVIDOR.txt). Antes disso, rode `migrar-para-o-servidor.cmd` no PC (passo 1 abaixo).

## Onde está a pasta

| Onde | Caminho |
|---|---|
| Na rede (de qualquer computador) | `\\192.168.1.13\Backup\Main - Pessoal\Planner Agent` |
| No próprio servidor | `C:\Cloud\Backup\Main - Pessoal\Planner Agent` (é a mesma pasta, vista por dentro) |
| No PC de desenvolvimento (cópia de trabalho) | `D:\OverAll 2` |

O código já está na pasta de rede, então **não precisa copiar nada**. Faltam os dados e a credencial do túnel, que ficam em `dados\` e de propósito não vão junto com o código.

## Como o Planner funciona (contexto para quem for instalar)

- **Um container só** (`planner-web-1`) com o app, a IA e o Whisper (transcrição de voz). Dados, senha e modelo do Whisper ficam na pasta `dados\` do disco, que é montada no container. Reconstruir a imagem não apaga nada.
- **Duas portas dentro do container:**
  - `8877`, sem login, publicada **só em `127.0.0.1`** do computador. É a que o Caddy do servidor (porta 9003, com senha) já usa e continua usando.
  - `8880`, **sempre com login**, **não publicada** no computador. Só o container do túnel enxerga.
- **Túnel da Cloudflare** (`planner-tunel-1`): faz uma conexão de saída até a Cloudflare e entrega `planner.senaz.com.br` para `web:8880`. Não abre nenhuma porta no roteador. A credencial dele fica em `dados\cloudflared\`.
- **Login único:** o e-mail de acesso e o hash da senha ficam em `dados\acesso.json`. Para trocar a senha: `definir-senha.cmd`.
- **IA:** dentro do Docker não existe o login do Claude do PC. Veja o passo 4.
- **Voz:** o Whisper `base` roda no próprio container. No primeiro uso ele baixa o modelo (cerca de 140 MB) para `dados\modelos`.

## Regras que não podem ser quebradas

1. **Só um computador com o túnel ligado.** Se o PC e o servidor rodarem o túnel ao mesmo tempo, a Cloudflare divide os acessos entre os dois, e cada um tem dados diferentes. O script de migração já desliga o túnel do PC.
2. **Nunca publicar a porta 8880** no `docker-compose.yml`, nem abrir porta no roteador.
3. **Não copiar `dados\` com `robocopy /MIR`.** Isso apaga o que só existe no destino.
4. Depois da migração, **use só o Planner do servidor.** O do PC passa a ser só teste.

## Passo a passo

### 1. No PC (onde está o Planner hoje): mover os dados e o túnel

Dê dois cliques em **`migrar-para-o-servidor.cmd`** (na pasta `D:\OverAll 2`) e digite `SIM`. Ele faz, nesta ordem:

1. Desliga o túnel deste PC (assim o site sai do ar por alguns minutos, até o passo 3).
2. Para o Planner por alguns segundos, para o arquivo de dados não mudar durante a cópia.
3. Guarda um backup datado dos dados deste PC.
4. Copia para `\\192.168.1.13\Backup\Main - Pessoal\Planner Agent\dados`: as tarefas e notas (`sena-planner-data.json`), o login (`acesso.json`), as sessões, as chaves de IA (`ia-config.json`, se existirem) e a credencial do túnel (`cloudflared\`). Se o servidor já tinha um arquivo de dados, ele é guardado como `...antes-da-migracao-AAAAMMDD-HHMMSS`.
5. Renomeia a pasta `dados\cloudflared` deste PC para `cloudflared.movido-para-servidor`, para o `atualizar-docker.cmd` daqui não ligar o túnel de novo por engano.
6. Religa o Planner deste PC (sem túnel).

Para só **ver** o que ele faria, sem mudar nada: `migrar-para-o-servidor.cmd /ver`.

### 2. No servidor: Docker Desktop

Abra o **Docker Desktop** e espere ficar verde (o ícone da baleia sem avisos).

### 3. No servidor: subir o Planner e o túnel

1. Abra `C:\Cloud\Backup\Main - Pessoal\Planner Agent`.
2. Dê dois cliques em **`atualizar-docker.cmd`**. O primeiro build demora de 3 a 6 minutos (instala o Whisper). Como já existe `dados\cloudflared\config.yml`, ele liga o túnel junto.
3. No fim, ele mostra algo como `"voz":{"whisper":true,"modelo":"Whisper base"}`. Confira também: `docker ps` deve listar `planner-web-1` e `planner-tunel-1`.
4. Abra **https://planner.senaz.com.br** (de outro aparelho, com o Wi-Fi desligado, se puder) e entre com o seu e-mail e a senha de sempre. As suas tarefas devem estar lá.

### 4. No servidor: IA (Captura, Agentes, Planejar meu dia)

No PC, a IA vem do seu login do Claude pela "ponte" (porta 8878), que não existe no servidor. Escolha **uma** opção:

- **Assinatura do Claude (recomendado):** num computador com o Claude Code instalado, rode `claude setup-token`, faça o login e copie o token (começa com `sk-ant-oat`). No servidor, copie `.env.exemplo` para `.env`, cole o token em `CLAUDE_CODE_OAUTH_TOKEN=` e rode `atualizar-docker.cmd` de novo.
- **IA online grátis (Gemini):** abra o Planner, menu ⋯ › **Motores de IA**, cole a chave do Gemini (https://aistudio.google.com/apikey) e escolha como preferido. Se o PC tinha chave, ela já veio na migração.

Sem nenhuma das duas, a Captura funciona no **modo local** (sem IA): separa frases em tarefas e entende datas como "amanhã às 10h".

### 5. No servidor: ficar ligado 24 horas

- **Docker junto com o Windows:** Docker Desktop › Settings › General › *Start Docker Desktop when you sign in*. Neste PC isso sozinho não bastou, então também coloque um atalho do Docker Desktop em `shell:startup` (Win+R, digite `shell:startup`, cole um atalho de `C:\Program Files\Docker\Docker\Docker Desktop.exe`).
- **Entrar no Windows sozinho** depois de uma queda de energia: o Docker Desktop só abre depois de uma conta entrar. Se o servidor estiver num local seguro, ative o login automático (Win+R › `netplwiz`).
- **Não suspender:** Configurações › Sistema › Energia › Suspender = **Nunca** (na tomada).
- **Teste final:** reinicie o servidor e, uns 5 minutos depois, abra https://planner.senaz.com.br.

## Se algo der errado

| Sintoma | O que fazer |
|---|---|
| Erro **1033** da Cloudflare | O túnel não está ligado: o Docker está fechado ou `planner-tunel-1` parou. Abra o Docker Desktop e rode `atualizar-docker.cmd`. |
| Página de login não abre, mas `127.0.0.1:9003` abre | Túnel parado: `docker logs planner-tunel-1 --tail 30`. |
| "O acesso pela internet ainda não foi configurado" | Falta `dados\acesso.json` no servidor. Rode `definir-senha.cmd` lá. |
| O Planner abriu vazio | `dados\sena-planner-data.json` não foi copiado. Copie o backup de `dados\backups` ou rode o script do PC de novo. |
| Dois Planners diferentes aparecem | O túnel está ligado nos dois computadores. No PC: `docker compose -f docker\docker-compose.yml --profile internet stop tunel`. |
| `"ia":false` | Falta o `.env` ou o token expirou: passo 4. |
| Quero voltar para o PC | No servidor: `docker compose -f docker\docker-compose.yml --profile internet stop tunel`. No PC: renomeie `dados\cloudflared.movido-para-servidor` de volta para `cloudflared` e rode `atualizar-docker.cmd`. Traga também o `sena-planner-data.json` mais novo do servidor. |

## Segurança

- A pasta `dados\cloudflared\` dá o poder de colocar um computador no ar com o seu domínio. Depois de confirmar que o servidor funciona, mantenha só uma cópia dela (a do servidor) e guarde um backup num lugar protegido.
- Quem tiver acesso à pasta de rede `Planner Agent\dados` consegue ver os seus dados e o hash da senha. Confira quem tem acesso a essa pasta compartilhada.
- Para trocar a senha ou desconectar todos os aparelhos: `definir-senha.cmd`.
