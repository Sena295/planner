"""Sena Planner Bridge v3 para o Atlas AGI.

Troca direta do atlas/planner_bridge.py: mesmas funções e mesmos retornos que o
brain.py, o server.py e o mentor_engine.py já usam. A diferença é COMO fala com o
Planner:

  v2 (antigo)  escrevia direto no sena-planner-data.json da pasta Planner antiga.
               O Planner novo não lê esse arquivo, e o app aberto no navegador
               sobrescrevia o que o Atlas escrevia. Sem arquivo, criava dados de exemplo.
  v3 (este)    conversa pela API do Planner (http://127.0.0.1:8877 por padrão):
               - leitura: GET /api/atlas/resumo e GET /api/state
               - escrita: POST /api/atlas/acoes (caixa de entrada). O Planner aplica
                 com a lógica dele, sem conflito. Se o Planner estiver desligado,
                 os pedidos ficam numa fila local e vão na próxima vez.

Novidades para o Atlas: capture() manda texto livre para a IA do Planner montar abas,
projetos e tarefas; start_timer()/stop_timer() ligam o cronômetro; o resumo traz a
próxima tarefa, as atrasadas, quem está sendo aguardado e o que está em andamento.

Configuração (opcional), em data/atlas_config.json:  "paths": {"planner_url": "http://127.0.0.1:8877"}
ou pela variável de ambiente SENA_PLANNER_URL. Só usa a biblioteca padrão do Python.
"""
from __future__ import annotations

import json
import logging
import os
import re
import urllib.error
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

try:  # dentro do pacote atlas
    from .config import load_config
except ImportError:  # rodando solto (testes)
    def load_config() -> dict[str, Any]:
        return {}

LOGGER = logging.getLogger("atlas.planner")
TIMEOUT = 8
FILA = Path(__file__).resolve().parent.parent / "data" / "planner_fila.json"


def planner_url() -> str:
    url = os.environ.get("SENA_PLANNER_URL") or load_config().get("paths", {}).get("planner_url") or "http://127.0.0.1:8877"
    return url.rstrip("/")


PUBLIC_PLANNER_URL = planner_url() + "/#hoje"


# ---------- HTTP ----------
def _req(method: str, rota: str, corpo: Any = None, timeout: int = TIMEOUT) -> dict[str, Any]:
    dados = json.dumps(corpo, ensure_ascii=False).encode("utf-8") if corpo is not None else None
    pedido = urllib.request.Request(planner_url() + rota, data=dados, method=method,
                                    headers={"Content-Type": "application/json", "X-Origem": "atlas"})
    try:
        with urllib.request.urlopen(pedido, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as exc:  # o Planner respondeu com erro: devolve o JSON dele
        try:
            return json.loads(exc.read().decode("utf-8"))
        except Exception:
            return {"ok": False, "erro": f"HTTP {exc.code}"}


def _ler_fila() -> list[dict[str, Any]]:
    try:
        return json.loads(FILA.read_text(encoding="utf-8"))
    except Exception:
        return []


def _gravar_fila(itens: list[dict[str, Any]]) -> None:
    try:
        FILA.parent.mkdir(parents=True, exist_ok=True)
        FILA.write_text(json.dumps(itens[-500:], ensure_ascii=False, indent=2), encoding="utf-8")
    except Exception as exc:
        LOGGER.error("Não consegui gravar a fila do Planner: %s", exc)


def _enviar(acoes: list[dict[str, Any]]) -> dict[str, Any]:
    """Manda ações à caixa de entrada; se o Planner estiver fora do ar, guarda na fila local."""
    fila = _ler_fila()
    try:
        resp = _req("POST", "/api/atlas/acoes", {"origem": "atlas", "acoes": fila + acoes})
        if resp.get("ids"):
            if fila:
                _gravar_fila([])
            return {"ok": True, "pedidos": resp["ids"][len(fila):], "entra": resp.get("entra", ""), "recusados": resp.get("recusados", [])}
        return {"ok": False, "erro": "; ".join(r.get("erro", "") for r in resp.get("recusados", [])) or resp.get("erro", "pedido recusado")}
    except (urllib.error.URLError, OSError, TimeoutError) as exc:
        LOGGER.warning("Planner fora do ar (%s); guardando %d ação(ões) na fila", exc, len(acoes))
        _gravar_fila(fila + acoes)
        return {"ok": True, "offline": True, "entra": "quando o Planner voltar"}


def enviar_pendentes() -> dict[str, Any]:
    """Esvazia a fila local (chamar de tempos em tempos, por exemplo no ciclo do Atlas)."""
    return _enviar([]) if _ler_fila() else {"ok": True, "pedidos": []}


# ---------- Leitura ----------
def load_planner_state() -> dict[str, Any]:
    """Estado completo do Planner (somente leitura). Nunca cria dados de exemplo."""
    try:
        estado = _req("GET", "/api/state")
        return estado if isinstance(estado, dict) else {}
    except Exception as exc:
        LOGGER.warning("Não consegui ler o estado do Planner: %s", exc)
        return {}


def save_planner_state(state: dict[str, Any]) -> bool:  # mantido por compatibilidade
    """Desativado de propósito: escrever o estado inteiro apagaria o que o app tem aberto.
    Use add_task, add_note, add_transaction, complete_task, delete_task ou capture."""
    LOGGER.warning("save_planner_state foi ignorado: use as funções de ação da v3")
    return False


def get_planner_summary() -> dict[str, Any]:
    """Resumo para responder por voz. Mantém as chaves da v2 e acrescenta as novas."""
    try:
        r = _req("GET", "/api/atlas/resumo")
    except Exception as exc:
        return {"ok": False, "erro": str(exc), "open_tasks_count": 0, "today_tasks_count": 0, "urgent_tasks_count": 0,
                "total_tasks": 0, "notes_count": 0, "today_tasks": [], "recent_notes": [], "public_url": PUBLIC_PLANNER_URL}
    tot = r.get("totais", {})
    compat = lambda t: {**t, "title": t.get("titulo"), "time": t.get("hora"), "due": t.get("prazo"), "priority": t.get("prioridade")}
    return {
        "ok": True,
        "total_tasks": tot.get("tarefas", 0), "open_tasks_count": tot.get("abertas", 0), "today_tasks_count": tot.get("hoje", 0),
        "urgent_tasks_count": tot.get("altaPrioridade", 0), "notes_count": tot.get("notas", 0),
        "overdue_count": tot.get("atrasadas", 0), "waiting_count": tot.get("aguardando", 0),
        "today_tasks": [compat(t) for t in r.get("hojeLista", [])[:6]],
        "overdue_tasks": [compat(t) for t in r.get("atrasadasLista", [])[:6]],
        "waiting_tasks": [compat(t) for t in r.get("aguardandoLista", [])[:6]],
        "next_task": compat(r["proxima"]) if r.get("proxima") else None,
        "doing_now": compat(r["fazendoAgora"]) if r.get("fazendoAgora") else None,
        "projects": r.get("projetos", []),
        "recent_notes": [{"id": n.get("id"), "text": n.get("texto"), "created": n.get("criado")} for n in r.get("notasRecentes", [])],
        "inbox": r.get("inbox", {}),
        "public_url": PUBLIC_PLANNER_URL,
    }


def _achar_tarefa(alvo: str, abertas: bool = True) -> dict[str, Any] | None:
    estado = load_planner_state()
    tarefas = [t for t in estado.get("tasks", []) if not abertas or t.get("status") != "Concluída"]
    alvo_n = alvo.strip().casefold()
    for t in tarefas:
        if t.get("id") == alvo:
            return t
    for t in tarefas:
        if str(t.get("title", "")).casefold() == alvo_n:
            return t
    for t in tarefas:
        if alvo_n and alvo_n in str(t.get("title", "")).casefold():
            return t
    return None


# ---------- Escrita (via caixa de entrada) ----------
def add_task(title: str, due: str | None = None, time_str: str | None = None, area: str = "trabalho", priority: str = "Alta",
             description: str = "", category: str = "Geral", requester: str = "Sena", tab: str = "", project: str = "",
             next_step: str = "", estimate_min: int = 0, waiting_for: str = "") -> dict[str, Any]:
    """Cria uma tarefa. Mesma assinatura da v2, com campos extras opcionais."""
    titulo = title.strip()
    if not titulo:
        return {"ok": False, "error": "Título da tarefa não pode ser vazio."}
    prio = "Alta" if "alta" in priority.lower() else ("Baixa" if "baixa" in priority.lower() else "Média")
    dados = {"titulo": titulo, "descricao": description.strip(), "prazo": due or datetime.now().strftime("%Y-%m-%d"),
             "hora": time_str or "", "area": "pessoal" if "pessoal" in area.lower() else "trabalho", "prioridade": prio,
             "categoria": category, "aba": tab, "projeto": project, "proximoPasso": next_step, "estimativaMin": estimate_min,
             "aguardando": waiting_for}
    r = _enviar([{"tipo": "tarefa", "dados": dados}])
    return {**r, "task": {"title": titulo, "due": dados["prazo"], "time": dados["hora"], "area": dados["area"], "priority": prio}}


def complete_task(target: str) -> dict[str, Any]:
    t = _achar_tarefa(target)
    if not t:
        return {"ok": False, "error": f"Tarefa '{target}' não encontrada."}
    r = _enviar([{"tipo": "concluir", "dados": {"alvo": t["id"]}}])
    return {**r, "task": {"id": t["id"], "title": t.get("title")}}


def delete_task(target: str) -> dict[str, Any]:
    t = _achar_tarefa(target, abertas=False)
    if not t:
        return {"ok": False, "error": f"Tarefa '{target}' não encontrada."}
    r = _enviar([{"tipo": "excluir", "dados": {"alvo": t["id"]}}])
    return {**r, "deleted": {"id": t["id"], "title": t.get("title")}}


def add_note(text: str) -> dict[str, Any]:
    texto = text.strip()
    if not texto:
        return {"ok": False, "error": "Texto da nota não pode ser vazio."}
    return {**_enviar([{"tipo": "nota", "dados": {"texto": texto}}]), "note": {"text": texto}}


def add_transaction(title: str, amount: float, type_str: str = "Saída", category: str = "Geral", date_str: str | None = None) -> dict[str, Any]:
    tipo = "Entrada" if "entrada" in type_str.lower() or "receita" in type_str.lower() else "Saída"
    dados = {"titulo": title.strip(), "valor": round(abs(float(amount)), 2), "tipo": tipo, "categoria": category,
             "data": date_str or datetime.now().strftime("%Y-%m-%d")}
    return {**_enviar([{"tipo": "lancamento", "dados": dados}]), "transaction": dados}


def capture(text: str) -> dict[str, Any]:
    """Texto livre (ditado, ideia, link): a IA do Planner monta abas, projetos e tarefas."""
    texto = text.strip()
    if not texto:
        return {"ok": False, "error": "Nada para capturar."}
    return _enviar([{"tipo": "captura", "dados": {"texto": texto}}])


def start_timer(target: str) -> dict[str, Any]:
    t = _achar_tarefa(target)
    if not t:
        return {"ok": False, "error": f"Tarefa '{target}' não encontrada."}
    return {**_enviar([{"tipo": "iniciar", "dados": {"alvo": t["id"]}}]), "task": {"id": t["id"], "title": t.get("title")}}


def stop_timer() -> dict[str, Any]:
    return _enviar([{"tipo": "parar", "dados": {}}])


def plan_day(fim_do_dia: str = "19:00") -> dict[str, Any]:
    """A IA do Planner monta a agenda de hoje; os horários são aplicados no Planner.
    Demora de 10 a 40 s (é a IA pensando)."""
    estado = load_planner_state()
    limite = (datetime.now() + timedelta(days=3)).strftime("%Y-%m-%d")
    abas = {t["id"]: t["name"] for area in ("pessoal", "trabalho") for t in estado.get("tabs", {}).get(area, [])}
    projetos = {p["id"]: p["name"] for p in estado.get("projects", [])}
    tarefas = [{"id": t["id"], "titulo": t.get("title"), "prazo": t.get("due"), "horaFixa": t.get("time"), "prioridade": t.get("priority"),
                "status": t.get("status"), "estimativaMin": t.get("estimate") or None, "projeto": projetos.get(t.get("projectId"), ""),
                "aba": abas.get(t.get("tabId"), ""), "aguardando": t.get("waitingFor", "")}
               for t in estado.get("tasks", []) if t.get("status") != "Concluída" and (not t.get("due") or t["due"] <= limite)][:60]
    if not tarefas:
        return {"ok": True, "agenda": [], "spoken": "Não há nada aberto para hoje nem para os próximos dias."}
    agora = datetime.now()
    # depois do fim do dia (ou faltando menos de 30 min), planeja amanhã a partir das 08:00
    amanha = agora.strftime("%H:%M") >= (datetime.strptime(fim_do_dia, "%H:%M") - timedelta(minutes=30)).strftime("%H:%M")
    dia = agora + timedelta(days=1) if amanha else agora
    contexto = {"hoje": dia.strftime("%Y-%m-%d"), "diaSemana": ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"][dia.weekday()],
                "agora": "08:00" if amanha else agora.strftime("%H:%M"), "fimDoDia": fim_do_dia}
    try:
        r = _req("POST", "/api/planejar", {"tarefas": tarefas, "contexto": contexto}, timeout=150)
    except Exception as exc:
        return {"ok": False, "erro": str(exc), "spoken": "Não consegui falar com o Planner para planejar o dia."}
    if not r.get("ok"):
        return {"ok": False, "erro": r.get("erro", ""), "spoken": "O Planner precisa de uma IA configurada para planejar o dia." if r.get("semIa") else "Não consegui planejar o dia agora."}
    ids = {t["id"]: t for t in tarefas}
    agenda = [a for a in r["plano"].get("agenda", []) if a.get("id") in ids and re.match(r"^\d{2}:\d{2}$", str(a.get("inicio", "")))]

    def minutos(a: dict[str, Any]) -> int:
        try:
            h1, m1 = map(int, a["inicio"].split(":")); h2, m2 = map(int, a.get("fim", a["inicio"]).split(":"))
            return max(0, (h2 * 60 + m2) - (h1 * 60 + m1))
        except Exception:
            return 0
    envio = _enviar([{"tipo": "agendar", "dados": {"alvo": a["id"], "prazo": contexto["hoje"], "hora": a["inicio"], "estimativaMin": minutos(a)}} for a in agenda]) if agenda else {"ok": True}
    falas = (["O dia de hoje já acabou, então planejei amanhã."] if amanha else []) + [r["plano"].get("resumo", "").strip()]
    if agenda:
        falas.append("Sua agenda: " + "; ".join(f"{a['inicio']}, {ids[a['id']]['titulo']}" for a in agenda[:5]) + ".")
    dicas = r["plano"].get("dicas") or []
    if dicas:
        falas.append("Dica: " + str(dicas[0]))
    return {"ok": True, "dia": contexto["hoje"], "agenda": [{**a, "titulo": ids[a["id"]]["titulo"]} for a in agenda], "dicas": dicas, "motor": r.get("motor", ""),
            "envio": envio, "spoken": " ".join(f for f in falas if f)}


def _min_falado(m: int) -> str:
    h, mm = divmod(int(m), 60)
    return f"{h} hora{'s' if h > 1 else ''}" + (f" e {mm} minutos" if mm else "") if h else f"{mm} minutos"


def what_i_did_today() -> dict[str, Any]:
    """O que foi concluído hoje e o tempo de cronômetro por projeto."""
    try:
        r = _req("GET", "/api/atlas/resumo")
    except Exception as exc:
        return {"ok": False, "erro": str(exc), "spoken": "Não consegui falar com o Planner."}
    feito = r.get("feitoHoje", {})
    conc, minutos, proj = feito.get("concluidas", []), feito.get("minutos", 0), feito.get("porProjeto", [])
    partes = []
    partes.append(f"Hoje você concluiu {len(conc)} tarefa{'s' if len(conc) != 1 else ''}" + (": " + ", ".join(t["titulo"] for t in conc[:4]) + "." if conc else "."))
    if minutos:
        partes.append(f"Trabalhou {_min_falado(minutos)} no cronômetro" + (", mais em " + proj[0]["nome"] + "." if proj else "."))
    else:
        partes.append("O cronômetro não foi usado hoje.")
    return {"ok": True, "concluidas": conc, "minutos": minutos, "porProjeto": proj, "spoken": " ".join(partes)}


def waiting_list() -> dict[str, Any]:
    """Tarefas paradas esperando alguém."""
    try:
        lista = _req("GET", "/api/atlas/resumo").get("aguardandoLista", [])
    except Exception as exc:
        return {"ok": False, "erro": str(exc), "spoken": "Não consegui falar com o Planner."}
    if not lista:
        return {"ok": True, "lista": [], "spoken": "Você não está esperando ninguém no Planner agora."}
    falas = [f"'{t['titulo']}'" + (f", esperando {t['aguardando']}" if t.get("aguardando") else "") for t in lista[:5]]
    return {"ok": True, "lista": lista, "spoken": f"Você está esperando em {len(lista)} tarefa{'s' if len(lista) > 1 else ''}: " + "; ".join(falas) + "."}


def request_status(pedido_id: str) -> dict[str, Any]:
    """Como ficou um pedido: pendente, aplicada ou falhou (com o motivo)."""
    try:
        return _req("GET", f"/api/atlas/acoes?id={pedido_id}")
    except Exception as exc:
        return {"ok": False, "erro": str(exc)}


# ---------- Linguagem natural (o que o Atlas ouve) ----------
_NO_PLANNER = re.compile(r"\s*\b(?:no|do|na|pro|para o)\s+(?:meu\s+)?(?:sena\s+)?planner\b\s*[:,-]?", re.IGNORECASE)


def _sem_planner(texto: str) -> str:
    """tira "no (meu) planner" de qualquer ponto da frase e a pontuação que sobra nas pontas"""
    return re.sub(r"\s{2,}", " ", re.sub(r"^[\s:,-]+|[\s:,-]+$", "", _NO_PLANNER.sub(" ", texto))).strip()


def _tarefa_falada(t: dict[str, Any]) -> str:
    return f"'{t['title']}'" + (f" às {t['time']}" if t.get("time") else "")


def parse_and_execute(spoken_text: str) -> dict[str, Any]:
    s = spoken_text.strip()
    low = s.casefold()
    entra = lambda r: "" if r.get("entra") in ("", "em segundos", None) else f" Entra {r['entra']}."

    # 0. Planejar o dia, o que foi feito, quem estou esperando
    if re.search(r"\b(planej\w*|organiz\w*|mont\w*)\b.*\b(meu dia|o dia|minha agenda|agenda de hoje)\b", low):
        r = plan_day()
        return {"ok": r.get("ok", False), "action": "planner_plan_day", "spoken": r.get("spoken", ""), "result": r}
    if re.search(r"\bo que (?:eu )?fiz\b|\bquanto (?:eu )?trabalhei\b|\bmeu dia rendeu\b", low):
        r = what_i_did_today()
        return {"ok": r.get("ok", False), "action": "planner_done_today", "spoken": r.get("spoken", ""), "result": r}
    if re.search(r"\b(esperando|aguardando)\b", low) and re.search(r"\b(quem|o que|quais|tarefas?)\b", low):
        r = waiting_list()
        return {"ok": r.get("ok", False), "action": "planner_waiting", "spoken": r.get("spoken", ""), "result": r}

    # 1. Perguntas: o que tenho hoje, o que está atrasado, por onde começo
    if any(k in low for k in ("o que eu tenho", "o que tenho", "quais tarefas", "tarefas de hoje", "minha agenda", "compromissos",
                              "por onde começo", "o que faço agora", "atrasad")):
        r = get_planner_summary()
        if not r.get("ok"):
            return {"ok": False, "action": "planner_query", "spoken": "Não consegui falar com o Planner agora."}
        partes = []
        if r["doing_now"]:
            partes.append(f"Você está fazendo {_tarefa_falada(r['doing_now'])}.")
        if r["today_tasks_count"]:
            partes.append(f"Hoje você tem {r['today_tasks_count']}: " + ", ".join(_tarefa_falada(t) for t in r["today_tasks"][:3]) + ".")
        else:
            partes.append("Nada marcado para hoje.")
        if r["overdue_count"]:
            partes.append(f"{r['overdue_count']} atrasada{'s' if r['overdue_count'] > 1 else ''}.")
        if r["next_task"] and not r["doing_now"]:
            nt = r["next_task"]
            partes.append(f"Sugiro começar por {_tarefa_falada(nt)}" + (f": {nt['proximoPasso']}." if nt.get("proximoPasso") else "."))
        return {"ok": True, "action": "planner_query", "spoken": " ".join(partes), "summary": r}

    # 2. Cronômetro: "começa a tarefa X", "para o cronômetro"
    if re.search(r"\b(para|pare|parar|desliga)\b.*\b(cron[oô]metro|timer|tarefa atual)\b", low):
        r = stop_timer()
        return {"ok": r.get("ok", False), "action": "planner_timer_stop", "spoken": "Parei o cronômetro do Planner." + entra(r), "result": r}
    m_ini = re.search(r"(?:come[cç]a|come[cç]ar|inicia|iniciar|liga o cron[oô]metro (?:da|na|de))\s+(?:a\s+)?(?:tarefa\s+)?(.+)$", s, flags=re.IGNORECASE)
    if m_ini and ("tarefa" in low or "cronômetro" in low or "cronometro" in low):
        alvo = re.sub(r"\s+(?:no|do|na)\s+(?:meu\s+)?planner$", "", m_ini.group(1), flags=re.IGNORECASE).strip()
        r = start_timer(alvo)
        if r.get("ok"):
            return {"ok": True, "action": "planner_timer_start", "spoken": f"Cronômetro ligado em '{r['task']['title']}'." + entra(r), "result": r}
        return {"ok": False, "action": "planner_timer_start", "spoken": f"Não achei a tarefa '{alvo}' no Planner."}

    # 3. Concluir
    if any(k in low for k in ("concluir", "conclui", "conclua", "finalizar", "finaliza", "marca como feita", "marcar como feita",
                              "marca como concluída", "marcar como concluída")) and ("tarefa" in low or "planner" in low):
        m = re.search(r"(?:concluir|conclui|conclua|finalizar|finaliza|marca como feita|marcar como feita|marca como concluída|marcar como concluída)\s+(?:a\s+tarefa|tarefa|no\s+planner|o\s+item)?\s*[:,-]?\s*(.+)$", s, flags=re.IGNORECASE)
        alvo = re.sub(r"\s+(?:no|do|da|na)\s+(?:meu\s+)?planner$", "", m.group(1), flags=re.IGNORECASE).strip() if m else ""
        if alvo:
            r = complete_task(alvo)
            if r.get("ok"):
                return {"ok": True, "action": "planner_complete", "spoken": f"Tarefa '{r['task']['title']}' concluída no seu Planner." + entra(r), "task": r["task"]}
            return {"ok": False, "action": "planner_complete", "spoken": f"Não encontrei a tarefa '{alvo}' no seu Planner.", "error": r.get("error")}

    # 4. Excluir
    if any(k in low for k in ("excluir", "exclui", "remover", "remove", "deletar", "deleta", "apagar", "apaga")) and ("tarefa" in low or "planner" in low):
        m = re.search(r"(?:excluir|exclui|remover|remove|deletar|deleta|apagar|apaga)\s+(?:a\s+tarefa|tarefa|no\s+planner|o\s+item)?\s*[:,-]?\s*(.+)$", s, flags=re.IGNORECASE)
        alvo = re.sub(r"\s+(?:no|do|da|na)\s+(?:meu\s+)?planner$", "", m.group(1), flags=re.IGNORECASE).strip() if m else ""
        if alvo:
            r = delete_task(alvo)
            if r.get("ok"):
                return {"ok": True, "action": "planner_delete", "spoken": f"Tarefa '{r['deleted']['title']}' excluída do seu Planner." + entra(r), "deleted": r["deleted"]}
            return {"ok": False, "action": "planner_delete", "spoken": f"Não encontrei a tarefa '{alvo}' para excluir.", "error": r.get("error")}

    # 5. Financeiro
    m_fin = re.search(r"(?:lan[çc]a|lan[çc]ar|adiciona|gastei|despesa|receita|recebi)\s+(?:no\s+financeiro\s+do\s+planner|no\s+planner)?\s*[:,-]?\s*(?:R\$\s*)?(\d+(?:[.,]\d+)?)\s*(?:reais)?\s*(?:de|em|para|com)?\s*(.+)", s, flags=re.IGNORECASE)
    if any(k in low for k in ("financeiro", "gastei", "despesa", "receita", "recebi")) and m_fin:
        valor = float(m_fin.group(1).replace(",", "."))
        desc = _sem_planner(m_fin.group(2)) or "Despesa diversa"
        tipo = "Entrada" if any(k in low for k in ("recebi", "ganhei", "entrada", "receita", "salário", "salario")) else "Saída"
        r = add_transaction(title=desc, amount=valor, type_str=tipo)
        return {"ok": r.get("ok", False), "action": "planner_transaction", "spoken": f"Lancei {tipo.lower()} de {valor:.2f} reais no seu Planner: {desc}." + entra(r), "result": r}

    # 6. Notas
    if re.search(r"\b(?:uma\s+)?(?:nota|ideia)\b", low) and re.search(r"\b(?:anota|anote|salva|salve|cria|crie|guarda|guarde)\b", low):
        nota = _sem_planner(s)
        nota = re.sub(r"^(?:anota|anote|salva|salve|cria|crie|guarda|guarde)\s+(?:uma\s+)?(?:nota|ideia)\s*[:,-]?\s*", "", nota, flags=re.IGNORECASE).strip() or s
        r = add_note(nota[:1].upper() + nota[1:])
        return {"ok": r.get("ok", False), "action": "planner_note", "spoken": f"Nota salva no seu Planner: {nota[:60]}." + entra(r), "result": r}

    # 7. Abrir o Planner
    if (any(k in low for k in ("abra", "abre", "abrir", "acessar", "acessa", "mostrar")) or low in ("planner", "meu planner", "sena planner")) \
            and not any(a in low for a in ("anota", "anote", "cria", "crie", "adiciona", "coloca", "escreva", "tarefa", "lembrete", "organiza", "projeto")):
        return {"ok": True, "action": "open_planner", "spoken": "Abrindo o Sena Planner.", "url": PUBLIC_PLANNER_URL}

    # 8. Contexto longo, projeto, aba ou link: a IA do Planner organiza tudo
    if len(s) > 90 or re.search(r"https?://", s) or any(k in low for k in ("projeto", "aba ", "organiza", "planeja", "quero montar", "quero fazer")):
        texto = re.sub(r"^(?:anota|anote|organiza|organize|manda)\s+(?:no\s+(?:meu\s+)?planner)?\s*[:,-]?\s*", "", s, flags=re.IGNORECASE).strip() or s
        r = capture(texto)
        return {"ok": r.get("ok", False), "action": "planner_capture",
                "spoken": "Mandei para o Planner organizar em abas, projetos e tarefas." + entra(r), "result": r}

    # 9. Tarefa simples com data e hora ("anota no planner: comprar passagem amanhã às 14h")
    due = None
    if "amanhã" in low or "amanha" in low:
        due = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")
    elif "hoje" in low:
        due = datetime.now().strftime("%Y-%m-%d")
    m_hora = re.search(r"(?:às|as|\bat\b)\s*(\d{1,2})(?::(\d{2}))?\s*(?:h|horas)?", s, flags=re.IGNORECASE)
    hora = f"{int(m_hora.group(1)):02d}:{int(m_hora.group(2) or 0):02d}" if m_hora and int(m_hora.group(1)) < 24 else None
    area = "pessoal" if any(k in low for k in ("pessoal", "casa", "saúde", "saude", "médico", "medico", "treino", "comprar", "compras")) else "trabalho"
    prio = "Alta" if any(k in low for k in ("urgente", "alta", "prioritário", "prioritario", "importante")) else "Média"
    titulo = re.sub(r"^(?:anota|anote|cria|crie|adiciona|adicione|coloca|coloque|escreva|escreve)\s+(?:no\s+meu\s+planner|no\s+planner|uma\s+tarefa\s+no\s+planner|tarefa\s+no\s+planner|que\s+eu\s+tenho|que\s+tenho)?\s*[:,-]?\s*", "", s, flags=re.IGNORECASE).strip()
    titulo = _sem_planner(titulo)
    titulo = re.sub(r"\s+(?:amanhã|amanha|hoje)(?:\s+(?:às|as)\s+\d{1,2}(?::\d{2})?\s*(?:h|horas)?)?", "", titulo, flags=re.IGNORECASE).strip()
    titulo = re.sub(r"\s+(?:urgente|alta prioridade)$", "", titulo, flags=re.IGNORECASE).strip() or s
    titulo = titulo[:1].upper() + titulo[1:]
    r = add_task(title=titulo, due=due, time_str=hora, area=area, priority=prio)
    quando = (" para amanhã" if due and ("amanhã" in low or "amanha" in low) else " para hoje" if due else "") + (f" às {hora}" if hora else "")
    return {"ok": r.get("ok", False), "action": "planner_task",
            "spoken": f"Adicionei no seu Planner em {'Pessoal' if area == 'pessoal' else 'Trabalho'}{quando}: {titulo}." + entra(r), "result": r}
