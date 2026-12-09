# Como atualizar o Docker do Planner

> **Para levar o Planner de vez para o servidor e deixar online 24 horas em https://planner.senaz.com.br, siga o [MIGRAR-PARA-O-SERVIDOR.md](MIGRAR-PARA-O-SERVIDOR.md).** Este guia aqui é só para atualizar a versão.

Este guia vale para qualquer computador com Docker Desktop. Foi assim que o Planner foi atualizado no Docker deste PC (192.168.1.3) em 25/10/2026, e é o mesmo procedimento para o outro computador, o servidor (192.168.1.13), onde o Planner fica online pela porta 9003.

## Resumo em 3 passos

1. **Ter esta pasta no computador.** No servidor, ela já está em `C:\Cloud\Backup\Main - Pessoal\Planner Agent`, porque é a mesma pasta de rede. Não precisa copiar nada.
2. **Criar o `.env` uma vez**, com o token da IA. Ver a seção [IA no Docker](#ia-no-docker-o-env).
3. **Dar dois cliques em `atualizar-docker.cmd`**, dentro desta pasta. Pronto.

O script faz sozinho o seguinte:

| Etapa | O que acontece |
| --- | --- |
| Dados | Na primeira vez, procura os seus dados do Planner antigo, nesta ordem: dentro do container `planner-web-1`, depois em `legado\planner-antigo\dados\` e por fim em `legado\planner-antigo\sena-planner-data.json`. Copia o que encontrar para `.\dados\`. |
| Backup | Guarda uma cópia datada em `dados\backups\` antes de mexer em qualquer coisa. |
| Docker | Roda `docker compose -f docker\docker-compose.yml up -d --build`. O projeto continua se chamando `planner` e o container `planner-web-1`, então ele **substitui** o Planner antigo no lugar, na mesma porta `127.0.0.1:8877`. |
| Conferência | Espera o app responder e mostra se a IA e a voz (Whisper) estão ligadas. |

O Caddy do servidor não muda: a porta 9003, com a mesma senha, continua apontando para `127.0.0.1:8877`.

## Passo a passo no servidor (192.168.1.13)

1. Abra o **Docker Desktop** e espere ficar verde.
2. Abra a pasta `C:\Cloud\Backup\Main - Pessoal\Planner Agent`.
3. Se ainda não existe, crie o `.env`. Veja a próxima seção.
4. Dê dois cliques em **`atualizar-docker.cmd`**. O primeiro build demora de 3 a 6 minutos, porque instala o Whisper. Os próximos levam segundos.
5. No fim, ele deve mostrar algo como:
   `{"ia":true,"modelo":"Claude (sua assinatura)", ... "voz":{"whisper":true,"modelo":"Whisper base"}}`
6. Abra `http://127.0.0.1:9003`, que é o atalho de sempre. Na primeira vez que você abrir a Captura, o Whisper baixa o modelo (cerca de 140 MB) para `dados\modelos`. Depois disso fica salvo.

A pasta antiga `legado\planner-antigo` pode ficar onde está, como histórico. Ela não é mais usada pelo Docker.

## IA no Docker (o `.env`)

Dentro do Docker não existe o login do Claude deste PC, então a IA precisa de um token. Faça uma vez:

1. Copie `.env.exemplo` para `.env`, na mesma pasta.
2. Escolha **uma** das opções:
   - **Assinatura Claude (recomendado, sem custo extra):** num computador com o Claude Code instalado, rode o comando abaixo, faça o login e cole o token que aparece (começa com `sk-ant-oat`) em `CLAUDE_CODE_OAUTH_TOKEN=`.
     ```
     claude setup-token
     ```
   - **Chave paga da API:** coloque a chave em `ANTHROPIC_API_KEY=`.
   - **Modelo local (Yuno/llama.cpp) no mesmo computador:** `IA_LOCAL_URL=http://host.docker.internal:8080/v1/chat/completions`.
3. Rode `atualizar-docker.cmd` de novo.

O `.env` fica só no computador. Ele não entra na imagem, nem na pasta de rede copiada, nem no Git.

Sem o `.env`, o Docker tenta a **ponte**: usa a IA do Planner que roda no próprio PC (atalho `Abrir Planner com IA`, porta 8878, que já usa o seu login do Claude). É assim que o Docker deste PC tem IA sem token. Para isso ficar sempre ligado, rode `ativar-inicio-automatico.cmd` uma vez.

Se nem o `.env` nem a ponte estiverem disponíveis, a Captura usa o **modo local** (sem IA). Ele separa as frases em tarefas e entende datas como "amanhã às 10h".

## Por que os dois Dockers mostram coisas diferentes

Cada Docker guarda os dados no **próprio** `dados\sena-planner-data.json`. O deste PC fica em `D:\OverAll 2\dados`, e o do servidor em `C:\Cloud\Backup\Main - Pessoal\Planner Agent\dados`. Eles não se falam, então a mesma conta mostra conteúdos diferentes em cada um.

Para ter **um Planner só**, use o do servidor como o oficial e abra por ele em todos os computadores. O Docker deste PC serve para teste.

Para trazer o que você fez aqui para o servidor:

1. Neste PC, abra o Planner, clique no menu `...` do topo e escolha **Exportar backup**.
2. No servidor, use **Importar backup**.

## Comandos úteis

```
docker compose -f docker\docker-compose.yml ps        (ver se está rodando)
docker logs planner-web-1 --tail 50                   (ver erros)
docker compose -f docker\docker-compose.yml restart   (reiniciar)
docker compose -f docker\docker-compose.yml down      (parar)
```

## Se algo der errado

| Sintoma | O que fazer |
| --- | --- |
| "O Docker não está rodando" | Abra o Docker Desktop e espere ficar verde. |
| `"ia":false` | Falta o `.env`, ou o token está errado ou expirou. Gere outro com `claude setup-token`. |
| `"whisper":false` | O build não instalou o Whisper. Rode o script de novo e veja o fim de `docker logs planner-web-1`. |
| O Planner abriu vazio | Os dados não foram achados. Copie o `sena-planner-data.json` antigo para `.\dados\` e rode o script de novo. |
| Quero voltar para a versão anterior | Os dados antigos ficam em `dados\backups\`, e a versão anterior do app continua em `legado\planner-antigo`. Nela, rode `docker compose up -d --build`. |
