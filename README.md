# PrismChat — Dual-Mode Gemini Workspace

A ChatGPT-style web interface for Google Gemini supporting two isolated modes:

1. **Website Mode (`server.py`)** — Chat free in the browser using **Gemini 4 Hydrogen** (`gemini-4-hydrogen`) and Flash models via a free Google AI Studio API Key or Google OAuth 2.0.
2. **Local Web App Mode (`local_app.py`)** — Download `PrismChat-Local.zip` directly from the website, run it locally on your own computer, and sign in with **Google Antigravity** to unlock frontier models (**Gemini 4 Neon**, **Gemini 4 Argon**, **Gemini 4 Carbon**) in complete per-user isolation.

---

## 1. Website Mode (Free Browser Access)

```bash
python server.py
```

Open **http://localhost:8000** in your browser.

- **Free Gemini 4 Hydrogen:** Paste a free key from [Google AI Studio](https://aistudio.google.com/apikey) (no credit card required).
- **Google Account OAuth:** Optionally enter your OAuth Client ID (or save it in `config.json` from `config.example.json`) to sign in with Google.
- **Get Local App:** Click **Get Local App** (or select any locked frontier model like Neon, Argon, or Carbon) to download `PrismChat-Local.zip`.

---

## 2. Local Web App Mode (Google Antigravity + Neon / Argon / Carbon)

After downloading and unzipping `PrismChat-Local.zip` (or directly in this folder):

1. Install the Antigravity runtime (one-time setup):
   ```bash
   pip install -r requirements-local.txt
   ```
   *(Or install the `agy` CLI and run `agy` once to sign in.)*
2. Start the isolated local app:
   - **Windows:** double-click `launch-local.bat`
   - **macOS / Linux:** run `./launch-local.sh`
   - **Or directly:** `python local_app.py`
3. Your browser opens `http://localhost:8000` in **Local App · Antigravity** mode, unlocking **Gemini 4 Neon**, **Argon**, and **Carbon** with credentials stored strictly on your own machine.

---

## Features

- **Prism Dot Agent Workspace** — Click **Dot** in the top bar for:
  - **Always-On Background & Scheduled Tasks** (one-time, every 5 min, hourly, or daily — persists on `local_app.py` even when the browser tab is closed)
  - **Approval Checkpoints** — Pause sensitive tasks in `waiting_approval` until you click **Approve & Run** or **Reject**
  - **Persistent Long-Term Memory** — Save preferences/facts manually or click **Remember** on any reply; injected into all chats and background tasks
  - **Live Activity Feed & Proactive Notifications** — Track every background milestone and receive browser notifications
- **ChatGPT-inspired UI** with collapsible sidebar, date-grouped conversation history, search, rename, delete, and Dark/Light themes
- **Dual-Mode Model Picker** with `Free` and `🔒 Local App` badges plus one-click download modal
- **Real-time Streaming** (`streamGenerateContent?alt=sse` on web, `/api/antigravity/chat` SSE locally) with Stop Generating support
- **Multimodal Attachments** — upload or paste images, PDFs, and text/code files
- **Google Search Grounding** toggle for live web-backed answers with source citations
- **Markdown & Syntax Highlighting** with one-click copy on code blocks and messages
