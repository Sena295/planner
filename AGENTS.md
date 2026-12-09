# Instruções para agentes de IA

Quando o usuário pedir para **instalar** este projeto neste computador, siga exatamente o arquivo [INSTALAR.md](INSTALAR.md), na ordem, sem pular passos.

Regras:
- Nunca peça nem escreva segredos no chat. Crie o `.env` a partir de `.env.example` e peça ao usuário para colar os valores diretamente no arquivo.
- Nunca faça commit de `.env`, de `dados/` nem de chaves.
- Confirme que cada passo funcionou (por exemplo, abrir `http://127.0.0.1:8877`) antes de seguir.
- Se faltar algo que não está no repositório (segredos, dados), diga isso claramente em vez de inventar.
