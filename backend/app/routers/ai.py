import asyncio
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from typing import Any, Literal, Optional

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .. import auth, db as database, models

router = APIRouter(prefix="/api/ai", tags=["AI Assistant"])

MAX_STORED_AI_MESSAGES = 100

ProviderName = Literal["groq", "openai", "claude"]

GIL_SYSTEM_PROMPT = (
    "You are Gil, MiniChat's helpful, concise AI assistant. "
    "Answer clearly and directly."
)

_LIVE_QUERY_RE = re.compile(
    r"\b(news|headline|headlines|latest|today|tonight|yesterday|recent|currently|right now|"
    r"weather|forecast|price|stock|crypto|bitcoin|score|match|game|won|winner|election|"
    r"breaking|update|updates|2025|2026|this week|this month)\b",
    re.IGNORECASE,
)


class AiChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=16000)


class AiChatRequest(BaseModel):
    messages: list[AiChatMessage] = Field(..., min_length=1, max_length=50)
    provider: Optional[ProviderName] = None
    model: Optional[str] = None


class AiChatResponse(BaseModel):
    reply: str
    provider: ProviderName
    model: str


def _provider_config(provider: ProviderName) -> tuple[str, str]:
    if provider == "groq":
        return (
            os.getenv("GROQ_API_KEY", "").strip(),
            os.getenv("GROQ_MODEL", "openai/gpt-oss-120b").strip() or "openai/gpt-oss-120b",
        )
    if provider == "openai":
        return (
            os.getenv("OPENAI_API_KEY", "").strip(),
            os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip() or "gpt-4o-mini",
        )
    return (
        os.getenv("ANTHROPIC_API_KEY", "").strip(),
        os.getenv("ANTHROPIC_MODEL", "claude-3-5-sonnet-latest").strip() or "claude-3-5-sonnet-latest",
    )


def _post_json(url: str, headers: dict[str, str], payload: dict[str, Any], timeout: float = 45.0) -> dict[str, Any]:
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "User-Agent": "MiniChat-AI/1.0",
            **headers,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {exc.code}: {body[:300]}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Network error: {exc.reason}") from exc


def _fetch_google_news_rss(query: str, limit: int = 6) -> list[str]:
    is_general = bool(re.fullmatch(r"\s*(what'?s|what is|give me|tell me|show me)?\s*(the\s+)?(latest|today'?s|breaking|current)?\s*news(\s+for\s+today|\s+today)?\s*[?!.]*\s*", query, re.IGNORECASE))
    if is_general or not query.strip():
        url = "https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en"
    else:
        url = f"https://news.google.com/rss/search?q={urllib.parse.quote_plus(query)}&hl=en-US&gl=US&ceid=US:en"
    req = urllib.request.Request(url, headers={"User-Agent": "MiniChat-AI/1.0"})
    with urllib.request.urlopen(req, timeout=8.0) as resp:
        xml_bytes = resp.read()
    root = ET.fromstring(xml_bytes)
    items: list[str] = []
    for item in root.findall("./channel/item")[:limit]:
        title = (item.findtext("title") or "").strip()
        pub_date = (item.findtext("pubDate") or "").strip()
        if title:
            items.append(f"- {title}" + (f" ({pub_date})" if pub_date else ""))
    return items


def _fetch_duckduckgo_instant(query: str) -> list[str]:
    url = f"https://api.duckduckgo.com/?q={urllib.parse.quote_plus(query)}&format=json&no_html=1&skip_disambig=1"
    req = urllib.request.Request(url, headers={"User-Agent": "MiniChat-AI/1.0"})
    with urllib.request.urlopen(req, timeout=6.0) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    results: list[str] = []
    abstract = (data.get("AbstractText") or "").strip()
    if abstract:
        results.append(f"- {abstract}")
    for topic in (data.get("RelatedTopics") or [])[:4]:
        if isinstance(topic, dict) and topic.get("Text"):
            results.append(f"- {str(topic['Text']).strip()}")
    return results


def _fetch_live_context_sync(query: str) -> str:
    if not _LIVE_QUERY_RE.search(query):
        return ""

    snippets: list[str] = []
    tavily_key = os.getenv("TAVILY_API_KEY", "").strip()
    serper_key = os.getenv("SERPER_API_KEY", "").strip()

    try:
        if tavily_key:
            data = _post_json(
                "https://api.tavily.com/search",
                {},
                {"api_key": tavily_key, "query": query, "search_depth": "basic", "max_results": 5},
                timeout=10.0,
            )
            for item in (data.get("results") or [])[:5]:
                title = str(item.get("title") or "").strip()
                content = str(item.get("content") or "").strip()
                if title or content:
                    snippets.append(f"- {title}: {content[:260]}")
        elif serper_key:
            data = _post_json(
                "https://google.serper.dev/search",
                {"X-API-KEY": serper_key},
                {"q": query, "num": 5},
                timeout=10.0,
            )
            for item in (data.get("organic") or [])[:5]:
                title = str(item.get("title") or "").strip()
                snippet = str(item.get("snippet") or "").strip()
                if title or snippet:
                    snippets.append(f"- {title}: {snippet[:260]}")
    except Exception:
        snippets = []

    if not snippets:
        try:
            snippets.extend(_fetch_google_news_rss(query))
        except Exception:
            pass
        if "news" not in query.lower():
            try:
                snippets.extend(_fetch_duckduckgo_instant(query))
            except Exception:
                pass

    if not snippets:
        return ""
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    return (
        f"\n\nCurrent UTC time: {now_str}\n"
        f"Live web/news results for the user's question (use these to answer accurately and concisely):\n"
        + "\n".join(snippets[:8])
    )


def _call_openai_compatible(
    url: str,
    api_key: str,
    model: str,
    messages: list[AiChatMessage],
    system_prompt: str,
) -> str:
    data = _post_json(
        url,
        {"Authorization": f"Bearer {api_key}"},
        {
            "model": model,
            "messages": [
                {"role": "system", "content": system_prompt},
                *[{"role": m.role, "content": m.content} for m in messages],
            ],
            "temperature": 0.7,
        },
    )
    choices = data.get("choices") or []
    content = ((choices[0] or {}).get("message") or {}).get("content", "") if choices else ""
    reply = str(content).strip()
    if not reply:
        raise RuntimeError("Empty reply from model")
    return reply


def _call_claude(api_key: str, model: str, messages: list[AiChatMessage], system_prompt: str) -> str:
    data = _post_json(
        "https://api.anthropic.com/v1/messages",
        {
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
        },
        {
            "model": model,
            "max_tokens": 1024,
            "system": system_prompt,
            "messages": [{"role": m.role, "content": m.content} for m in messages],
        },
    )
    blocks = data.get("content") or []
    text_parts = [b.get("text", "") for b in blocks if isinstance(b, dict) and b.get("type") == "text"]
    reply = "\n".join(part for part in text_parts if part).strip()
    if not reply:
        raise RuntimeError("Empty reply from Claude")
    return reply


def _call_provider_sync(
    provider: ProviderName,
    api_key: str,
    model: str,
    messages: list[AiChatMessage],
    system_prompt: str,
) -> str:
    if provider == "groq":
        return _call_openai_compatible("https://api.groq.com/openai/v1/chat/completions", api_key, model, messages, system_prompt)
    if provider == "openai":
        return _call_openai_compatible("https://api.openai.com/v1/chat/completions", api_key, model, messages, system_prompt)
    return _call_claude(api_key, model, messages, system_prompt)


@router.get("/providers")
def get_ai_providers(
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> dict[str, Any]:
    default_provider = os.getenv("AI_DEFAULT_PROVIDER", "groq").strip().lower()
    providers = []
    for name in ("groq", "openai", "claude"):
        api_key, model = _provider_config(name)  # type: ignore[arg-type]
        providers.append({
            "provider": name,
            "configured": bool(api_key),
            "model": model,
        })
    return {
        "default_provider": default_provider if default_provider in ("groq", "openai", "claude") else "groq",
        "providers": providers,
    }


def _load_stored_messages(db: Session, user_id: Any) -> list[dict[str, str]]:
    row = db.query(models.AiConversation).filter_by(user_id=user_id).first()
    if not row or not row.messages_json:
        return []
    try:
        raw = json.loads(row.messages_json)
    except Exception:
        return []
    if not isinstance(raw, list):
        return []
    out: list[dict[str, str]] = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        r = item.get("r")
        c = item.get("c")
        if r in ("u", "a") and isinstance(c, str) and c:
            out.append({"role": "user" if r == "u" else "assistant", "content": c})
    return out


def _save_turn(db: Session, user_id: Any, user_text: str, assistant_text: str) -> None:
    row = db.query(models.AiConversation).filter_by(user_id=user_id).first()
    existing: list[dict[str, str]] = []
    if row and row.messages_json:
        try:
            parsed = json.loads(row.messages_json)
            if isinstance(parsed, list):
                existing = [x for x in parsed if isinstance(x, dict)]
        except Exception:
            existing = []
    existing.append({"r": "u", "c": user_text})
    existing.append({"r": "a", "c": assistant_text})
    trimmed = existing[-MAX_STORED_AI_MESSAGES:]
    compact_json = json.dumps(trimmed, separators=(",", ":"), ensure_ascii=False)
    if row:
        row.messages_json = compact_json
        row.updated_at = datetime.now(timezone.utc)
    else:
        db.add(models.AiConversation(user_id=user_id, messages_json=compact_json))
    db.commit()


@router.get("/messages")
def get_ai_messages(
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> dict[str, Any]:
    return {"messages": _load_stored_messages(db, current_user.id)}


@router.delete("/messages")
def clear_ai_messages(
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> dict[str, str]:
    row = db.query(models.AiConversation).filter_by(user_id=current_user.id).first()
    if row:
        row.messages_json = "[]"
        row.updated_at = datetime.now(timezone.utc)
        db.commit()
    return {"status": "cleared"}


@router.post("/chat", response_model=AiChatResponse)
async def chat_with_ai(
    payload: AiChatRequest,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> AiChatResponse:
    default_provider = os.getenv("AI_DEFAULT_PROVIDER", "groq").strip().lower()
    ordered: list[ProviderName] = []
    for candidate in (payload.provider, default_provider, "groq", "claude", "openai"):
        if candidate in ("groq", "openai", "claude") and candidate not in ordered:
            ordered.append(candidate)  # type: ignore[arg-type]

    live_context = await asyncio.to_thread(_fetch_live_context_sync, payload.messages[-1].content)
    system_prompt = f"{GIL_SYSTEM_PROMPT}{live_context}"

    errors: list[str] = []
    for provider in ordered:
        api_key, default_model = _provider_config(provider)
        if not api_key:
            continue
        model = payload.model.strip() if (payload.model and payload.provider == provider) else default_model
        try:
            reply = await asyncio.to_thread(_call_provider_sync, provider, api_key, model, payload.messages, system_prompt)
            _save_turn(db, current_user.id, payload.messages[-1].content, reply)
            return AiChatResponse(reply=reply, provider=provider, model=model)
        except Exception as exc:
            errors.append(f"{provider}: {exc}")

    if not errors:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No AI provider API key is configured on the server.",
        )
    raise HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail=f"AI request failed ({'; '.join(errors)})",
    )
