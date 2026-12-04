"""
PrismChat Website Server.
Zero external dependencies — runs with standard Python 3.
Serves the static web app, exposes /api/config (localApp=False),
provides /api/guest/chat for logged-out lightweight Gemini access,
and builds /api/download-local-app on the fly so users can download
the isolated PrismChat Local App bundle.
"""

import base64
import html
import http.server
import io
import ipaddress
import json
import os
import re
import socket
import socketserver
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
import zlib

PORT = int(os.environ.get("PORT", "8000"))
HOST = os.environ.get("HOST", "127.0.0.1")
ROOT_DIR = os.path.dirname(os.path.abspath(__file__))

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"
GUEST_MODELS = ["gemini-3.5-flash-lite", "gemini-4-hydrogen"]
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
                q_tokens = {
                    t for t in re.findall(r"[a-z0-9]{3,}", clean_q.lower())
                    if t not in {"the", "and", "for", "what", "who", "how", "why", "when", "where", "with", "about", "from", "this", "that"}
                }
                first_item = (wdata.get("query", {}).get("search", []) or [{}])[0]
                first_title = (first_item.get("title") or "").strip()
                first_snip = _strip_html_text(first_item.get("snippet") or "").lower()
                wiki_relevant = (
                    bool(first_title)
                    and (not q_tokens or any(t in first_title.lower() or t in first_snip for t in q_tokens))
                )
                if wiki_relevant:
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
        q_tokens_all = {
            t for t in re.findall(r"[a-z0-9]{3,}", clean_q.lower())
            if t not in {"the", "and", "for", "what", "who", "how", "why", "when", "where", "with", "about", "from", "this", "that"}
        }
        best_result = results[0]
        if q_tokens_all:
            best_result = max(
                results,
                key=lambda r: sum(1 for t in q_tokens_all if t in (r.get("title", "") + " " + r.get("snippet", "")).lower()),
            )
        page_info = _fetch_page_details(best_result["url"])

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


def load_file_config():
    config_path = os.path.join(ROOT_DIR, "config.json")
    if os.path.exists(config_path):
        try:
            with open(config_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data, dict):
                    return data
        except Exception:
            pass
    return {}


def get_guest_api_key():
    key = os.environ.get("GUEST_GEMINI_API_KEY", "").strip()
    if key:
        return key
    file_cfg = load_file_config()
    return str(file_cfg.get("guestApiKey", "") or "").strip()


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
    file_cfg = load_file_config()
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


def build_local_app_zip(root_dir=ROOT_DIR):
    """Package the isolated local web app into an in-memory ZIP archive."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for rel_name in LOCAL_BUNDLE_FILES:
            full_path = os.path.join(root_dir, rel_name)
            if os.path.isfile(full_path):
                zf.write(full_path, arcname=f"PrismChat-Local/{rel_name}")
    return buf.getvalue()


class PrismChatHandler(http.server.SimpleHTTPRequestHandler):
    def send_head(self):
        if urllib.parse.urlsplit(self.path).path not in {
            "/", "/index.html", "/app.js", "/styles.css", "/pet.js", "/pet-agent.js", "/prismbot-memory.js", "/prismbot-rag.js", "/prismbot-context.js", "/prismbot-router.js", "/prismbot-reasoning.js", "/prismbot-tools.js", "/prismbot-inference.js", "/prismbot.js", "/prismbot-dataset-pack.json"
        }:
            self.send_error(404)
            return None
        return super().send_head()

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT_DIR, **kwargs)

    def end_headers(self):
        # Allow Google Identity Services popups to communicate cleanly
        self.send_header("Cross-Origin-Opener-Policy", "same-origin-allow-popups")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _write_sse(self, obj):
        self.wfile.write(f"data: {json.dumps(obj)}\n\n".encode("utf-8"))
        self.wfile.flush()

    def _write_sse_done(self):
        self.wfile.write(b"data: [DONE]\n\n")
        self.wfile.flush()

    def do_GET(self):
        path = self.path.split("?", 1)[0]

        if path == "/api/config":
            file_cfg = load_file_config()
            config = {
                "localApp": False,
                "guestLive": bool(get_guest_api_key()),
                "prismbotLive": bool(get_prismbot_backend_config()["configured"]),
                "googleClientId": file_cfg.get(
                    "googleClientId", os.environ.get("GOOGLE_CLIENT_ID", "")
                ),
                "gcpProjectId": file_cfg.get(
                    "gcpProjectId", os.environ.get("GCP_PROJECT_ID", "")
                ),
            }

            body = json.dumps(config).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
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
        if path == "/api/guest/chat":
            self._handle_guest_chat()
            return
        if path == "/api/guest/pet-image":
            self._handle_guest_pet_image()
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

        body = json.dumps({"error": "Not found"}).encode("utf-8")
        self.send_response(404)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_json(self, status_code, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _handle_prismbot_search(self):
        length = int(self.headers.get("Content-Length", "0") or "0")
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            body = json.loads(raw.decode("utf-8"))
        except Exception:
            body = {}
        query = str(body.get("query") or "")
        target_url = str(body.get("url") or "").strip()
        max_results = max(1, min(8, int(body.get("maxResults") or 5)))
        follow_top = bool(body.get("followTop", False))
        result = run_prismbot_search(query=query, target_url=target_url, max_results=max_results, follow_top=follow_top)
        self._send_json(200, result)

    def _handle_prismbot_parse_file(self):
        length = int(self.headers.get("Content-Length", "0") or "0")
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            body = json.loads(raw.decode("utf-8"))
        except Exception:
            body = {}
        result = _parse_prismbot_file(
            str(body.get("name") or ""),
            str(body.get("mimeType") or ""),
            str(body.get("dataBase64") or ""),
        )
        self._send_json(200, result)

    def _handle_prismbot_chat(self):
        length = int(self.headers.get("Content-Length", "0") or "0")
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            body = json.loads(raw.decode("utf-8"))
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

    def _handle_guest_pet_image(self):
        length = int(self.headers.get("Content-Length", "0") or "0")
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            body = json.loads(raw.decode("utf-8"))
        except Exception:
            body = {}

        guest_key = get_guest_api_key()
        if not guest_key:
            self._send_json(200, {"fallback": True, "reason": "no_guest_key"})
            return

        prompt = (body.get("prompt") or "").strip() or "Create a centered standalone character on pure white #FFFFFF background."
        att = body.get("attachment") or {}
        parts = []
        if isinstance(att, dict) and att.get("dataBase64") and att.get("mimeType"):
            parts.append({"inlineData": {"mimeType": att["mimeType"], "data": att["dataBase64"]}})
        parts.append({"text": prompt})

        payload = json.dumps({
            "contents": [{"role": "user", "parts": parts}],
            "generationConfig": {"responseModalities": ["IMAGE", "TEXT"]},
        }).encode("utf-8")

        for img_model in ("gemini-2.5-flash-image", "gemini-3.5-flash-image", "gemini-2.0-flash-exp-image-generation"):
            url = (
                f"{GEMINI_API_BASE}/models/{urllib.parse.quote(img_model)}"
                f":generateContent?key={urllib.parse.quote(guest_key)}"
            )
            req = urllib.request.Request(
                url,
                data=payload,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=45) as resp:
                    res_data = json.loads(resp.read().decode("utf-8"))
                res_parts = res_data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
                for part in res_parts:
                    blob = part.get("inlineData") or part.get("inline_data")
                    if blob and blob.get("data"):
                        mime = blob.get("mimeType") or blob.get("mime_type") or "image/png"
                        self._send_json(
                            200,
                            {
                                "imageDataUrl": f"data:{mime};base64,{blob['data']}",
                                "model": img_model,
                            },
                        )
                        return
            except Exception:
                continue

        self._send_json(200, {"fallback": True, "reason": "upstream_unavailable"})

    def _handle_openai_chat(self):
        length = int(self.headers.get("Content-Length", "0") or "0")
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            body = json.loads(raw.decode("utf-8"))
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

        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True

        headers = {
            "Content-Type": "application/json",
            "User-Agent": "PrismChat/1.0",
        }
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

        endpoint = f"{base_url}/chat/completions"
        req = urllib.request.Request(endpoint, data=req_payload, headers=headers, method="POST")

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
                        # Hold back partial closing tag if at buffer end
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
                    if not line or line.startswith(":"):
                        continue
                    if not line.startswith("data:"):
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

    def _handle_guest_chat(self):
        length = int(self.headers.get("Content-Length", "0") or "0")
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            body = json.loads(raw.decode("utf-8"))
        except Exception:
            body = {}

        messages = body.get("messages") or []
        system_prompt = (body.get("systemPrompt") or "").strip()
        show_thinking = bool(body.get("showThinking", True))

        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True

        guest_key = get_guest_api_key()
        if guest_key:
            contents = []
            for m in messages[-12:]:
                parts = []
                for att in m.get("attachments") or []:
                    if not isinstance(att, dict):
                        continue
                    b64 = att.get("dataBase64")
                    mime = att.get("mimeType")
                    if b64 and mime:
                        parts.append({"inlineData": {"mimeType": mime, "data": b64}})
                    elif att.get("textExcerpt"):
                        parts.append({"text": f"[Attachment {att.get('name', 'file')}]:\n{att['textExcerpt']}"})
                msg_text = (m.get("text") or "").strip()
                if msg_text:
                    parts.append({"text": msg_text})
                if parts:
                    contents.append(
                        {
                            "role": "model" if m.get("role") == "assistant" else "user",
                            "parts": parts,
                        }
                    )
            if not contents:
                contents = [{"role": "user", "parts": [{"text": "Hello"}]}]

            gen_cfg = {"temperature": 0.7, "maxOutputTokens": 4096}
            if show_thinking:
                gen_cfg["thinkingConfig"] = {"includeThoughts": True}

            payload = {
                "contents": contents,
                "generationConfig": gen_cfg,
            }
            if system_prompt:
                payload["systemInstruction"] = {"parts": [{"text": system_prompt}]}

            encoded_payload = json.dumps(payload).encode("utf-8")
            last_err = ""
            for idx, model_id in enumerate(GUEST_MODELS):
                url = (
                    f"{GEMINI_API_BASE}/models/{urllib.parse.quote(model_id)}"
                    f":streamGenerateContent?alt=sse&key={urllib.parse.quote(guest_key)}"
                )
                req = urllib.request.Request(
                    url,
                    data=encoded_payload,
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                try:
                    with urllib.request.urlopen(req, timeout=60) as resp:
                        for raw_line in resp:
                            line = raw_line.decode("utf-8", errors="ignore").strip()
                            if not line.startswith("data:"):
                                continue
                            chunk_str = line[5:].strip()
                            if not chunk_str or chunk_str == "[DONE]":
                                continue
                            try:
                                chunk = json.loads(chunk_str)
                                parts = (
                                    chunk.get("candidates", [{}])[0]
                                    .get("content", {})
                                    .get("parts", [])
                                )
                                for part in parts:
                                    if part.get("thought") and part.get("text"):
                                        self._write_sse({"thought": part["text"]})
                                    elif part.get("text"):
                                        self._write_sse({"text": part["text"]})
                            except Exception:
                                continue
                    self._write_sse_done()
                    return
                except urllib.error.HTTPError as exc:
                    last_err = f"{exc.code} {exc.reason}"
                    if exc.code == 400 and "thinkingConfig" in gen_cfg:
                        # Retry without thinkingConfig if model doesn't support thought summaries
                        gen_cfg.pop("thinkingConfig", None)
                        encoded_payload = json.dumps(payload).encode("utf-8")
                        try:
                            retry_req = urllib.request.Request(
                                url,
                                data=encoded_payload,
                                headers={"Content-Type": "application/json"},
                                method="POST",
                            )
                            with urllib.request.urlopen(retry_req, timeout=60) as resp:
                                for raw_line in resp:
                                    line = raw_line.decode("utf-8", errors="ignore").strip()
                                    if not line.startswith("data:"):
                                        continue
                                    chunk_str = line[5:].strip()
                                    if not chunk_str or chunk_str == "[DONE]":
                                        continue
                                    try:
                                        chunk = json.loads(chunk_str)
                                        parts = (
                                            chunk.get("candidates", [{}])[0]
                                            .get("content", {})
                                            .get("parts", [])
                                        )
                                        for part in parts:
                                            if part.get("text"):
                                                self._write_sse({"text": part["text"]})
                                    except Exception:
                                        continue
                            self._write_sse_done()
                            return
                        except Exception:
                            pass
                    if exc.code in (429, 503) and idx < len(GUEST_MODELS) - 1:
                        continue
                    break
                except Exception as exc:
                    last_err = str(exc)
                    break

            self._write_sse(
                {
                    "text": (
                        f"⚠️ **Guest model temporarily busy ({last_err}).** "
                        f"Click **Sign in** in the top-right to use your own free Google AI Studio key for **Gemini 4 Hydrogen**."
                    )
                }
            )
            self._write_sse_done()
            return

        # Built-in lightweight Guest preview when no host guestApiKey is configured
        last_user = ""
        last_attachments = []
        for m in reversed(messages):
            if m.get("role") == "user" and (m.get("text") or m.get("attachments")):
                last_user = (m.get("text") or "").strip()
                last_attachments = m.get("attachments") or []
                break

        if show_thinking:
            thought_steps = [
                f"1. Reading user request: \"{(last_user or 'Hello')[:80]}\"\n",
                "2. Running in Guest Mode (lightweight gemini-3.5-flash-lite tier).\n",
                "3. Drafting a concise, helpful response.\n",
            ]
            for step in thought_steps:
                self._write_sse({"thought": step})
                time.sleep(0.12)

        reply = self._build_builtin_guest_reply(last_user, attachments=last_attachments)
        import re as _re_tok
        for token in _re_tok.split(r"(\s+)", reply):
            if not token:
                continue
            self._write_sse({"text": token})
            if token.strip():
                time.sleep(0.015)
        self._write_sse_done()

    def _build_accurate_svg(self, species, primary, secondary, accent):
        sp = (species or "").lower()
        if "wolf" in sp or "fox" in sp or "dog" in sp:
            return (
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">'
                "<defs>"
                f'<linearGradient id="fur" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="{secondary}"/><stop offset="55%" stop-color="{primary}"/><stop offset="100%" stop-color="#1e293b"/></linearGradient>'
                '<linearGradient id="muzzle" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#94a3b8"/></linearGradient>'
                f'<radialGradient id="eyeG" cx="45%" cy="40%" r="55%"><stop offset="0%" stop-color="{accent}"/><stop offset="100%" stop-color="#0f172a"/></radialGradient>'
                "</defs>"
                '<path d="M26 112 C28 84 40 72 64 72 C88 72 100 84 102 112 Z" fill="url(#fur)"/>'
                '<path d="M36 52 L28 16 L50 38 Z" fill="url(#fur)" stroke="#0f172a" stroke-width="1.5"/>'
                '<path d="M37 47 L33 24 L46 39 Z" fill="#334155"/>'
                '<path d="M92 52 L100 16 L78 38 Z" fill="url(#fur)" stroke="#0f172a" stroke-width="1.5"/>'
                '<path d="M91 47 L95 24 L82 39 Z" fill="#334155"/>'
                '<path d="M32 58 C32 38 46 30 64 30 C82 30 96 38 96 58 C96 76 82 92 64 92 C46 92 32 76 32 58 Z" fill="url(#fur)"/>'
                '<path d="M40 66 C48 60 54 62 64 62 C74 62 80 60 88 66 C84 84 74 92 64 92 C54 92 44 84 40 66 Z" fill="url(#muzzle)"/>'
                '<path d="M56 72 L72 72 L64 81 Z" fill="#0f172a"/>'
                '<ellipse cx="50" cy="56" rx="5.5" ry="3.4" fill="url(#eyeG)"/>'
                '<ellipse cx="78" cy="56" rx="5.5" ry="3.4" fill="url(#eyeG)"/>'
                '<circle cx="49" cy="55" r="1.3" fill="#ffffff"/>'
                '<circle cx="77" cy="55" r="1.3" fill="#ffffff"/>'
                '<path d="M58 84 Q64 88 70 84" stroke="#334155" stroke-width="2" fill="none" stroke-linecap="round"/>'
                "</svg>"
            )
        if "ramen" in sp or "boba" in sp or "coffee" in sp or "cup" in sp:
            return (
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">'
                "<defs>"
                f'<linearGradient id="bowl" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="{primary}"/><stop offset="100%" stop-color="#0f172a"/></linearGradient>'
                f'<linearGradient id="broth" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="{accent}"/><stop offset="100%" stop-color="{secondary}"/></linearGradient>'
                "</defs>"
                f'<line x1="78" y1="22" x2="108" y2="54" stroke="{secondary}" stroke-width="4" stroke-linecap="round"/>'
                f'<line x1="88" y1="18" x2="112" y2="50" stroke="{accent}" stroke-width="3.5" stroke-linecap="round"/>'
                '<ellipse cx="64" cy="56" rx="40" ry="13" fill="url(#broth)"/>'
                '<path d="M24 56 C24 94 42 106 64 106 C86 106 104 94 104 56 Z" fill="url(#bowl)"/>'
                f'<ellipse cx="64" cy="56" rx="40" ry="12" fill="none" stroke="{secondary}" stroke-width="2.5"/>'
                '<ellipse cx="48" cy="54" rx="8" ry="5" fill="#fef08a"/>'
                '<circle cx="48" cy="54" r="3" fill="#f59e0b"/>'
                f'<path d="M40 36 Q44 26 40 18 M60 34 Q64 24 60 16 M76 37 Q80 27 76 19" stroke="{secondary}" stroke-width="2.4" fill="none" stroke-linecap="round" opacity="0.75"/>'
                "</svg>"
            )
        if "cat" in sp:
            return (
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">'
                "<defs>"
                f'<radialGradient id="coat" cx="42%" cy="35%" r="68%"><stop offset="0%" stop-color="{secondary}"/><stop offset="65%" stop-color="{primary}"/><stop offset="100%" stop-color="#1e293b"/></radialGradient>'
                f'<radialGradient id="iris" cx="40%" cy="40%" r="60%"><stop offset="0%" stop-color="{accent}"/><stop offset="100%" stop-color="#064e3b"/></radialGradient>'
                "</defs>"
                '<path d="M30 112 C32 86 44 74 64 74 C84 74 96 86 98 112 Z" fill="url(#coat)"/>'
                '<path d="M34 52 L28 18 L54 38 Z" fill="url(#coat)"/>'
                '<path d="M94 52 L100 18 L74 38 Z" fill="url(#coat)"/>'
                '<ellipse cx="64" cy="60" rx="32" ry="29" fill="url(#coat)"/>'
                '<ellipse cx="50" cy="57" rx="5.8" ry="4.6" fill="url(#iris)"/>'
                '<ellipse cx="78" cy="57" rx="5.8" ry="4.6" fill="url(#iris)"/>'
                '<ellipse cx="50" cy="57" rx="1.6" ry="3.8" fill="#09090b"/>'
                '<ellipse cx="78" cy="57" rx="1.6" ry="3.8" fill="#09090b"/>'
                '<circle cx="48.5" cy="55" r="1.4" fill="#ffffff"/>'
                '<circle cx="76.5" cy="55" r="1.4" fill="#ffffff"/>'
                '<polygon points="60,67 68,67 64,72" fill="#fda4af"/>'
                '<path d="M56 75 Q60 79 64 74 Q68 79 72 75" stroke="#1e293b" stroke-width="1.8" fill="none" stroke-linecap="round"/>'
                "</svg>"
            )
        return (
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">'
            "<defs>"
            f'<radialGradient id="orbGrad" cx="36%" cy="30%" r="72%"><stop offset="0%" stop-color="{secondary}"/><stop offset="55%" stop-color="{primary}"/><stop offset="100%" stop-color="#0f172a"/></radialGradient>'
            f'<linearGradient id="rimGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="{accent}"/><stop offset="100%" stop-color="{secondary}"/></linearGradient>'
            "</defs>"
            f'<ellipse cx="64" cy="96" rx="34" ry="14" fill="url(#orbGrad)" opacity="0.35"/>'
            '<circle cx="64" cy="58" r="38" fill="url(#orbGrad)" stroke="url(#rimGrad)" stroke-width="3"/>'
            '<ellipse cx="51" cy="43" rx="14" ry="8" transform="rotate(-24 51 43)" fill="#ffffff" opacity="0.32"/>'
            f'<path d="M36 74 Q64 90 92 74" stroke="{accent}" stroke-width="2.6" fill="none" stroke-linecap="round" opacity="0.8"/>'
            "</svg>"
        )

    def _build_builtin_guest_reply(self, prompt, attachments=None):
        import re as _re

        attachments = attachments or []
        att_names = [str(a.get("name") or "").strip() for a in attachments if isinstance(a, dict) and a.get("name")]
        att_texts = " ".join(str(a.get("textExcerpt") or "") for a in attachments if isinstance(a, dict))
        att_colors = None
        for a in attachments:
            if isinstance(a, dict) and isinstance(a.get("colors"), list) and len(a["colors"]) >= 3:
                cand = [str(c).strip() for c in a["colors"][:3]]
                if all(_re.match(r"^#[0-9a-fA-F]{6}$", c) for c in cand):
                    att_colors = cand
                    break

        combined = f"{prompt or ''} {att_texts}".strip()
        lower = combined.lower()

        if _re.search(
            r"\b(make|create|design|build|generate|turn|draw|give|want|new|custom|animate)\b.*\b(pet|character|avatar|mascot)\b"
            r"|\b(pet|character|avatar|mascot)\b\s*(?:of|like|as|based on|that is|that looks like|:)",
            lower,
        ) or (attachments and _re.search(r"\b(pet|character|avatar|mascot)\b", lower)):
            accurate_mode = ("stylemode: stylized" not in lower) and (
                any(
                    w in lower
                    for w in ("realistic", "accurate", "real ", "lifelike", "detailed", "photo", "stylemode: accurate", "style: accurate")
                )
                or bool(attachments)
            )
            accessory = next(
                (a for a in ("crown", "hat", "headphones", "bow", "halo", "glasses") if _re.search(rf"\b{a}\b", lower)),
                "glasses" if ("sunglasses" in lower or "shades" in lower) else ("crown" if "crown" in lower else "none"),
            )
            primary, secondary, accent = "#60a5fa", "#bfdbfe", "#f472b6"
            explicit_color = False
            if any(c in lower for c in ("silver", "gray", "grey", "steel")):
                primary, secondary, accent = "#94a3b8", "#e2e8f0", "#38bdf8"
                explicit_color = True
            elif any(c in lower for c in ("pink", "rose", "magenta")):
                primary, secondary, accent = "#f472b6", "#fbcfe8", "#fde047"
                explicit_color = True
            elif any(c in lower for c in ("purple", "violet", "lavender")):
                primary, secondary, accent = "#a78bfa", "#ddd6fe", "#f472b6"
                explicit_color = True
            elif any(c in lower for c in ("green", "mint", "emerald")):
                primary, secondary, accent = "#34d399", "#a7f3d0", "#60a5fa"
                explicit_color = True
            elif any(c in lower for c in ("red", "fire", "flame", "crimson")):
                primary, secondary, accent = "#fb7185", "#fecdd3", "#facc15"
                explicit_color = True
            elif any(c in lower for c in ("orange", "gold", "yellow", "amber")):
                primary, secondary, accent = "#f59e0b", "#fde68a", "#60a5fa"
                explicit_color = True

            if not explicit_color and att_colors:
                primary, secondary, accent = att_colors[0], att_colors[1], att_colors[2]

            name_match = _re.search(r"(?:named|called)\s+([A-Za-z0-9_-]{2,20})", combined, _re.I)

            # Freeform object presets with custom 64x64 vector shapes
            shapes = []
            face_y = 33
            species = ""
            pet_name = ""

            att_stem = ""
            if att_names:
                att_stem = _re.sub(r"\.[^.]+$", "", att_names[0]).replace("_", " ").replace("-", " ").strip()[:32]

            if "pizza" in lower and not accurate_mode:
                species, pet_name, face_y = "pizza slice", "Pepperoni", 36
                if not explicit_color and not att_colors:
                    primary, secondary, accent = "#fbbf24", "#d97706", "#ef4444"
                shapes = [
                    {"type": "rect", "part": "leftleg", "x": 23, "y": 49, "w": 6, "h": 7, "r": 3, "fill": secondary},
                    {"type": "rect", "part": "rightleg", "x": 35, "y": 49, "w": 6, "h": 7, "r": 3, "fill": secondary},
                    {"type": "polygon", "part": "body", "points": [[14, 22], [50, 22], [32, 52]], "fill": primary, "stroke": secondary, "lineWidth": 2},
                    {"type": "rect", "part": "head", "x": 12, "y": 16, "w": 40, "h": 8, "r": 4, "fill": secondary},
                    {"type": "circle", "part": "detail", "x": 23, "y": 29, "r": 3.2, "fill": accent},
                    {"type": "circle", "part": "detail", "x": 40, "y": 31, "r": 3, "fill": accent},
                    {"type": "circle", "part": "detail", "x": 32, "y": 44, "r": 2.6, "fill": accent},
                ]
            elif "cactus" in lower and not accurate_mode:
                species, pet_name, face_y = "cactus", "Prickles", 31
                if not explicit_color and not att_colors:
                    primary, secondary, accent = "#22c55e", "#b45309", "#f472b6"
                shapes = [
                    {"type": "rect", "part": "leftleg", "x": 24, "y": 50, "w": 6, "h": 6, "r": 2.5, "fill": secondary},
                    {"type": "rect", "part": "rightleg", "x": 34, "y": 50, "w": 6, "h": 6, "r": 2.5, "fill": secondary},
                    {"type": "rect", "part": "leftarm", "x": 10, "y": 24, "w": 8, "h": 13, "r": 4, "fill": primary},
                    {"type": "rect", "part": "rightarm", "x": 46, "y": 22, "w": 8, "h": 14, "r": 4, "fill": primary},
                    {"type": "rect", "part": "body", "x": 21, "y": 15, "w": 22, "h": 29, "r": 11, "fill": primary},
                    {"type": "polygon", "part": "body", "points": [[19, 41], [45, 41], [41, 52], [23, 52]], "fill": secondary},
                    {"type": "circle", "part": "accessory", "x": 32, "y": 14, "r": 3.5, "fill": accent},
                ]
            elif ("mushroom" in lower or "shroom" in lower) and not accurate_mode:
                species, pet_name, face_y = "mushroom", "Toady", 39
                cap_color = accent if att_colors else ("#ef4444" if primary == "#60a5fa" else primary)
                shapes = [
                    {"type": "rect", "part": "leftleg", "x": 24, "y": 50, "w": 6, "h": 6, "r": 3, "fill": "#fde68a"},
                    {"type": "rect", "part": "rightleg", "x": 34, "y": 50, "w": 6, "h": 6, "r": 3, "fill": "#fde68a"},
                    {"type": "rect", "part": "body", "x": 21, "y": 31, "w": 22, "h": 20, "r": 9, "fill": secondary if att_colors else "#fef3c7"},
                    {"type": "ellipse", "part": "head", "x": 32, "y": 26, "rx": 19, "ry": 12, "fill": cap_color},
                    {"type": "circle", "part": "detail", "x": 23, "y": 22, "r": 3, "fill": "#ffffff"},
                    {"type": "circle", "part": "detail", "x": 39, "y": 21, "r": 3.4, "fill": "#ffffff"},
                ]
            elif ("boba" in lower or "coffee" in lower) and not accurate_mode:
                species, pet_name, face_y = ("boba tea", "Boba", 35) if "boba" in lower else ("coffee cup", "Mocha", 35)
                shapes = [
                    {"type": "rect", "part": "leftleg", "x": 24, "y": 50, "w": 6, "h": 6, "r": 3, "fill": primary},
                    {"type": "rect", "part": "rightleg", "x": 34, "y": 50, "w": 6, "h": 6, "r": 3, "fill": primary},
                    {"type": "rect", "part": "accessory", "x": 36, "y": 9, "w": 4, "h": 14, "r": 1.5, "fill": accent},
                    {"type": "polygon", "part": "body", "points": [[18, 22], [46, 22], [42, 51], [22, 51]], "fill": secondary, "stroke": primary, "lineWidth": 2},
                    {"type": "rect", "part": "head", "x": 16, "y": 19, "w": 32, "h": 5, "r": 2.5, "fill": primary},
                ]
            elif "star" in lower and not accurate_mode:
                species, pet_name, face_y = "star", "Nova", 34
                star_fill = primary if (explicit_color or att_colors) else "#facc15"
                star_stroke = secondary if (explicit_color or att_colors) else "#eab308"
                shapes = [
                    {"type": "rect", "part": "leftleg", "x": 24, "y": 49, "w": 6, "h": 6, "r": 3, "fill": star_stroke},
                    {"type": "rect", "part": "rightleg", "x": 34, "y": 49, "w": 6, "h": 6, "r": 3, "fill": star_stroke},
                    {"type": "polygon", "part": "body", "points": [[32, 11], [38, 25], [53, 26], [42, 36], [45, 50], [32, 43], [19, 50], [22, 36], [11, 26], [26, 25]], "fill": star_fill, "stroke": star_stroke, "lineWidth": 2},
                ]
            elif "cloud" in lower and not accurate_mode:
                species, pet_name, face_y = "cloud", "Nimbus", 35
                c_body = secondary if att_colors else "#e0f2fe"
                c_head = primary if att_colors else "#f0f9ff"
                shapes = [
                    {"type": "circle", "part": "body", "x": 22, "y": 34, "r": 11, "fill": c_body},
                    {"type": "circle", "part": "body", "x": 42, "y": 34, "r": 11, "fill": c_body},
                    {"type": "circle", "part": "head", "x": 32, "y": 27, "r": 13, "fill": c_head},
                    {"type": "rect", "part": "body", "x": 18, "y": 32, "w": 28, "h": 13, "r": 6, "fill": c_body},
                ]
            else:
                preset = next(
                    (s for s in ("wolf", "cat", "robot", "slime", "owl", "fox", "ghost", "alien", "dragon") if _re.search(rf"\b{s}\b", lower)),
                    "",
                )
                if preset:
                    species = preset
                else:
                    clean_prompt = (prompt or "").strip()
                    p1 = _re.search(
                        r"\b(?:turn|convert|transform)\s+(?:a|an|my|the|this|that)?\s*([a-zA-Z0-9 -]{2,32}?)\s+into\s+(?:a|an)?\s*(?:pet|character|avatar|mascot)\b",
                        clean_prompt,
                        _re.I,
                    )
                    p2 = _re.search(
                        r"\b(?:pet|character|avatar|mascot)\s*(?:of|like|as|based on|that is|that looks like|:)\s*(?:a|an|the)?\s*([a-zA-Z0-9 -]{2,32}?)(?:\s+(?:with|named|called|and|for|from)\b|[,.!?\n]|$)",
                        clean_prompt,
                        _re.I,
                    )
                    p3 = _re.search(
                        r"\b(?:make|create|design|build|generate|draw|give|want|new|animate)\s+(?:me\s+)?(?:a|an|the)?\s*([a-zA-Z0-9 -]{2,32}?)\s+(?:pet|character|avatar|mascot)\b",
                        clean_prompt,
                        _re.I,
                    )
                    candidate_sp = (p1 or p2 or p3).group(1).strip() if (p1 or p2 or p3) else ""
                    filler_rx = r"^(?:realistic|accurate|lifelike|detailed|real|stylized|cartoon|cute|silver|custom|cool|new|an animated|animated|this|that|it|my|the|a|an|attached|photo|image|pic|picture)\b\s*"
                    while _re.match(filler_rx, candidate_sp, _re.I):
                        candidate_sp = _re.sub(filler_rx, "", candidate_sp, flags=_re.I).strip()
                    if candidate_sp and candidate_sp.lower() not in (
                        "pet", "character", "avatar", "mascot", "something", "anything", "one",
                    ):
                        species = candidate_sp[:32]
                    elif att_stem:
                        species = att_stem
                    else:
                        species = "custom buddy"
                default_names = {
                    "wolf": "Timber", "cat": "Luna", "robot": "Spark", "slime": "Bloop", "owl": "Hoot",
                    "fox": "Rusty", "ghost": "Boo", "alien": "Zorp", "dragon": "Pyro",
                }
                pet_name = default_names.get(species, species.split()[0].capitalize()[:14] or "Sprout")

            if name_match:
                pet_name = name_match.group(1)

            personality = (
                f"Detailed, lifelike {species} character designed accurately from your prompt!"
                if accurate_mode
                else f"Playful {species} companion created from your prompt!"
            )
            if att_names:
                personality = f"Accurate {species} character inspired by your attachment ({att_names[0]})!"

            pet_spec = {
                "builtin": True,
                "useReference": bool(att_names),
                "name": pet_name,
                "species": species,
                "styleMode": "accurate" if accurate_mode else "stylized",
                "primaryColor": primary,
                "secondaryColor": secondary,
                "accentColor": accent,
                "eyeStyle": "visor" if species == "robot" else "cute",
                "accessory": accessory,
                "personality": personality[:240],
            }
            if accurate_mode:
                pet_spec["addFace"] = False
                pet_spec["svgMarkup"] = self._build_accurate_svg(species, primary, secondary, accent)
            elif shapes:
                pet_spec["shapes"] = shapes
                pet_spec["addFace"] = True
                pet_spec["faceY"] = face_y
            return (
                f"I created an animated GIF Pet character named **{pet_name}**! "
                f"Preview its animations below and click **Add to My Pets** if you like it:\n\n"
                f"```pet-character\n{json.dumps(pet_spec, indent=2)}\n```"
            )

        if any(w in lower for w in ("hello", "hi ", "hey", "greetings")) or lower in ("hi", "hello", "hey"):
            intro = "Hi there! I'm **PrismChat Guest** (lightweight `gemini-3.5-flash-lite` tier).\n\n"
        elif "code" in lower or "python" in lower or "javascript" in lower:
            intro = (
                "Here is a quick starter snippet while you're in **Guest Mode**:\n\n"
                "```python\n"
                "def greet(name: str) -> str:\n"
                "    return f'Hello from PrismChat Guest, {name}!'\n\n"
                "print(greet('World'))\n"
                "```\n\n"
            )
        else:
            intro = (
                f"You're chatting in **Guest Mode** (`gemini-3.5-flash-lite` preview).\n\n"
                f"> **Your prompt:** {prompt[:160]}\n\n"
            )

        return (
            intro
            + "To unlock full live responses with **Gemini 4 Hydrogen** (free, no credit card), "
            + "click **Sign in** in the top-right and paste a free Google AI Studio key — or set `GUEST_GEMINI_API_KEY` on the server so guests get live `gemini-3.5-flash-lite` replies automatically."
        )

    def log_message(self, format, *args):
        sys.stdout.write(f"[PrismChat] {self.address_string()} - {format % args}\n")
        sys.stdout.flush()


class ReusableTCPServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True


if __name__ == "__main__":
    with ReusableTCPServer((HOST, PORT), PrismChatHandler) as httpd:
        print(f"PrismChat Website running at http://localhost:{PORT}")
        print("Press Ctrl+C to stop.")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nShutting down PrismChat...")
