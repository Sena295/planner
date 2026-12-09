# Sena Planner: imagem única com app, IA e transcrição de voz.
# Construir a partir da raiz do projeto: docker compose -f docker/docker-compose.yml up -d --build
FROM node:22-slim

# Whisper (faster-whisper) para transcrever a voz com precisão. O modelo é baixado
# no primeiro uso para /app/dados/modelos e fica salvo no volume.
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv \
 && rm -rf /var/lib/apt/lists/* \
 && python3 -m venv /opt/whisper \
 && /opt/whisper/bin/pip install --no-cache-dir faster-whisper==1.2.1

# Claude Code: deixa a IA usar a sua assinatura Claude (via CLAUDE_CODE_OAUTH_TOKEN), sem chave de API
RUN npm install -g @anthropic-ai/claude-code && npm cache clean --force

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .

ENV HOST=0.0.0.0 \
    TZ=America/Sao_Paulo \
    DATA_FILE=/app/dados/sena-planner-data.json \
    WHISPER_PYTHON=/opt/whisper/bin/python \
    WHISPER_MODELO=base \
    HF_HOME=/app/dados/modelos
EXPOSE 8877
CMD ["npm", "start"]
