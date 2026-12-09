# Planner na internet: https://planner.senaz.com.br

Configurado em 27/10/2026. O domínio principal `senaz.com.br` continua livre: o Planner usa só o subdomínio `planner`.

## Como está montado

| Peça | Onde |
|---|---|
| Domínio | Registrado no Registro.br, com DNS na Cloudflare (`aria.ns.cloudflare.com`, `julian.ns.cloudflare.com`), plano Free |
| Endereço | `planner.senaz.com.br` → túnel `planner-sena` (CNAME criado pelo cloudflared) |
| Túnel | Container `planner-tunel-1` (cloudflared 2025.8.1). Conexão de saída: nenhuma porta aberta no roteador |
| Credencial do túnel | `dados\cloudflared\<id>.json` e `config.yml`. Ficam fora da imagem, da rede e do Git. O `cert.pem` (que dá poder sobre o DNS) foi apagado depois do uso |
| Login | Um único acesso: o seu e-mail. A senha foi gerada aleatoriamente e entregue em `SENHA-PLANNER.txt` na Área de Trabalho; no servidor fica só o hash, em `dados\acesso.json` |

## Proteção

| Camada | O que faz |
|---|---|
| **HTTPS** | Certificado automático da Cloudflare. Tudo vai criptografado (TLS) até a Cloudflare, e de lá pelo túnel criptografado até o PC. |
| **Login** | Toda página e toda API pedem login. Sem senha definida, a porta da internet fica fechada (503). |
| **Senha** | Só fica o hash scrypt com sal. |
| **Sessão** | Token de 256 bits em cookie `HttpOnly`, `Secure` e `SameSite`. O JavaScript da página não lê esse cookie e o servidor guarda só o hash. Vale 30 dias, e "Sair deste aparelho" (menu ⋯) encerra a sessão. |
| **Tentativas** | 5 senhas erradas bloqueiam o IP por 15 min. 30 no total bloqueiam todos os logins por 15 min. |
| **Outros sites** | Proteção contra CSRF, cabeçalhos CSP e HSTS, e a página não abre dentro de iframe. |
| **Só no PC** | Atlas, ponte de IA e "abrir pasta" não existem pela internet. A leitura de links não acessa a rede de casa. |
| **Dois aparelhos** | Uma tela desatualizada não grava por cima do que outro aparelho salvou. |

`http://127.0.0.1:8877` continua sem login, mas só funciona dentro deste PC.

## No dia a dia

- **O PC precisa estar ligado,** com o Docker aberto (o início automático está ligado). O túnel volta sozinho junto com o Docker.
- **Trocar a senha:** dois cliques em `definir-senha.cmd`. Isso desconecta todos os aparelhos.
- **Atualizar o Planner:** `atualizar-docker.cmd`. Ele vê `dados\cloudflared\config.yml` e sobe o túnel junto.
- **Tirar da internet:** `docker compose -f docker\docker-compose.yml --profile internet stop tunel`. Para voltar, rode `atualizar-docker.cmd`.
- **Camada extra opcional:** na Cloudflare, em *Zero Trust* › *Access* › *Applications* › *Self-hosted*, use `planner.senaz.com.br` com a política *Allow* para o seu e-mail. Assim a Cloudflare pede um código por e-mail antes do login.

## Recriar o túnel do zero (outro computador, por exemplo)

```
docker run --rm -v "%CD%\dados\cloudflared:/home/nonroot/.cloudflared" cloudflare/cloudflared:2025.8.1 tunnel login
docker run --rm -v "%CD%\dados\cloudflared:/home/nonroot/.cloudflared" cloudflare/cloudflared:2025.8.1 tunnel create planner-sena
docker run --rm -v "%CD%\dados\cloudflared:/home/nonroot/.cloudflared" cloudflare/cloudflared:2025.8.1 tunnel route dns planner-sena planner.senaz.com.br
```

Depois, crie o `dados\cloudflared\config.yml` com o id do túnel (veja o modelo abaixo), apague o `cert.pem` e rode `atualizar-docker.cmd`.

```yaml
tunnel: <id>
credentials-file: /etc/cloudflared/<id>.json
no-autoupdate: true
ingress:
  - hostname: planner.senaz.com.br
    service: http://web:8880
  - service: http_status:404
```

Os testes de segurança ficam em `tests/test-acesso.cjs` e rodam no `npm test`.
