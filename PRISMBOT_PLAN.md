# PrismBot v3 Implementation Roadmap (`PRISMBOT_PLAN.md`)

> **Status:** Architecture & Implementation Plan (No code changes implemented yet)  
> **Target:** Transform PrismBot into a lightweight, browser-native, general-purpose AI assistant inspired by **Gemini Hydrogen 4** and **Luna 6**, prioritizing genuine intelligence, reasoning, coding, conversation understanding, accuracy, memory, tool usage, and performance—without mandatory backend services or paid APIs.

---

## 1. Executive Summary & Best Realistic Approach

### Architectural Verdict: Hybrid Worker-Isolated Neuro-Symbolic Browser Architecture (PrismBot v3)

To deliver genuine general-purpose intelligence entirely inside a user's browser while staying lightweight, responsive, and compatible across desktops, laptops, and mobile devices, there are three realistic architectural paths:

| Approach | General Reasoning & Novel Coding | Accuracy on Math / CSV / Dates | Browser Footprint & Device Support | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **1. Pure Symbolic / Rule-Based JS** (current fallback path) | Poor — hits an asymptotic ceiling on open-ended synthesis and unseen coding tasks | High for explicitly coded rules | Instant (<100 KB), runs everywhere | **Reject as primary** (use only as Tier D instant fast-path) |
| **2. Monolithic Heavy Browser LLM Only** (e.g., 4 GB+ WebGPU model) | Strong | Weak on exact arithmetic, CSV aggregations, and dates without tools | Fails on mobile/non-WebGPU browsers; 4 GB+ initial download; blocks UI if main-thread | **Reject** (too heavy & ungrounded) |
| **3. Tiered Worker-Isolated Neuro-Symbolic Architecture** *(Recommended)* | **Strong** — adapts model size to device GPU/CPU; full `<think>` CoT + ReAct loop | **Very High** — deterministic math/CSV/sandboxed JS tools verify neural outputs | **Lightweight & universal** — <60 KB core boot, lazy-loaded Workers, WebGPU + WASM fallback | **Selected Architecture** |

### Why Neuro-Symbolic in Web Workers Is the Optimal Path
1. **Neural Language & Reasoning Core (in Web Workers):** Small quantized open-weights models (`0.36B–7B`) running locally via **WebGPU** (WebLLM) or **WASM/WebGPU** (Transformers.js v3 ONNX) provide true open-ended language understanding, synthesis, coding, and multi-turn conversation.
2. **Deterministic Symbolic & Verification Layer (in Sandbox Worker):** Small local models struggle with exact arithmetic, 5,000-row CSV statistics, date math, and bug-free code on the first try. Offloading computation and code execution to deterministic JS tools and a sandboxed Web Worker lets a `1.5B`–`3B` browser model match or beat much larger cloud models on practical tasks.
3. **Local Hybrid Memory & RAG (IndexedDB + MiniLM Embeddings + BM25):** Persistent semantic memory and document chunk retrieval in IndexedDB prevent context-window overflow while keeping responses personalized and grounded.

### Honest Capability Envelope vs. Frontier Cloud Models (Hydrogen 4 / Luna 6)
- **Where PrismBot v3 matches or rivals frontier models:** Multi-step math/algebra, unit/date/finance calculations, deep CSV/JSON profiling & chart recommendations, verified JS/Python code generation (via sandbox test-and-fix loops), grounded document/file Q&A, persistent semantic memory, and natural multi-turn conversation.
- **Physical browser limits to respect:** Quantized `0.5B`–`3B` client models have smaller world-knowledge parameters and tighter context windows (`4K–8K` tokens) than 100B+ cloud models. PrismBot v3 compensates with **ReAct tool verification**, **token-budgeted context management**, **hybrid RAG**, and **optional** live web search (without ever requiring a paid API or mandatory backend).

---

## 2. Forensic Audit of Current PrismBot (`prismbot-v3` @ `aaf8d3f`)

### Observed Codebase Footprint
- `prismbot.js`: `218,290` bytes (`4,513` lines, `4,184` non-empty lines) — single monolithic IIFE.
- `app.js`: `221,946` bytes — invokes `window.PrismBot.runChatStream(...)` at line `2870`.
- `index.html`: `53,573` bytes — includes `#prismbot-webgpu-model` selector and Settings UI.
- `server.py`: `76,042` bytes — static file server + optional `/api/prismbot/search`, `/api/prismbot/parse-file`, and `/api/prismbot/chat` endpoints.
- `local_app.py`: `66,703` bytes — isolated local desktop app.
- `train_prismbot.py`: `9,444` bytes — optional Hugging Face dataset distiller & LoRA training script.
- `test-prismbot.cjs`: `18,324` bytes — Node.js regression suite (currently passing).
- *Note:* `prismbot-dataset-pack.json` is referenced by `ensureDatasetPackLoaded()` in `prismbot.js`, but is not currently present on disk in the repository root.

### Public `window.PrismBot` Contract (Must Be 100% Preserved)
`app.js` and `test-prismbot.cjs` depend on these 14 exports on `window.PrismBot`:
- `runChatStream({ chat, assistantMsg, signal, runtime })`
- `runLocalTools(userText, history)`
- `runWebNavigation(userText, signal)`
- `evaluateMathExpression(expr)`
- `isDesktopWebGpuEligible()`
- `getLearnedFacts()`, `addLearnedFact(fact)`, `deleteLearnedFact(index)`, `clearLearnedFacts()`
- `unloadDesktopWebGpu()`, `getDesktopWebGpuStatus()`
- `loadDatasetPack(entries)`, `getDatasetPackCount()`, `createThinkTagParser(onThought, onText)`

And the `runtime` object passed from `app.js:2874` provides:
- `useSearchGrounding`, `showThinking`, `settings`, `dotMemory`
- `appendThoughtChunk(assistantMsg, text)`, `updateStreamingMessageDOM(assistantMsg)`, `markThinkingDone(assistantMsg)`

### Current Execution Flow & 8 Concrete Bottlenecks
Currently, `runChatStream` runs pre-processing (`runLocalTools`, `tryTextUtility`, `inspectAttachments`, optional `/api/prismbot/search`), then tries Tier 1 (`streamDesktopWebGpu`, opt-in), Tier 2 (`streamServerOpenWeights`, optional server backend), and falls back to Tier 3 (built-in regex/template handlers).

1. **Main-Thread UI Blocking:** `streamDesktopWebGpu`, `profileTabularData`, and `chunkAndRetrieveText` all run on the browser main thread, risking frame drops during WebGPU shader compilation or large CSV/document processing.
2. **No Universal CPU/WASM Neural Fallback:** Non-WebGPU browsers (Safari/Firefox edge cases, older GPUs, mobile devices) drop straight to Tier 3 symbolic rules with no local neural model fallback.
3. **Hollow Symbolic Fallback on Open-Ended Queries:** Unmatched general questions hit `synthesizeGeneralAnswer`, which outputs template filler (`"### Thinking Through: ... Core angle / Trade-offs"`).
4. **Shallow `localStorage` Memory:** `prismbot_learned_facts` is capped at 80 flat strings in `localStorage` using suffix-stemming lexical overlap (`scoreOverlap`), missing semantic synonyms and episodic/preference structure.
5. **Single-Shot Narrow Tool Loop:** `executeModelToolCall` only parses 6 regex `<tool>` tags (`web_search`, `open_url`, `calc`, `solve`, `convert`, `save_memory`) with no schema validation, no multi-step error recovery, and no live JS execution sandbox to verify generated code or data transforms.
6. **Context-Blind Web Search:** `runWebNavigation` sends raw `userText` without resolving follow-up pronouns (e.g., `"Who is its CEO?"` after `"Tell me about SpaceX"`), and `formatWebNavigationAnswer` can surface unrelated Wikipedia summaries.
7. **Unbounded Context Slicing:** `streamDesktopWebGpu` slices the last `12` messages (`-16` for server) by count rather than token budget, risking prompt truncation or context overflow on `4K–8K` small models.
8. **Monolithic 218 KB `prismbot.js`:** Bundling all math, tabular profiling, KB, utilities, and WebGPU orchestration in one file prevents lazy loading and clean worker isolation.

---

## 3. Target Architecture (PrismBot v3)

```mermaid
flowchart TD
    UI["Main UI Thread: app.js + prismbot.js (Thin Facade)"] --> Orch["Orchestrator & Intent Router"]
    Orch --> Budget["Token-Aware Context Budget Manager"]
    Orch --> ReAct["Neuro-Symbolic ReAct Controller (Plan -> Tool/Verify -> Answer)"]

    ReAct -->|"Fast Deterministic (<50ms)"| SandboxW["Tool & JS Sandbox Worker (Math, Tabular Profiler, Isolated JS Eval)"]
    ReAct -->|"Semantic + BM25 RRF"| MemoryW["Memory & RAG Worker (IndexedDB + MiniLM-L6-v2 ONNX)"]
    ReAct -->|"Tier A/B/C Local LLM"| InfW["Inference Worker (WebLLM WebGPU / Transformers.js ONNX WASM)"]

    Orch -.->|"Optional (Non-Mandatory)"| OptNet["Optional Server Proxy (/api/prismbot/search, parse-file, chat)"]
```

### Hardware-Adaptive Model Tier Matrix

| Tier | Target Device / Capability | Runtime Engine | Recommended Model(s) | Download / Cache Size | Expected Speed |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Tier A** | Desktop WebGPU (≥6 GB VRAM) | WebLLM (`WebWorkerMLCEngine`) | `DeepSeek-R1-Distill-Qwen-7B-q4f16_1-MLC` or `Llama-3.2-3B-Instruct-q4f16_1-MLC` | ~2.0–4.2 GB (IndexedDB cached) | 20–45 tok/s |
| **Tier B** | Standard Desktop WebGPU (2–4 GB VRAM) | WebLLM (`WebWorkerMLCEngine`) | `DeepSeek-R1-Distill-Qwen-1.5B-q4f16_1-MLC` (Reasoning) / `Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC` (Coding) | ~1.0 GB (IndexedDB cached) | 25–60 tok/s |
| **Tier C** | Universal Fallback (Mobile / No WebGPU / Low RAM) | Transformers.js v3 (`ONNX Runtime Web`, WebGPU or WASM) | `SmolLM2-360M-Instruct` (`q4`, ~150 MB) or `Qwen2.5-0.5B-Instruct` (`q4`, ~300 MB) | ~150–300 MB (opt-in or auto-cached) | 6–15 tok/s (WASM) / 20+ (WebGPU) |
| **Tier D** | Zero-Download Instant Core (Always Available) | Symbolic + Verified Local Engine (Worker) | Deterministic Math/Algebra/Units/Dates, Tabular Profiler, Chart Reasoner, Curated KB | 0 MB (~45 KB gzipped) | <50 ms |

### Proposed Modular File Layout
Keep `prismbot.js` as the lightweight backward-compatible facade (`window.PrismBot`) that lazy-loads workers and submodules on demand:
- `prismbot.js` — Lightweight entry point & `window.PrismBot` public API facade (<25 KB).
- `prismbot/intent-router.js` — Task classification, hardware probe, and tier selection.
- `prismbot/context-manager.js` — Token estimator, hierarchical rolling summary, and prompt budgeter.
- `prismbot/symbolic-tools.js` — Math/algebra/units/dates, tabular profiler, chart reasoner, and text/code utilities.
- `prismbot/react-controller.js` — Multi-step ReAct loop, tool schema validator, and self-correction retries.
- `prismbot/workers/inference-worker.js` — `WebWorkerMLCEngine` (WebLLM) + Transformers.js v3 ONNX pipeline.
- `prismbot/workers/memory-worker.js` — IndexedDB (`prismbot_db`), BM25 + optional `all-MiniLM-L6-v2` ONNX embeddings + RRF.
- `prismbot/workers/sandbox-worker.js` — Zero-DOM, timeout-bounded JS execution & verification sandbox.

*(Note: When modularizing, update `LOCAL_BUNDLE_FILES` in `server.py`/`local_app.py` and `PrismChatHandler.send_head` static allowlist so all files serve cleanly both on Render and inside `PrismChat-Local.zip`.)*

---

## 4. Architectural Decisions (ADRs)

### ADR-1: Tiered Client-Side Neural Runtime (WebGPU + WASM + Instant Core)
- **Decision:** Probe `navigator.gpu`, `navigator.deviceMemory`, and viewport/pointer type at runtime to select Tier A/B (WebLLM WebGPU), Tier C (Transformers.js ONNX WebGPU/WASM), or Tier D (Instant Symbolic Core).
- **Rationale:** Guarantees every user gets the smartest model their hardware can smoothly run without crashing mobile browsers or requiring backend keys.
- **Trade-offs:** First-time neural model load requires a 150 MB–1.0 GB download; mitigated by IndexedDB caching, explicit user opt-in/progress bar, and instant Tier D availability while loading.

### ADR-2: Strict Web Worker Isolation
- **Decision:** Move LLM inference, ONNX embedding computation, large CSV/document profiling, and JS code execution out of the main UI thread into dedicated Web Workers.
- **Rationale:** Prevents UI freezes, typing lag, and browser "Page Unresponsive" dialogs during shader compilation or heavy matrix/data operations.
- **Trade-offs:** Cross-worker message serialization overhead; mitigated by transferable `ArrayBuffer`s for large attachments and chunked token streaming.

### ADR-3: Neuro-Symbolic ReAct Loop with Tool Verification
- **Decision:** Use a structured `<tool>` / JSON action protocol inside a bounded 3-step ReAct loop (`Think → Tool Call → Observation → Verify → Final Answer`) with automatic error feedback if a tool call fails or returns invalid syntax.
- **Rationale:** Small quantized models (`0.5B–3B`) achieve disproportionately higher accuracy when they delegate arithmetic, algebra, data aggregation, and code testing to deterministic tools.
- **Trade-offs:** Slightly higher latency on multi-tool turns; mitigated by keeping Tier D single-turn (<50 ms) for direct math/unit/chart queries.

### ADR-4: Sandboxed Client-Side JS Execution Worker
- **Decision:** Implement a dedicated `sandbox-worker.js` with `fetch`, `XMLHttpRequest`, `WebSocket`, `importScripts`, `indexedDB`, and `postMessage` stripped/shadowed, bounded by a `1500 ms` hard `worker.terminate()` watchdog.
- **Rationale:** Allows PrismBot to execute and self-verify generated JavaScript algorithms, unit tests, and complex CSV/JSON transformations before presenting the answer.
- **Trade-offs:** Only pure JS/JSON computations can run client-side (no Python runtime like Pyodide by default to avoid a ~10 MB+ WASM download); Python remains verified statically or via user execution.

### ADR-5: IndexedDB Structured Memory + Hybrid Semantic/BM25 Retrieval (RRF)
- **Decision:** Migrate learned facts and document chunks from `localStorage` to IndexedDB (`prismbot_db`) with typed records (`fact`, `preference`, `episode`, `doc_chunk`), scored via Reciprocal Rank Fusion (RRF) combining BM25 lexical scores and optional `all-MiniLM-L6-v2` (`q8`, ~23 MB) cosine similarity.
- **Rationale:** `localStorage` has a ~5 MB synchronous limit and string-matching misses paraphrased queries (e.g., `"editor"` vs `"IDE"`).
- **Trade-offs:** ~23 MB download for semantic embeddings; mitigated by lazy-loading MiniLM only when memory/file count exceeds 20 entries and falling back seamlessly to BM25+stemming if offline/disabled.

### ADR-6: Token-Aware Context Window Manager
- **Decision:** Replace raw `slice(-12)` message slicing with a deterministic token budgeter (`~4 chars/token` heuristic + exact tokenizer count when available) that allocates fixed budgets for: System Instructions (15%), Retrieved Memory/Files (25%), Rolling Conversation Summary (15%), Recent Verbatim Turns (30%), and Generation Headroom (15%).
- **Rationale:** Prevents silent prompt truncation and instruction forgetting in `4K–8K` small-model context windows during long multi-turn chats.

### ADR-7: Zero-Mandatory-Backend & Full Feature Preservation
- **Decision:** Keep all existing Gemini API Key, Google OAuth, Guest, Demo, OpenRouter/OpenAI, Antigravity Local App, Prism Dot, Animated Pet, and Render deployment paths untouched. Server endpoints (`/api/prismbot/*`) remain strictly optional enhancements.

---

## 5. Phased Implementation Roadmap

### Phase 0 — Modularization & Evaluation Baseline (No Behavior Regression)
- **Objective:** Split monolithic `prismbot.js` into clean ES modules + thin `prismbot.js` facade without altering behavior, and establish a quantitative evaluation baseline.
- **Files:** `prismbot.js`, `prismbot/*.js`, `eval/prismbot-eval.cjs`, `server.py`, `local_app.py`.
- **Tasks:**
  1. Extract math/logic, tabular profiler, utilities, KB, and stream orchestration into `prismbot/` modules.
  2. Preserve exact `window.PrismBot` exports and verify `server.py` / `local_app.py` static serving.
  3. Build `eval/prismbot-eval.cjs` covering 60+ tasks across math, coding, CSV/chart QA, multi-turn coreference, and memory recall.
- **Exit Criteria:** `node test-prismbot.cjs` and `node test-pet.cjs` pass 100%; baseline scorecard recorded.
- **Risks:** Breaking `require('./prismbot.js')` in Node tests if browser ES module imports aren't cleanly shimmed; mitigate with a unified loader or UMD/IIFE build-free fallback.

### Phase 1 — Context-Aware Search, Honest Fallbacks & Curated Knowledge Pack
- **Objective:** Eliminate hollow template responses and context-blind web search before adding heavier neural layers.
- **Files:** `prismbot/symbolic-tools.js`, `prismbot/intent-router.js`, `prismbot-dataset-pack.json`, `server.py`.
- **Tasks:**
  1. Add `buildContextualSearchQuery(userText, history)` to resolve pronouns (`it`, `they`, `that`, `CEO`) from prior turns.
  2. Add relevance-score gating in `server.py` (`run_prismbot_search`) and client `formatWebNavigationAnswer` so off-topic Wikipedia extracts are rejected.
  3. Replace `"Thinking Through: ... Core angle / Trade-offs"` filler with concise, honest guidance when an open-world query has no offline match.
  4. Ship a curated, verified `prismbot-dataset-pack.json` (100+ everyday, science, finance, tech, and reasoning traces).
- **Exit Criteria:** Zero `"Thinking Through"` filler outputs; contextual follow-up search tests pass; `prismbot-dataset-pack.json` loads in <10 ms.

### Phase 2 — Worker-Isolated Neural Runtime (WebGPU + WASM Fallback)
- **Objective:** Run WebLLM and Transformers.js v3 inside a dedicated Web Worker with hardware-adaptive tiering and zero main-thread jank.
- **Files:** `prismbot/workers/inference-worker.js`, `prismbot/intent-router.js`, `index.html`, `app.js`.
- **Tasks:**
  1. Implement `probeHardwareCapabilities()` (`navigator.gpu`, adapter limits, `deviceMemory`, mobile check).
  2. Migrate `streamDesktopWebGpu` to `WebWorkerMLCEngine` inside `inference-worker.js` with `<think>` stream parsing.
  3. Add Tier C `Transformers.js v3` (`SmolLM2-360M-Instruct` / `Qwen2.5-0.5B-Instruct` `q4`) ONNX pipeline in the same worker for non-WebGPU/mobile opt-in.
  4. Add Settings UI controls for model tier selection, download progress, and IndexedDB model cache clearing.
- **Exit Criteria:** Main-thread frame time stays <16 ms during token streaming; abort (`AbortController`) cancels worker generation within 200 ms.
- **Risks:** CDN availability or WebGPU driver quirks on specific GPUs; mitigate with automatic graceful fallback to WASM or Tier D.

### Phase 3 — Agentic ReAct Loop, Structured Tool Protocol & JS Sandbox Verifier
- **Objective:** Enable small local models to plan, execute, verify, and self-correct using deterministic tools and sandboxed JS execution.
- **Files:** `prismbot/react-controller.js`, `prismbot/workers/sandbox-worker.js`.
- **Tasks:**
  1. Upgrade `<tool>` parser to validate structured JSON/XML tool calls (`calc`, `solve`, `convert`, `csv_query`, `run_js`, `web_search`, `open_url`, `save_memory`).
  2. Implement `sandbox-worker.js` with stripped globals (`fetch`, `importScripts`, `indexedDB` undefined) and a 1500 ms `terminate()` watchdog.
  3. Wire 1-retry self-correction: if `run_js` throws a syntax/runtime error or failed assertion, feed the error back to the model to fix before streaming the final answer.
- **Exit Criteria:** Sandbox blocks all escape tests and kills `while(true) {}` in ≤1500 ms; HumanEval-lite coding pass rate improves by ≥10% with 1 retry.

### Phase 4 — IndexedDB Semantic Memory & Hybrid RAG
- **Objective:** Replace flat `localStorage` memory with persistent, semantically searchable IndexedDB storage and token-budgeted context assembly.
- **Files:** `prismbot/workers/memory-worker.js`, `prismbot/context-manager.js`.
- **Tasks:**
  1. Create `prismbot_db` IndexedDB schema (`memories`, `doc_chunks`, `summaries`) and auto-migrate existing `prismbot_learned_facts` on first run.
  2. Implement BM25 + `all-MiniLM-L6-v2` (`q8`, lazy-loaded) hybrid retrieval using Reciprocal Rank Fusion (RRF), unified with `runtime.dotMemory`.
  3. Implement `ContextManager` to enforce token budgets across system prompt, retrieved memories, rolling summary, and recent turns.
- **Exit Criteria:** Memory Recall Precision@3 ≥88% on paraphrased queries; 20-turn conversations stay within model context limits with ≥90% coreference accuracy.

### Phase 5 — Reasoning, Coding & Conversational Polish
- **Objective:** Specialize prompts and verification passes for coding, data analysis, and natural everyday conversation.
- **Files:** `prismbot/intent-router.js`, `prismbot/react-controller.js`, `index.html`.
- **Tasks:**
  1. Add task-adaptive system prompt templates (coding partner, data analyst, tutor, concise assistant) respecting `prismbotTraining` rules.
  2. Support optional coding-specialist model routing (`Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC`) when WebGPU is enabled.
  3. Add lightweight verification guards (check cited URLs exist in `webData.sources`, check CSV numbers match `profileTabularData` output).
- **Exit Criteria:** Grounded faithfulness ≥95% on CSV/web QA; zero fabricated source URLs.

### Phase 6 — Performance Tuning, Progressive UX & Release Hardening
- **Objective:** Optimize bundle size, memory cleanup, and full-stack compatibility across web, Render, and `PrismChat-Local.zip`.
- **Files:** `prismbot.js`, `server.py`, `local_app.py`, `test-prismbot.cjs`.
- **Tasks:**
  1. Audit gzipped initial load size (<60 KB core) and lazy-loading of workers/datasets.
  2. Run 20-turn + 10,000-row CSV soak tests and repeated `load`/`unload` GPU memory cleanup checks.
  3. Verify `render.yaml` deployment and `/api/download-local-app` ZIP packaging include all new modules.
- **Exit Criteria:** All performance, memory, security, and regression gates in Sections 6–8 pass.

---

## 6. Measurable Performance, Accuracy & Resource Targets

### Latency & Throughput Targets

| Metric | Current Baseline | PrismBot v3 Target | Measurement Method |
| :--- | :--- | :--- | :--- |
| **Core JS Boot Payload** | 218 KB raw (`prismbot.js`) | **<60 KB gzipped** (workers/models lazy-loaded) | File size + gzip check in CI |
| **Main-Thread Long Tasks** | Unbounded during WebGPU init & large CSVs | **<16 ms** (zero UI frame drops) | Chrome Performance trace / `PerformanceObserver` |
| **Tier D Instant Response** | <50 ms | **<50 ms** | `eval/prismbot-eval.cjs` timing |
| **Tier B WebGPU Warm TTFT** | Main-thread dependent | **<1.2 s** | Worker timestamp delta (`prompt` → first token) |
| **Tier B WebGPU Throughput** | Hardware-dependent | **≥25 tokens/sec** (desktop GPU) | Token count / generation duration |
| **Tier C WASM Warm TTFT** | Not supported | **<3.5 s** | Worker timestamp delta (CPU WASM) |
| **Tier C WASM Throughput** | Not supported | **≥6 tokens/sec** (modern CPU) | Token count / generation duration |
| **5,000-Row CSV Profiling** | Main-thread synchronous | **<40 ms** inside Worker | Benchmark script in `sandbox-worker` |

### Memory & Storage Budgets

| Resource | Current Baseline | PrismBot v3 Target |
| :--- | :--- | :--- |
| **Core Idle RAM (Tier D)** | ~15 MB | **<25 MB** |
| **Tier C WASM Peak RAM** | N/A | **<550 MB** |
| **Tier B WebGPU Peak VRAM** | ~1.0–1.8 GB | **<1.8 GB** |
| **Tier A WebGPU Peak VRAM** | ~4.0+ GB | **<4.8 GB** |
| **Embedding Index RAM (1,000 items)** | N/A | **<60 MB** |
| **Model Unload Cleanup** | Manual `unload()` | **≥90% GPU buffer release** on `unloadDesktopWebGpu()` |

### Intelligence & Accuracy Benchmarks (`eval/prismbot-eval.cjs`)

| Benchmark Suite | Current Baseline | PrismBot v3 Target |
| :--- | :--- | :--- |
| **Math, Algebra, Units, Dates & Logic** (30 tasks) | High on covered patterns | **≥98%** (deterministic tool-verified) |
| **CSV / JSON Profiling & Chart Recommendation** (20 tasks) | High on covered patterns | **≥95%** |
| **Coding Generation (HumanEval-lite 25 tasks, Tier B)** | Pattern recipes only | **≥70% pass@1** (**≥80%** with 1 sandbox retry) |
| **Multi-Turn Coreference & Context Retention** (20-turn dialogs) | Weak beyond 1 turn | **≥90%** |
| **Memory Recall Precision@3** (paraphrased queries) | Lexical overlap only | **≥88%** (Hybrid BM25 + MiniLM RRF) |
| **Grounded Faithfulness** (no fabricated CSV stats / web dumps) | Partial | **≥95%** |
| **Zero-Regression Gate** (`test-prismbot.cjs` + `test-pet.cjs`) | 100% pass | **100% pass** |

---

## 7. Testing & Verification Strategy

1. **Unit & Module Tests:** Test each extracted module (`symbolic-tools`, `context-manager`, `react-controller`, `createThinkTagParser`, RRF scorer) in isolation via Node.js `node:assert/strict`.
2. **Contract & Regression Tests:** Run `node test-prismbot.cjs`, `node test-pet.cjs`, and `node --check` on all JS files after every phase, verifying all 14 `window.PrismBot` exports remain intact for `app.js`.
3. **Automated Evaluation Harness (`eval/prismbot-eval.cjs`):** Run the 60+ task benchmark suite per phase, outputting a JSON scorecard (`pass_rate`, `avg_latency_ms`, `faithfulness`) to prevent silent regressions.
4. **Browser Matrix E2E Tests:**
   - Desktop Chrome/Edge with WebGPU (Tier A/B streaming + `<think>` panel).
   - Firefox/Safari or WebGPU-disabled Chrome (Tier C WASM fallback).
   - Mobile viewport / coarse pointer (`isDesktopWebGpuEligible() === false`, instant Tier D + optional Tier C).
   - Offline mode (disconnect network after cache warm; verify IndexedDB models, memory, and tools continue working).
5. **Security & Sandbox Tests:** Verify `sandbox-worker.js` rejects/blocks `fetch`, `importScripts`, `localStorage`, `document`, and `window`, terminates `while(true) {}` within `1500 ms`, and never executes unescaped HTML/XSS in rendered replies.
6. **Performance & Memory Soak Tests:** Simulate a 20-turn conversation with a 10,000-row CSV attachment and repeated `load`/`unload` cycles; assert zero main-thread tasks >16 ms and stable heap/VRAM usage.

---

## 8. Preservation & Compatibility Checklist

Before any phase is marked complete, verify zero regressions to existing PrismChat functionality:
- [ ] **Gemini API Key, Google OAuth, Guest Mode, and Demo Mode** work identically in `app.js`.
- [ ] **OpenRouter / DeepSeek / OpenAI / Groq / Ollama** provider flows remain untouched.
- [ ] **Antigravity Local App** (`local_app.py` and `/api/download-local-app` ZIP bundle) includes all new `prismbot/` static assets.
- [ ] **Prism Dot** (`state.dot.memory`, tasks, approvals) and **Animated AI Pet** (`pet.js`, `pet-agent.js`, `test-pet.cjs`) work without conflict.
- [ ] **Render Deployment** (`render.yaml` + Python stdlib `server.py`) requires zero new `pip` dependencies or mandatory environment variables.
