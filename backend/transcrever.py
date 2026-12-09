"""Transcrição de voz do Sena Planner com faster-whisper.

Feito para fala rápida e palavras cortadas: filtro de silêncio, contexto do
trecho anterior e um "vocabulário de dica" com os nomes das suas abas e
projetos, para o modelo acertar termos próprios.

Dois modos:
  python transcrever.py <audio> <modelo> [dica]   transcreve um arquivo e sai
  python transcrever.py --servidor <modelo>       fica de pé, modelo carregado:
      lê um pedido JSON por linha no stdin  {"id", "audio", "dica", "anterior"}
      e responde um JSON por linha no stdout {"id", "ok", "texto", "segundos"}
<modelo> é uma pasta (D:\\Yuno\\models\\Speech\\faster-whisper-small) ou um nome
(small, medium), que o faster-whisper baixa na primeira vez.
"""
import json
import os
import sys
import time

BEAM = int(os.environ.get("WHISPER_BEAM", "1"))
VAD = os.environ.get("WHISPER_VAD", "0") == "1"
# um fio por núcleo físico: com hyperthreading, usar todos os fios deixa o Whisper mais lento
THREADS = int(os.environ.get("WHISPER_THREADS", "0")) or max(1, (os.cpu_count() or 4) // 2)
# frases que o Whisper costuma inventar em trechos de silêncio
INVENTADAS = ("legenda", "inscreva-se", "obrigado por assistir", "amara.org", "transcrição e legendas")


def carregar(modelo):
    from faster_whisper import WhisperModel
    return WhisperModel(modelo, device="cpu", compute_type="int8", cpu_threads=THREADS)


def transcrever(model, audio, dica="", anterior=""):
    inicio = time.time()
    prompt = "Anotações ditadas em português do Brasil sobre projetos, tarefas, prazos e ideias."
    if dica:
        prompt += f" Termos: {dica}."
    if anterior:
        prompt += f" {anterior[-300:]}"
    segmentos, info = model.transcribe(
        audio, language="pt", beam_size=BEAM, vad_filter=VAD, condition_on_previous_text=True,
        initial_prompt=prompt[:900], temperature=[0.0, 0.3])
    texto = " ".join(s.text.strip() for s in segmentos
                     if s.text.strip() and s.no_speech_prob < 0.7 and not any(x in s.text.lower() for x in INVENTADAS))
    return {"ok": True, "texto": texto, "duracao": round(info.duration, 1), "segundos": round(time.time() - inicio, 1)}


def servidor(modelo):
    try:
        model = carregar(modelo)
    except Exception as erro:
        print(json.dumps({"pronto": False, "erro": str(erro)[:300]}, ensure_ascii=False), flush=True)
        return
    print(json.dumps({"pronto": True}), flush=True)
    for linha in sys.stdin:
        try:
            pedido = json.loads(linha)
        except ValueError:
            continue
        try:
            resposta = transcrever(model, pedido["audio"], pedido.get("dica", ""), pedido.get("anterior", ""))
        except Exception as erro:  # o servidor cai para a transcrição do navegador
            resposta = {"ok": False, "erro": str(erro)[:300]}
        resposta["id"] = pedido.get("id")
        print(json.dumps(resposta, ensure_ascii=False), flush=True)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stdin.reconfigure(encoding="utf-8")
    if len(sys.argv) >= 3 and sys.argv[1] == "--servidor":
        servidor(sys.argv[2])
        return
    if len(sys.argv) < 3:
        print(json.dumps({"ok": False, "erro": "uso: transcrever.py <audio> <modelo> [dica]"}))
        return
    try:
        print(json.dumps(transcrever(carregar(sys.argv[2]), sys.argv[1], sys.argv[3] if len(sys.argv) > 3 else ""), ensure_ascii=False))
    except Exception as erro:
        print(json.dumps({"ok": False, "erro": str(erro)[:300]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
