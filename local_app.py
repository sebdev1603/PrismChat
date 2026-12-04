"""
PrismChat Local Web App Runner.
Runs completely locally on 127.0.0.1 so each user's Google Antigravity session,
credentials, and frontier model usage (Gemini 4 Neon, Argon, Carbon) stay
100% isolated on their own machine.
"""

import asyncio
import base64
import html
import http.server
import importlib.util
import io
import ipaddress
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
import webbrowser
import xml.etree.ElementTree as ET
import zipfile
import zlib

PORT = int(os.environ.get("PORT", "8000"))
HOST = os.environ.get("HOST", "127.0.0.1")
ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
DOT_STATE_PATH = os.path.join(ROOT_DIR, "dot_state.json")
DOT_LOCK = threading.Lock()
ALLOWED_OPENAI_HOSTS = {
    "openrouter.ai",
    "api.deepseek.com",
    "api.openai.com",
    "api.groq.com",
    "generativelanguage.googleapis.com",
    "localhost",
    "127.0.0.1",
}

LOCAL_BUNDLE_FILES = [
    "local_app.py",
    "index.html",
    "styles.css",
    "pet.js",
    "pet-agent.js",
    "prismbot-memory.js",
    "prismbot-rag.js",
    "prismbot-context.js",
    "prismbot-router.js",
    "prismbot-reasoning.js",
    "prismbot-tools.js",
    "prismbot-inference.js",
    "prismbot.js",
    "app.js",
    "launch-local.bat",
    "launch-local.sh",
    "requirements-local.txt",
    "README.md",
]


def _is_safe_public_url(target_url):
    try:
        parsed = urllib.parse.urlparse(target_url)
    except Exception:
        return False
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return False
    host = parsed.hostname.lower()
    if host in ("localhost", "127.0.0.1", "::1", "0.0.0.0"):
        return False
    try:
        infos = socket.getaddrinfo(host, None)
    except Exception:
        return False
    for info in infos:
        ip_str = info[4][0].split("%")[0]
        try:
            ip_obj = ipaddress.ip_address(ip_str)
            if (
                ip_obj.is_private
                or ip_obj.is_loopback
                or ip_obj.is_link_local
                or ip_obj.is_multicast
                or ip_obj.is_reserved
                or ip_obj.is_unspecified
            ):
                return False
        except ValueError:
            return False
    return True


def _strip_html_text(raw_html):
    text = re.sub(r"<(script|style|noscript|svg)[^>]*>[\s\S]*?</\1>", " ", raw_html, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def _extract_main_html_text(raw_html):
    cleaned = re.sub(r"<!--[\s\S]*?-->", " ", raw_html)
    cleaned = re.sub(
        r"<(script|style|noscript|svg|nav|header|footer|aside|form)[^>]*>[\s\S]*?</\1>",
        " ",
        cleaned,
        flags=re.I,
    )
    for tag in ("article", "main"):
        m = re.search(rf"<{tag}[^>]*>([\s\S]*?)</{tag}>", cleaned, flags=re.I)
        if m:
            candidate = _strip_html_text(m.group(1))
            if len(candidate) >= 200:
                return candidate

    blocks = []
    seen = set()
    for block_html in re.findall(r"<(?:p|li|h[1-3])[^>]*>([\s\S]*?)</(?:p|li|h[1-3])>", cleaned, flags=re.I):
        txt = _strip_html_text(block_html)
        if len(txt) >= 25 and txt not in seen:
            seen.add(txt)
            blocks.append(txt)
        if sum(len(b) for b in blocks) >= 7000:
            break
    joined = "\n".join(blocks).strip()
    if len(joined) >= 200:
        return joined
    return _strip_html_text(cleaned)


def _decode_pdf_literal(raw_lit):
    out = []
    i = 0
    n = len(raw_lit)
    while i < n:
        ch = raw_lit[i]
        if ch == "\\" and i + 1 < n:
            nxt = raw_lit[i + 1]
            if nxt == "n":
                out.append("\n")
            elif nxt == "r":
                out.append("\r")
            elif nxt == "t":
                out.append("\t")
            elif nxt in ("\\", "(", ")"):
                out.append(nxt)
            elif "0" <= nxt <= "7":
                oct_digits = nxt
                j = i + 2
                while j < n and len(oct_digits) < 3 and "0" <= raw_lit[j] <= "7":
                    oct_digits += raw_lit[j]
                    j += 1
                try:
                    out.append(chr(int(oct_digits, 8)))
                except Exception:
                    pass
                i = j
                continue
            else:
                out.append(nxt)
            i += 2
        else:
            out.append(ch)
            i += 1
    return "".join(out)


def _parse_prismbot_file(name, mime_type, data_b64):
    lower_name = (name or "").lower()
    lower_mime = (mime_type or "").lower()
    if not data_b64:
        return {"ok": False, "text": "", "meta": {"name": name, "chars": 0, "pages": 0}}
    try:
        raw = base64.b64decode(data_b64, validate=False)
    except Exception:
        return {"ok": False, "text": "", "meta": {"name": name, "chars": 0, "pages": 0}}

    if len(raw) > 8 * 1024 * 1024:
        return {"ok": False, "text": "", "meta": {"name": name, "chars": 0, "pages": 0}}

    extracted = ""
    pages = 0

    if lower_name.endswith(".docx") or "wordprocessingml" in lower_mime:
        try:
            with zipfile.ZipFile(io.BytesIO(raw)) as zf:
                if "word/document.xml" in zf.namelist():
                    root = ET.fromstring(zf.read("word/document.xml"))
                    paras = []
                    for p in root.iter():
                        if p.tag.endswith("}p") or p.tag == "p":
                            runs = [t.text for t in p.iter() if (t.tag.endswith("}t") or t.tag == "t") and t.text]
                            line = "".join(runs).strip()
                            if line:
                                paras.append(line)
                    extracted = "\n".join(paras)[:40000]
        except Exception:
            extracted = ""

    elif lower_name.endswith(".xlsx") or "spreadsheetml" in lower_mime:
        try:
            with zipfile.ZipFile(io.BytesIO(raw)) as zf:
                shared = []
                if "xl/sharedStrings.xml" in zf.namelist():
                    sroot = ET.fromstring(zf.read("xl/sharedStrings.xml"))
                    for si in sroot.iter():
                        if si.tag.endswith("}si") or si.tag == "si":
                            parts = [t.text for t in si.iter() if (t.tag.endswith("}t") or t.tag == "t") and t.text]
                            shared.append("".join(parts))
                sheet_name = next((n for n in sorted(zf.namelist()) if n.startswith("xl/worksheets/sheet") and n.endswith(".xml")), "")
                if sheet_name:
                    wroot = ET.fromstring(zf.read(sheet_name))
                    rows_out = []
                    for row in wroot.iter():
                        if row.tag.endswith("}row") or row.tag == "row":
                            cells = []
                            for c in row:
                                if not (c.tag.endswith("}c") or c.tag == "c"):
                                    continue
                                ctype = c.attrib.get("t", "")
                                val = ""
                                for child in c:
                                    if (child.tag.endswith("}v") or child.tag == "v") and child.text is not None:
                                        val = child.text
                                        break
                                    if child.tag.endswith("}is") or child.tag == "is":
                                        val = "".join(t.text for t in child.iter() if (t.tag.endswith("}t") or t.tag == "t") and t.text)
                                        break
                                if ctype == "s" and val.isdigit() and int(val) < len(shared):
                                    val = shared[int(val)]
                                cells.append(val)
                            if any(cells):
                                rows_out.append("\t".join(cells))
                            if len(rows_out) >= 200:
                                break
                    extracted = "\n".join(rows_out)[:40000]
        except Exception:
            extracted = ""

    elif lower_name.endswith(".pdf") or lower_mime == "application/pdf":
        try:
            raw_latin = raw.decode("latin1", errors="ignore")
            pages = len(re.findall(r"/Type\s*/Page\b", raw_latin))
            chunks = []
            for sm in re.finditer(rb"stream\r?\n([\s\S]*?)\r?\nendstream", raw):
                stream_bytes = sm.group(1)
                candidate = None
                try:
                    candidate = zlib.decompress(stream_bytes).decode("latin1", errors="ignore")
                except Exception:
                    if b"Tj" in stream_bytes or b"TJ" in stream_bytes:
                        candidate = stream_bytes.decode("latin1", errors="ignore")
                if not candidate:
                    continue
                for tm in re.finditer(r"\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj", candidate):
                    txt = _decode_pdf_literal(tm.group(1)).strip()
                    if txt:
                        chunks.append(txt)
                for am in re.finditer(r"\[([\s\S]{1,1500}?)\]\s*TJ", candidate):
                    parts = [_decode_pdf_literal(m.group(1)) for m in re.finditer(r"\(([^()\\]*(?:\\.[^()\\]*)*)\)", am.group(1))]
                    joined_tj = "".join(parts).strip()
                    if joined_tj:
                        chunks.append(joined_tj)
                if sum(len(c) for c in chunks) >= 42000:
                    break
            if not chunks:
                for tm in re.finditer(r"\(([^()\\]{3,160})\)\s*Tj", raw_latin):
                    txt = _decode_pdf_literal(tm.group(1)).strip()
                    if re.search(r"[a-zA-Z]{2,}", txt):
                        chunks.append(txt)
            extracted = re.sub(r"[ \t]+", " ", "\n".join(chunks)).strip()[:40000]
        except Exception:
            extracted = ""

    return {
        "ok": bool(extracted),
        "text": extracted,
        "meta": {"name": name, "chars": len(extracted), "pages": pages},
    }


def _fetch_page_details(target_url):
    details = {
        "visitedUrl": "",
        "pageTitle": "",
        "metaDescription": "",
        "pageHeadings": [],
        "pageExcerpt": "",
        "pageLinks": [],
    }
    if not target_url or not _is_safe_public_url(target_url):
        return details
    try:
        req = urllib.request.Request(
            target_url,
            headers={"User-Agent": "Mozilla/5.0 (compatible; PrismBot/1.0)"},
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            ctype = (resp.headers.get("Content-Type") or "").lower()
            final_url = resp.geturl() or target_url
            if not _is_safe_public_url(final_url):
                return details
            details["visitedUrl"] = final_url
            if "text/" in ctype or "json" in ctype or "xml" in ctype or not ctype:
                raw_bytes = resp.read(160000)
                raw_str = raw_bytes.decode("utf-8", errors="ignore")
                title_m = re.search(r"<title[^>]*>([\s\S]*?)</title>", raw_str, flags=re.I)
                if title_m:
                    details["pageTitle"] = _strip_html_text(title_m.group(1))[:160]
                meta_m = re.search(
                    r'<meta[^>]+name=["\']description["\'][^>]+content=["\']([^"\']+)["\']',
                    raw_str,
                    flags=re.I,
                )
                if meta_m:
                    details["metaDescription"] = html.unescape(meta_m.group(1)).strip()[:300]
                headings = []
                for hm in re.findall(r"<h[1-3][^>]*>([\s\S]*?)</h[1-3]>", raw_str, flags=re.I):
                    ht = _strip_html_text(hm)[:120]
                    if ht and ht not in headings:
                        headings.append(ht)
                    if len(headings) >= 10:
                        break
                details["pageHeadings"] = headings
                details["pageExcerpt"] = _extract_main_html_text(raw_str)[:6000]

                links = []
                seen_links = {final_url}
                for href, ltxt in re.findall(r'<a[^>]+href=["\']([^"\'#]+)["\'][^>]*>([\s\S]*?)</a>', raw_str, flags=re.I):
                    abs_url = urllib.parse.urljoin(final_url, html.unescape(href).strip())
                    if not abs_url.startswith(("http://", "https://")) or abs_url in seen_links:
                        continue
                    label = _strip_html_text(ltxt)[:90]
                    if not label or len(label) < 2:
                        continue
                    seen_links.add(abs_url)
                    links.append({"text": label, "url": abs_url})
                    if len(links) >= 12:
                        break
                details["pageLinks"] = links
    except Exception:
        pass
    return details


def run_prismbot_search(query="", target_url="", max_results=5, follow_top=False):
    results = []
    seen_urls = set()
    wiki_summary = ""
    page_info = _fetch_page_details(target_url) if target_url else _fetch_page_details("")

    clean_q = (query or "").strip()
    if clean_q:
        try:
            ddg_url = "https://html.duckduckgo.com/html/?q=" + urllib.parse.quote_plus(clean_q)
            req = urllib.request.Request(
                ddg_url,
                headers={
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
                    "Accept-Language": "en-US,en;q=0.9",
                },
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                ddg_html = resp.read(250000).decode("utf-8", errors="ignore")
            links = re.findall(
                r'<a[^>]+class="[^"]*result__a[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)</a>',
                ddg_html,
                flags=re.I,
            )
            snippets = re.findall(
                r'class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)</(?:a|div|span)>',
                ddg_html,
                flags=re.I,
            )
            for idx, (href, raw_title) in enumerate(links):
                actual_url = html.unescape(href)
                if "uddg=" in actual_url:
                    qs = urllib.parse.parse_qs(urllib.parse.urlparse(actual_url).query)
                    if qs.get("uddg"):
                        actual_url = qs["uddg"][0]
                if not actual_url.startswith(("http://", "https://")) or actual_url in seen_urls:
                    continue
                seen_urls.add(actual_url)
                title = _strip_html_text(raw_title)[:180] or actual_url
                snip = _strip_html_text(snippets[idx])[:320] if idx < len(snippets) else ""
                results.append({"title": title, "url": actual_url, "snippet": snip, "source": "web"})
                if len(results) >= max_results:
                    break
        except Exception:
            pass

        if len(results) < max_results:
            try:
                wiki_url = (
                    "https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch="
                    + urllib.parse.quote_plus(clean_q)
                    + "&utf8=&format=json&srlimit=3"
                )
                req = urllib.request.Request(wiki_url, headers={"User-Agent": "PrismBot/1.0"})
                with urllib.request.urlopen(req, timeout=8) as resp:
                    wdata = json.loads(resp.read().decode("utf-8", errors="ignore"))
                for item in wdata.get("query", {}).get("search", []):
                    title = item.get("title") or ""
                    w_link = "https://en.wikipedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_"))
                    if w_link in seen_urls or not title:
                        continue
                    seen_urls.add(w_link)
                    snip = _strip_html_text(item.get("snippet") or "")[:300]
                    results.append({"title": f"{title} — Wikipedia", "url": w_link, "snippet": snip, "source": "wikipedia"})
                    if len(results) >= max_results:
                        break
                first_title = (wdata.get("query", {}).get("search", [{}])[0].get("title") or "").strip()
                if first_title:
                    try:
                        sum_url = "https://en.wikipedia.org/api/rest_v1/page/summary/" + urllib.parse.quote(first_title.replace(" ", "_"))
                        s_req = urllib.request.Request(sum_url, headers={"User-Agent": "PrismBot/1.0"})
                        with urllib.request.urlopen(s_req, timeout=6) as s_resp:
                            s_data = json.loads(s_resp.read().decode("utf-8", errors="ignore"))
                        wiki_summary = str(s_data.get("extract") or "").strip()[:1500]
                    except Exception:
                        pass
            except Exception:
                pass

    if follow_top and not page_info["pageExcerpt"] and results:
        page_info = _fetch_page_details(results[0]["url"])

    return {
        "ok": True,
        "query": clean_q,
        "visitedUrl": page_info["visitedUrl"],
        "results": results[:max_results],
        "pageTitle": page_info["pageTitle"],
        "metaDescription": page_info["metaDescription"],
        "pageHeadings": page_info["pageHeadings"],
        "pageExcerpt": page_info["pageExcerpt"],
        "pageLinks": page_info["pageLinks"],
        "wikiSummary": wiki_summary,
    }


def get_antigravity_status():
    """Inspect local machine for Antigravity SDK, agy CLI, and cached credentials."""
    try:
        sdk_installed = importlib.util.find_spec("google.antigravity") is not None
    except ModuleNotFoundError:
        sdk_installed = False
    cli_path = shutil.which("agy")
    cli_installed = cli_path is not None
    gemini_dir = os.path.expanduser("~/.gemini")
    antigravity_dir = os.path.expanduser("~/.antigravity")
    has_credentials = os.path.exists(gemini_dir) or os.path.exists(antigravity_dir)
    return {
        "sdkInstalled": sdk_installed,
        "cliInstalled": cli_installed,
        "cliPath": cli_path or "",
        "hasCredentials": has_credentials,
    }


def build_local_app_zip(root_dir=ROOT_DIR):
    """Build the local app zip bundle if requested."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for rel_name in LOCAL_BUNDLE_FILES:
            full_path = os.path.join(root_dir, rel_name)
            if os.path.isfile(full_path):
                zf.write(full_path, arcname=f"PrismChat-Local/{rel_name}")
    return buf.getvalue()


def _default_dot_state():
    return {"tasks": [], "approvals": [], "memory": [], "activity": []}


def load_dot_state():
    """Load persisted Prism Dot state (caller should hold DOT_LOCK)."""
    if not os.path.exists(DOT_STATE_PATH):
        return _default_dot_state()
    try:
        with open(DOT_STATE_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        if not isinstance(data, dict):
            return _default_dot_state()
        return {
            "tasks": data.get("tasks") if isinstance(data.get("tasks"), list) else [],
            "approvals": data.get("approvals") if isinstance(data.get("approvals"), list) else [],
            "memory": data.get("memory") if isinstance(data.get("memory"), list) else [],
            "activity": data.get("activity") if isinstance(data.get("activity"), list) else [],
        }
    except Exception:
        return _default_dot_state()


def save_dot_state(state):
    """Persist Prism Dot state atomically (caller should hold DOT_LOCK)."""
    tmp_path = f"{DOT_STATE_PATH}.tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(state, f, indent=2)
    os.replace(tmp_path, DOT_STATE_PATH)


def append_activity(state, kind, title, detail=""):
    """Prepend a timestamped activity entry and keep the newest 100 items."""
    entry = {
        "id": f"act_{uuid.uuid4().hex[:10]}",
        "kind": kind,
        "title": title,
        "detail": detail,
        "createdAt": int(time.time() * 1000),
    }
    state["activity"].insert(0, entry)
    state["activity"] = state["activity"][:100]


def _build_memory_system_prompt(memory_items, base_prompt=""):
    parts = []
    if base_prompt.strip():
        parts.append(base_prompt.strip())
    if memory_items:
        bullets = "\n".join(f"- {m.get('text', '')}" for m in memory_items if m.get("text"))
        if bullets:
            parts.append(f"Persistent Memory:\n{bullets}")
    return "\n\n".join(parts)


async def _run_sdk_oneshot(prompt, system_prompt, model):
    from google.antigravity import Agent, LocalAgentConfig

    kwargs = {}
    if system_prompt:
        kwargs["system_instructions"] = system_prompt
    try:
        config = LocalAgentConfig(model=model, **kwargs)
    except TypeError:
        config = LocalAgentConfig(**kwargs)

    chunks = []
    async with Agent(config) as agent:
        response = await agent.chat(prompt)
        async for token in response:
            if token:
                chunks.append(str(token))
    return "".join(chunks)


def run_dot_prompt(prompt, system_prompt, model):
    """Execute a background Dot prompt via local Antigravity SDK or CLI."""
    status = get_antigravity_status()
    if status["sdkInstalled"]:
        return asyncio.run(_run_sdk_oneshot(prompt, system_prompt, model))

    if status["cliInstalled"]:
        full_prompt = f"{system_prompt}\n\n{prompt}".strip() if system_prompt else prompt
        cmd = [status["cliPath"], "-p", full_prompt]
        if model:
            cmd.extend(["--model", model])
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
        if proc.returncode == 0 and proc.stdout.strip():
            return proc.stdout.strip()
        err = proc.stderr.strip() or f"agy exited with code {proc.returncode}"
        return f"⚠️ Antigravity CLI note: {err}"

    return (
        f"Background task prepared for `{model}`, but neither `google-antigravity` SDK nor `agy` CLI "
        f"is installed locally yet. Install `pip install -r requirements-local.txt` or `agy` to run live agent execution."
    )


def execute_dot_task_async(task_id):
    """Run a Dot background task on a daemon thread, honoring approval checkpoints."""
    def _worker():
        with DOT_LOCK:
            state = load_dot_state()
            task = next((t for t in state["tasks"] if t["id"] == task_id), None)
            if not task:
                return
            if task.get("status") == "running":
                return

            if task.get("requireApproval") and not task.get("approved"):
                task["status"] = "waiting_approval"
                has_pending = any(
                    a.get("taskId") == task_id and a.get("status") == "pending"
                    for a in state["approvals"]
                )
                if not has_pending:
                    state["approvals"].insert(
                        0,
                        {
                            "id": f"apr_{uuid.uuid4().hex[:10]}",
                            "taskId": task_id,
                            "title": task.get("title") or "Background Task",
                            "summary": task.get("prompt") or "",
                            "status": "pending",
                            "createdAt": int(time.time() * 1000),
                        },
                    )
                append_activity(
                    state,
                    "approval",
                    f"Approval requested: {task.get('title', 'Task')}",
                    "Waiting for human sign-off before execution.",
                )
                save_dot_state(state)
                return

            task["status"] = "running"
            prompt = task.get("prompt") or ""
            model = task.get("model") or "gemini-4-neon"
            system_prompt = _build_memory_system_prompt(state["memory"])
            append_activity(
                state,
                "task",
                f"Task started: {task.get('title', 'Task')}",
                f"Running on {model}",
            )
            save_dot_state(state)

        # Execute outside DOT_LOCK so reads/writes don't block
        try:
            output = run_dot_prompt(prompt, system_prompt, model)
        except Exception as exc:
            output = f"⚠️ Task execution error: {exc}"

        now_ms = int(time.time() * 1000)
        with DOT_LOCK:
            state = load_dot_state()
            task = next((t for t in state["tasks"] if t["id"] == task_id), None)
            if not task:
                return
            task["lastOutput"] = output
            task["lastRunAt"] = now_ms
            task["approved"] = False
            schedule_mins = int(task.get("scheduleMinutes") or 0)
            if schedule_mins > 0 and task.get("status") != "paused":
                task["status"] = "scheduled"
                task["nextRunAt"] = now_ms + schedule_mins * 60 * 1000
            else:
                task["status"] = "completed"
                task["nextRunAt"] = None
            append_activity(
                state,
                "task",
                f"Task completed: {task.get('title', 'Task')}",
                (output or "")[:140],
            )
            save_dot_state(state)

    threading.Thread(target=_worker, daemon=True).start()


def start_dot_scheduler():
    """Background daemon loop checking scheduled Dot tasks every 10 seconds."""
    def _loop():
        while True:
            time.sleep(10)
            due_ids = []
            now_ms = int(time.time() * 1000)
            with DOT_LOCK:
                state = load_dot_state()
                for task in state["tasks"]:
                    if (
                        task.get("status") == "scheduled"
                        and task.get("nextRunAt")
                        and task["nextRunAt"] <= now_ms
                    ):
                        due_ids.append(task["id"])
            for tid in due_ids:
                execute_dot_task_async(tid)

    threading.Thread(target=_loop, daemon=True).start()


def format_conversation_prompt(messages):
    """Convert PrismChat message history into a clean prompt for Antigravity."""
    if not messages:
        return ""
    recent = messages[-16:]
    if len(recent) == 1:
        return recent[0].get("text", "")

    lines = ["Conversation context:"]
    for msg in recent[:-1]:
        role = "User" if msg.get("role") == "user" else "Assistant"
        text = (msg.get("text") or "").strip()
        if text:
            lines.append(f"{role}: {text}")
    latest = (recent[-1].get("text") or "").strip()
    lines.append(f"\nCurrent user message:\n{latest}")
    return "\n\n".join(lines)


def _validate_prismbot_candidate(base_url, api_key, model="", strong_model=""):
    base_url = str(base_url or "").strip().rstrip("/")
    api_key = str(api_key or "").strip()
    model = str(model or "").strip()
    strong_model = str(strong_model or "").strip()

    if not base_url and api_key:
        base_url = "https://openrouter.ai/api/v1"

    parsed = urllib.parse.urlparse(base_url) if base_url else None
    scheme = (parsed.scheme or "").lower() if parsed else ""
    host = (parsed.hostname or "").lower() if parsed else ""
    is_local = host in ("localhost", "127.0.0.1")

    valid_host = (
        bool(base_url)
        and host != "generativelanguage.googleapis.com"
        and host in ALLOWED_OPENAI_HOSTS
        and (scheme == "https" or (scheme == "http" and is_local))
    )
    if not (valid_host and (bool(api_key) or is_local)):
        return None
    if not model:
        model = "qwen2.5:7b-instruct" if is_local else "openrouter/free"
    return {
        "configured": True,
        "baseUrl": base_url,
        "apiKey": api_key,
        "model": model,
        "strongModel": strong_model,
        "host": host,
    }


def get_prismbot_backend_candidates():
    """Return ordered list of server-side open-weights backends for PrismBot (never Gemini)."""
    file_cfg = {}
    config_path = os.path.join(ROOT_DIR, "config.json")
    if os.path.exists(config_path):
        try:
            with open(config_path, "r", encoding="utf-8") as f:
                loaded = json.load(f)
                if isinstance(loaded, dict):
                    file_cfg = loaded
        except Exception:
            pass

    candidates = []
    raw_list = file_cfg.get("prismbotBackends")
    if isinstance(raw_list, list):
        for item in raw_list:
            if not isinstance(item, dict):
                continue
            cand = _validate_prismbot_candidate(
                item.get("baseUrl"),
                item.get("apiKey"),
                item.get("model"),
                item.get("strongModel"),
            )
            if cand:
                candidates.append(cand)

    single = _validate_prismbot_candidate(
        os.environ.get("PRISMBOT_BASE_URL") or file_cfg.get("prismbotBaseUrl", ""),
        os.environ.get("PRISMBOT_API_KEY") or file_cfg.get("prismbotApiKey", ""),
        os.environ.get("PRISMBOT_MODEL") or file_cfg.get("prismbotModel", ""),
        os.environ.get("PRISMBOT_STRONG_MODEL") or file_cfg.get("prismbotStrongModel", ""),
    )
    if single:
        candidates.insert(0, single)
    return candidates


def get_prismbot_backend_config():
    """Return primary server-side open-weights configuration for PrismBot (never Gemini)."""
    candidates = get_prismbot_backend_candidates()
    if candidates:
        return candidates[0]
    return {"configured": False, "baseUrl": "", "apiKey": "", "model": "", "strongModel": "", "host": ""}


class LocalPrismChatHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT_DIR, **kwargs)

    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin-allow-popups")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send_json(self, status_code, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self):
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def _write_sse(self, data_obj):
        line = f"data: {json.dumps(data_obj)}\n\n".encode("utf-8")
        self.wfile.write(line)
        self.wfile.flush()

    def _write_sse_done(self):
        self.wfile.write(b"data: [DONE]\n\n")
        self.wfile.flush()

    def do_GET(self):
        path = self.path.split("?", 1)[0]

        if path == "/api/config":
            config = {
                "localApp": True,
                "prismbotLive": bool(get_prismbot_backend_config()["configured"]),
                "googleClientId": os.environ.get("GOOGLE_CLIENT_ID", ""),
                "gcpProjectId": os.environ.get("GCP_PROJECT_ID", ""),
                "antigravity": get_antigravity_status(),
            }
            config_path = os.path.join(ROOT_DIR, "config.json")
            if os.path.exists(config_path):
                try:
                    with open(config_path, "r", encoding="utf-8") as f:
                        file_cfg = json.load(f)
                        if isinstance(file_cfg, dict):
                            config["googleClientId"] = file_cfg.get(
                                "googleClientId", config["googleClientId"]
                            )
                            config["gcpProjectId"] = file_cfg.get(
                                "gcpProjectId", config["gcpProjectId"]
                            )
                except Exception:
                    pass
            self._send_json(200, config)
            return

        if path == "/api/antigravity/status":
            self._send_json(200, get_antigravity_status())
            return

        if path == "/api/dot/state":
            with DOT_LOCK:
                state = load_dot_state()
            self._send_json(200, state)
            return

        if path == "/api/download-local-app":
            zip_bytes = build_local_app_zip(ROOT_DIR)
            self.send_response(200)
            self.send_header("Content-Type", "application/zip")
            self.send_header(
                "Content-Disposition", 'attachment; filename="PrismChat-Local.zip"'
            )
            self.send_header("Content-Length", str(len(zip_bytes)))
            self.end_headers()
            self.wfile.write(zip_bytes)
            return

        super().do_GET()

    def do_POST(self):
        path = self.path.split("?", 1)[0]

        if path == "/api/antigravity/login":
            self._handle_antigravity_login()
            return

        if path == "/api/antigravity/chat":
            self._handle_antigravity_chat()
            return

        if path == "/api/openai/chat":
            self._handle_openai_chat()
            return

        if path == "/api/prismbot/search":
            self._handle_prismbot_search()
            return

        if path == "/api/prismbot/parse-file":
            self._handle_prismbot_parse_file()
            return

        if path == "/api/prismbot/chat":
            self._handle_prismbot_chat()
            return

        if path == "/api/dot/tasks":
            self._handle_dot_create_task()
            return

        if path == "/api/dot/tasks/action":
            self._handle_dot_task_action()
            return

        if path == "/api/dot/approvals/resolve":
            self._handle_dot_resolve_approval()
            return

        if path == "/api/dot/memory":
            self._handle_dot_memory()
            return

        self._send_json(404, {"error": "Not found"})

    def _handle_prismbot_search(self):
        try:
            body = self._read_json_body()
        except Exception:
            body = {}
        query = str(body.get("query") or "")
        target_url = str(body.get("url") or "").strip()
        max_results = max(1, min(8, int(body.get("maxResults") or 5)))
        follow_top = bool(body.get("followTop", False))
        self._send_json(200, run_prismbot_search(query=query, target_url=target_url, max_results=max_results, follow_top=follow_top))

    def _handle_prismbot_parse_file(self):
        try:
            body = self._read_json_body()
        except Exception:
            body = {}
        result = _parse_prismbot_file(
            str(body.get("name") or ""),
            str(body.get("mimeType") or ""),
            str(body.get("dataBase64") or ""),
        )
        self._send_json(200, result)

    def _handle_prismbot_chat(self):
        try:
            body = self._read_json_body()
        except Exception:
            body = {}

        candidates = get_prismbot_backend_candidates()
        if not candidates:
            self._send_json(200, {"fallback": True, "reason": "no_prismbot_backend"})
            return

        system_prompt = (body.get("systemPrompt") or "").strip()
        temperature = body.get("temperature", 0.6)
        show_thinking = bool(body.get("showThinking", True))
        task_tier = str(body.get("taskTier") or "fast").lower()
        raw_messages = body.get("messages") or []

        oai_messages = []
        if system_prompt:
            oai_messages.append({"role": "system", "content": system_prompt})

        for m in raw_messages[-16:]:
            role = "assistant" if m.get("role") == "assistant" else "user"
            msg_text = m.get("text") or ""
            attachments = m.get("attachments") or []
            if role == "user" and attachments:
                content_parts = []
                for att in attachments:
                    if not isinstance(att, dict):
                        continue
                    b64 = att.get("dataBase64")
                    mime = att.get("mimeType") or ""
                    if b64 and mime.startswith("image/"):
                        content_parts.append({
                            "type": "image_url",
                            "image_url": {"url": f"data:{mime};base64,{b64}"},
                        })
                    elif att.get("textExcerpt"):
                        content_parts.append({
                            "type": "text",
                            "text": f"[Attachment {att.get('name', 'file')}]:\n{att['textExcerpt']}",
                        })
                if msg_text:
                    content_parts.append({"type": "text", "text": msg_text})
                if content_parts:
                    oai_messages.append({"role": "user", "content": content_parts})
            elif msg_text.strip():
                oai_messages.append({"role": role, "content": msg_text})

        if not any(m.get("role") == "user" for m in oai_messages):
            oai_messages.append({"role": "user", "content": "Hello"})

        opened_resp = None
        chosen_model = ""
        last_error = "upstream_unavailable"
        for cfg in candidates:
            chosen_model = cfg["strongModel"] if (task_tier == "strong" and cfg.get("strongModel")) else cfg["model"]
            headers = {
                "Content-Type": "application/json",
                "User-Agent": "PrismChat/1.0",
            }
            if cfg["apiKey"]:
                headers["Authorization"] = f"Bearer {cfg['apiKey']}"
            if cfg["host"] == "openrouter.ai":
                headers["HTTP-Referer"] = "http://localhost"
                headers["X-Title"] = "PrismChat"

            req_payload = json.dumps({
                "model": chosen_model,
                "messages": oai_messages,
                "temperature": temperature,
                "max_tokens": 4096,
                "stream": True,
            }).encode("utf-8")

            endpoint = f"{cfg['baseUrl']}/chat/completions"
            req = urllib.request.Request(endpoint, data=req_payload, headers=headers, method="POST")
            try:
                opened_resp = urllib.request.urlopen(req, timeout=60)
                break
            except urllib.error.HTTPError as exc:
                last_error = f"{exc.code} {exc.reason}"
                try:
                    err_body = exc.read().decode("utf-8", errors="ignore")
                    err_json = json.loads(err_body)
                    if isinstance(err_json, dict) and err_json.get("error"):
                        err_obj = err_json["error"]
                        last_error = err_obj.get("message") if isinstance(err_obj, dict) else str(err_obj)
                except Exception:
                    pass
            except Exception as exc:
                last_error = str(exc)

        if opened_resp is None:
            self._send_json(200, {"fallback": True, "reason": last_error})
            return

        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True

        self._write_sse({"meta": {"brain": "server", "model": chosen_model}})

        in_think = False
        pending_tag = ""

        def emit_content_chunk(chunk_text):
            nonlocal in_think, pending_tag
            buf = pending_tag + chunk_text
            pending_tag = ""
            while buf:
                if in_think:
                    close_idx = buf.find("</think>")
                    if close_idx != -1:
                        thought_part = buf[:close_idx]
                        if thought_part and show_thinking:
                            self._write_sse({"thought": thought_part})
                        in_think = False
                        buf = buf[close_idx + 8 :]
                    else:
                        lt = buf.rfind("<")
                        if lt != -1 and "</think>".startswith(buf[lt:]):
                            if lt > 0 and show_thinking:
                                self._write_sse({"thought": buf[:lt]})
                            pending_tag = buf[lt:]
                        elif show_thinking:
                            self._write_sse({"thought": buf})
                        buf = ""
                else:
                    open_idx = buf.find("<think>")
                    if open_idx != -1:
                        text_part = buf[:open_idx]
                        if text_part:
                            self._write_sse({"text": text_part})
                        in_think = True
                        buf = buf[open_idx + 7 :]
                    else:
                        lt = buf.rfind("<")
                        if lt != -1 and "<think>".startswith(buf[lt:]):
                            if lt > 0:
                                self._write_sse({"text": buf[:lt]})
                            pending_tag = buf[lt:]
                        else:
                            self._write_sse({"text": buf})
                        buf = ""

        try:
            with opened_resp as resp:
                for raw_line in resp:
                    line = raw_line.decode("utf-8", errors="ignore").strip()
                    if not line or line.startswith(":") or not line.startswith("data:"):
                        continue
                    data_str = line[5:].strip()
                    if not data_str or data_str == "[DONE]":
                        continue
                    try:
                        chunk = json.loads(data_str)
                    except Exception:
                        continue
                    choice = (chunk.get("choices") or [{}])[0]
                    delta = choice.get("delta") or {}
                    reasoning = delta.get("reasoning_content") or delta.get("reasoning")
                    if reasoning and show_thinking:
                        self._write_sse({"thought": reasoning})
                    content = delta.get("content")
                    if content:
                        emit_content_chunk(content)

            if pending_tag:
                if in_think and show_thinking:
                    self._write_sse({"thought": pending_tag})
                elif not in_think:
                    self._write_sse({"text": pending_tag})
        except Exception as exc:
            self._write_sse({"error": str(exc)})
        finally:
            try:
                self._write_sse_done()
            except Exception:
                pass

    def _handle_antigravity_login(self):
        status = get_antigravity_status()

        if status["cliInstalled"]:
            try:
                proc = subprocess.Popen(
                    [status["cliPath"], "login"],
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    text=True,
                )
                # Peek briefly for an auth URL or quick completion without blocking indefinitely
                try:
                    out, _ = proc.communicate(timeout=4)
                except subprocess.TimeoutExpired:
                    out = ""
                match = re.search(r"https://[^\s]+", out or "")
                auth_url = match.group(0) if match else ""
                updated_status = get_antigravity_status()
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "authUrl": auth_url,
                        "message": (
                            "Opened Antigravity sign-in. Complete login in your browser, then click Continue to Chat."
                            if not auth_url
                            else "Open the Google Antigravity sign-in link below to authenticate."
                        ),
                        "status": updated_status,
                    },
                )
                return
            except Exception as exc:
                self._send_json(
                    200,
                    {
                        "ok": False,
                        "message": f"Could not launch agy login: {exc}",
                        "status": status,
                    },
                )
                return

        if status["sdkInstalled"]:
            self._send_json(
                200,
                {
                    "ok": True,
                    "authUrl": "",
                    "message": "Antigravity Python SDK detected. Click Continue to Chat to start an isolated session.",
                    "status": status,
                },
            )
            return

        self._send_json(
            200,
            {
                "ok": False,
                "authUrl": "",
                "message": (
                    "Install the Antigravity CLI (`agy`) or run "
                    "`pip install google-antigravity` in your local environment first."
                ),
                "status": status,
            },
        )

    def _handle_antigravity_chat(self):
        try:
            body = self._read_json_body()
        except Exception as exc:
            self._send_json(400, {"error": f"Invalid JSON: {exc}"})
            return

        model = body.get("model") or "gemini-4-neon"
        messages = body.get("messages") or []
        system_prompt = (body.get("systemPrompt") or "").strip()
        prompt = format_conversation_prompt(messages)

        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True

        status = get_antigravity_status()

        if status["sdkInstalled"]:
            try:
                asyncio.run(self._stream_via_sdk(prompt, system_prompt, model))
            except Exception as exc:
                self._write_sse(
                    {"text": f"\n\n⚠️ **Antigravity SDK Error:** {exc}"}
                )
            self._write_sse_done()
            return

        if status["cliInstalled"]:
            try:
                self._stream_via_cli(status["cliPath"], prompt, system_prompt, model)
            except Exception as exc:
                self._write_sse(
                    {"text": f"\n\n⚠️ **Antigravity CLI Error:** {exc}"}
                )
            self._write_sse_done()
            return

        setup_md = (
            f"### Antigravity Runtime Not Installed Locally\n\n"
            f"You selected **`{model}`** in **PrismChat Local App**, which runs on your own machine "
            f"through your **Google Antigravity** login.\n\n"
            f"To enable live responses here, install one of the following in this folder's environment:\n\n"
            f"1. **Antigravity Python SDK** (recommended):\n"
            f"   ```bash\n"
            f"   pip install -r requirements-local.txt\n"
            f"   ```\n"
            f"2. **Or Antigravity CLI (`agy`)**: Install `agy` and run `agy` once in your terminal to sign into your Google account.\n\n"
            f"Then restart `local_app.py` and try your message again!"
        )
        self._write_sse({"text": setup_md})
        self._write_sse_done()

    async def _stream_via_sdk(self, prompt, system_prompt, model):
        from google.antigravity import Agent, LocalAgentConfig

        kwargs = {}
        if system_prompt:
            kwargs["system_instructions"] = system_prompt

        # Pass model if the installed SDK version supports it on LocalAgentConfig
        try:
            config = LocalAgentConfig(model=model, **kwargs)
        except TypeError:
            config = LocalAgentConfig(**kwargs)

        async with Agent(config) as agent:
            response = await agent.chat(prompt)

            async def _pump_thoughts():
                if not hasattr(response, "thoughts"):
                    return
                try:
                    async for thought in response.thoughts:
                        if thought:
                            self._write_sse({"thought": str(thought)})
                except Exception:
                    pass

            async def _pump_tokens():
                async for token in response:
                    if token:
                        self._write_sse({"text": str(token)})

            await asyncio.gather(_pump_thoughts(), _pump_tokens())

    def _stream_via_cli(self, cli_path, prompt, system_prompt, model):
        full_prompt = f"{system_prompt}\n\n{prompt}".strip() if system_prompt else prompt
        cmd = [cli_path, "-p", full_prompt]
        if model:
            cmd.extend(["--model", model])

        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            bufsize=1,
        )
        assert proc.stdout is not None
        for line in proc.stdout:
            self._write_sse({"text": line})
        rc = proc.wait()
        if rc != 0:
            err_text = proc.stderr.read() if proc.stderr else ""
            if err_text.strip():
                self._write_sse({"text": f"\n\n⚠️ **agy exited ({rc}):** {err_text.strip()}"})

    def _handle_openai_chat(self):
        try:
            body = self._read_json_body()
        except Exception:
            body = {}

        base_url = (body.get("baseUrl") or "https://openrouter.ai/api/v1").strip().rstrip("/")
        parsed = urllib.parse.urlparse(base_url)
        scheme = (parsed.scheme or "").lower()
        host = (parsed.hostname or "").lower()
        is_local_host = host in ("localhost", "127.0.0.1")

        if host not in ALLOWED_OPENAI_HOSTS or not (scheme == "https" or (scheme == "http" and is_local_host)):
            self._send_json(400, {"error": "Unsupported provider baseUrl"})
            return

        api_key = (body.get("apiKey") or "").strip()
        if not api_key and not is_local_host:
            self._send_json(400, {"error": "Missing API key"})
            return

        model = (body.get("model") or "openrouter/free").strip()
        system_prompt = (body.get("systemPrompt") or "").strip()
        temperature = body.get("temperature", 0.7)
        show_thinking = bool(body.get("showThinking", True))
        raw_messages = body.get("messages") or []

        oai_messages = []
        if system_prompt:
            oai_messages.append({"role": "system", "content": system_prompt})

        for m in raw_messages[-16:]:
            role = "assistant" if m.get("role") == "assistant" else "user"
            msg_text = m.get("text") or ""
            attachments = m.get("attachments") or []
            if role == "user" and attachments:
                content_parts = []
                for att in attachments:
                    if not isinstance(att, dict):
                        continue
                    b64 = att.get("dataBase64")
                    mime = att.get("mimeType") or ""
                    if b64 and mime.startswith("image/"):
                        content_parts.append({"type": "image_url", "image_url": {"url": f"data:{mime};base64,{b64}"}})
                    elif att.get("textExcerpt"):
                        content_parts.append({"type": "text", "text": f"[Attachment {att.get('name', 'file')}]:\n{att['textExcerpt']}"})
                if msg_text:
                    content_parts.append({"type": "text", "text": msg_text})
                if content_parts:
                    oai_messages.append({"role": "user", "content": content_parts})
            elif msg_text.strip():
                oai_messages.append({"role": role, "content": msg_text})

        if not any(m.get("role") == "user" for m in oai_messages):
            oai_messages.append({"role": "user", "content": "Hello"})

        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True

        headers = {"Content-Type": "application/json", "User-Agent": "PrismChat/1.0"}
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"
        if host == "openrouter.ai":
            headers["HTTP-Referer"] = "http://localhost"
            headers["X-Title"] = "PrismChat"

        req_payload = json.dumps({
            "model": model,
            "messages": oai_messages,
            "temperature": temperature,
            "max_tokens": 4096,
            "stream": True,
        }).encode("utf-8")

        req = urllib.request.Request(f"{base_url}/chat/completions", data=req_payload, headers=headers, method="POST")
        in_think = False
        pending_tag = ""

        def emit_content_chunk(chunk_text):
            nonlocal in_think, pending_tag
            buf = pending_tag + chunk_text
            pending_tag = ""
            while buf:
                if in_think:
                    close_idx = buf.find("</think>")
                    if close_idx != -1:
                        thought_part = buf[:close_idx]
                        if thought_part and show_thinking:
                            self._write_sse({"thought": thought_part})
                        in_think = False
                        buf = buf[close_idx + 8 :]
                    else:
                        lt = buf.rfind("<")
                        if lt != -1 and "</think>".startswith(buf[lt:]):
                            if lt > 0 and show_thinking:
                                self._write_sse({"thought": buf[:lt]})
                            pending_tag = buf[lt:]
                        elif show_thinking:
                            self._write_sse({"thought": buf})
                        buf = ""
                else:
                    open_idx = buf.find("<think>")
                    if open_idx != -1:
                        text_part = buf[:open_idx]
                        if text_part:
                            self._write_sse({"text": text_part})
                        in_think = True
                        buf = buf[open_idx + 7 :]
                    else:
                        lt = buf.rfind("<")
                        if lt != -1 and "<think>".startswith(buf[lt:]):
                            if lt > 0:
                                self._write_sse({"text": buf[:lt]})
                            pending_tag = buf[lt:]
                        else:
                            self._write_sse({"text": buf})
                        buf = ""

        try:
            with urllib.request.urlopen(req, timeout=90) as resp:
                for raw_line in resp:
                    line = raw_line.decode("utf-8", errors="ignore").strip()
                    if not line or line.startswith(":") or not line.startswith("data:"):
                        continue
                    data_str = line[5:].strip()
                    if not data_str or data_str == "[DONE]":
                        continue
                    try:
                        chunk = json.loads(data_str)
                    except Exception:
                        continue
                    choice = (chunk.get("choices") or [{}])[0]
                    delta = choice.get("delta") or {}
                    reasoning = delta.get("reasoning_content") or delta.get("reasoning")
                    if reasoning and show_thinking:
                        self._write_sse({"thought": reasoning})
                    content = delta.get("content")
                    if content:
                        emit_content_chunk(content)
            if pending_tag:
                if in_think and show_thinking:
                    self._write_sse({"thought": pending_tag})
                elif not in_think:
                    self._write_sse({"text": pending_tag})
        except urllib.error.HTTPError as exc:
            err_detail = f"{exc.code} {exc.reason}"
            try:
                err_body = exc.read().decode("utf-8", errors="ignore")
                err_json = json.loads(err_body)
                if isinstance(err_json, dict) and err_json.get("error"):
                    err_obj = err_json["error"]
                    err_detail = err_obj.get("message") if isinstance(err_obj, dict) else str(err_obj)
            except Exception:
                pass
            self._write_sse({"text": f"⚠️ **Provider Error ({exc.code}):** {err_detail}"})
        except Exception as exc:
            self._write_sse({"text": f"⚠️ **Provider Connection Error:** {exc}"})

        self._write_sse_done()

    def _handle_dot_create_task(self):
        try:
            body = self._read_json_body()
        except Exception as exc:
            self._send_json(400, {"error": f"Invalid JSON: {exc}"})
            return

        title = (body.get("title") or "").strip() or "Background Task"
        prompt = (body.get("prompt") or "").strip()
        if not prompt:
            self._send_json(400, {"error": "Task prompt is required"})
            return

        schedule_mins = int(body.get("scheduleMinutes") or 0)
        require_approval = bool(body.get("requireApproval"))
        run_now = body.get("runNow", True)
        now_ms = int(time.time() * 1000)

        task = {
            "id": f"task_{uuid.uuid4().hex[:10]}",
            "title": title,
            "prompt": prompt,
            "model": (body.get("model") or "gemini-4-neon").strip(),
            "scheduleMinutes": schedule_mins,
            "requireApproval": require_approval,
            "approved": False,
            "status": "scheduled" if (schedule_mins > 0 and not run_now) else "queued",
            "lastOutput": "",
            "lastRunAt": None,
            "nextRunAt": (now_ms + schedule_mins * 60 * 1000) if schedule_mins > 0 else None,
            "createdAt": now_ms,
        }

        with DOT_LOCK:
            state = load_dot_state()
            state["tasks"].insert(0, task)
            append_activity(state, "task", f"Created task: {title}", f"Schedule: {schedule_mins}m" if schedule_mins else "One-time background task")
            save_dot_state(state)

        if run_now:
            execute_dot_task_async(task["id"])
            time.sleep(0.05)

        with DOT_LOCK:
            state = load_dot_state()
        self._send_json(200, {"ok": True, "task": task, "state": state})

    def _handle_dot_task_action(self):
        try:
            body = self._read_json_body()
        except Exception as exc:
            self._send_json(400, {"error": f"Invalid JSON: {exc}"})
            return

        task_id = body.get("id")
        action = body.get("action")
        should_run = False

        with DOT_LOCK:
            state = load_dot_state()
            task = next((t for t in state["tasks"] if t["id"] == task_id), None)
            if not task and action != "delete":
                self._send_json(404, {"error": "Task not found"})
                return

            if action == "delete":
                state["tasks"] = [t for t in state["tasks"] if t["id"] != task_id]
                state["approvals"] = [a for a in state["approvals"] if a.get("taskId") != task_id]
                append_activity(state, "task", "Task deleted", task.get("title", task_id) if task else str(task_id))
            elif action == "pause":
                task["status"] = "paused"
                append_activity(state, "task", f"Paused: {task.get('title')}", "")
            elif action == "resume":
                schedule_mins = int(task.get("scheduleMinutes") or 0)
                task["status"] = "scheduled" if schedule_mins > 0 else "completed"
                if schedule_mins > 0:
                    task["nextRunAt"] = int(time.time() * 1000) + schedule_mins * 60 * 1000
                append_activity(state, "task", f"Resumed: {task.get('title')}", "")
            elif action == "run":
                should_run = True
            else:
                self._send_json(400, {"error": f"Unknown action: {action}"})
                return

            save_dot_state(state)

        if should_run:
            execute_dot_task_async(task_id)
            time.sleep(0.05)

        with DOT_LOCK:
            state = load_dot_state()
        self._send_json(200, {"ok": True, "state": state})

    def _handle_dot_resolve_approval(self):
        try:
            body = self._read_json_body()
        except Exception as exc:
            self._send_json(400, {"error": f"Invalid JSON: {exc}"})
            return

        approval_id = body.get("id")
        decision = body.get("decision")
        if decision not in ("approve", "reject"):
            self._send_json(400, {"error": "decision must be 'approve' or 'reject'"})
            return

        linked_task_id = None
        with DOT_LOCK:
            state = load_dot_state()
            approval = next((a for a in state["approvals"] if a["id"] == approval_id), None)
            if not approval:
                self._send_json(404, {"error": "Approval not found"})
                return

            approval["status"] = "approved" if decision == "approve" else "rejected"
            approval["resolvedAt"] = int(time.time() * 1000)
            linked_task_id = approval.get("taskId")
            task = next((t for t in state["tasks"] if t["id"] == linked_task_id), None)

            if decision == "approve":
                if task:
                    task["approved"] = True
                append_activity(state, "approval", f"Approved: {approval.get('title')}", "Executing task now.")
            else:
                if task:
                    task["status"] = "paused"
                    task["approved"] = False
                append_activity(state, "approval", f"Rejected: {approval.get('title')}", "Task paused.")

            save_dot_state(state)

        if decision == "approve" and linked_task_id:
            execute_dot_task_async(linked_task_id)
            time.sleep(0.05)

        with DOT_LOCK:
            state = load_dot_state()
        self._send_json(200, {"ok": True, "state": state})

    def _handle_dot_memory(self):
        try:
            body = self._read_json_body()
        except Exception as exc:
            self._send_json(400, {"error": f"Invalid JSON: {exc}"})
            return

        action = body.get("action")
        with DOT_LOCK:
            state = load_dot_state()
            if action == "add":
                text = (body.get("text") or "").strip()
                if not text:
                    self._send_json(400, {"error": "Memory text is required"})
                    return
                item = {
                    "id": f"mem_{uuid.uuid4().hex[:10]}",
                    "text": text,
                    "createdAt": int(time.time() * 1000),
                }
                state["memory"].insert(0, item)
                append_activity(state, "memory", "Memory saved", text[:120])
            elif action == "delete":
                mem_id = body.get("id")
                state["memory"] = [m for m in state["memory"] if m["id"] != mem_id]
                append_activity(state, "memory", "Memory removed", "")
            else:
                self._send_json(400, {"error": "action must be 'add' or 'delete'"})
                return

            save_dot_state(state)
            result_state = load_dot_state()
        self._send_json(200, {"ok": True, "state": result_state})

    def log_message(self, format, *args):
        sys.stdout.write(f"[PrismChat-Local] {self.address_string()} - {format % args}\n")
        sys.stdout.flush()


class ReusableThreadingServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True


if __name__ == "__main__":
    url = f"http://localhost:{PORT}"
    no_browser = "--no-browser" in sys.argv
    start_dot_scheduler()
    with ReusableThreadingServer((HOST, PORT), LocalPrismChatHandler) as httpd:
        print(f"PrismChat Local App running at {url}")
        print("Isolated mode: Google Antigravity credentials stay on your machine.")
        print("Press Ctrl+C to stop.")
        if not no_browser:
            threading.Timer(0.6, lambda: webbrowser.open(url)).start()
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nShutting down PrismChat Local App...")
