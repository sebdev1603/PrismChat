# PrismBot v3 Architecture & Implementation Tracker (`PRISMBOT_PLAN.md`)

## Current architecture review

Audited the development branch at `72a9c0b`. The original design and historical measurements follow this review. Treat model speeds, memory budgets and comparisons with named assistants in that design as hypotheses until measured on a specific browser and device.

| Area | Finding in this checkout | Implementation and acceptance check |
| --- | --- | --- |
| Inference boundary | After WebGPU and the settings-gated WASM path, `runChatStream` calls `streamServerOpenWeights` with grounded conversation context. The app also passes unrelated provider credentials to the PrismBot runtime. | Make local generation the only PrismBot inference path. Supply only the settings and callbacks it consumes. Capture outbound requests during success, model-load failure and cancellation. |
| Model choice and reasoning | The inference catalog uses memory and storage estimates. A device capability tier alone cannot establish quality, and a registered model can still fail to load. Mocked engines exercise tool flow without testing model judgment. | Measure compatible weights on identical held-out tasks, recording license, runtime version, bytes, browser and device. Select among successful loads. Use tool observations for arithmetic and reserve a second pass for detectable errors. |
| Context and documents | Conversation summaries retain short character slices. Retrieval scans older messages. The RAG module shares one chunk collection and rebuilds corpus statistics on indexing. Bounds apply after chunk construction. | Scope private documents to their conversation, retrieve citations with the answer, and bound ingestion before embedding. Test two chats with identically named attachments, conflicting evidence and a long file. |
| Memory and tools | Memory uses hashed features and a localStorage mirror. Semantic retrieval and durable writes need tests beyond the mocked database. Tool timeouts bound the wait for a handler and require a separate cancellation path for its underlying operation. | Exercise reopen, edits, eviction and deletion in IndexedDB. Verify that cancelled work cannot publish late results. Use static code checks only for user-supplied programs. |
| Browser integration | The HTML loads the context module twice. Node tests import modules directly and can pass despite browser bootstrap errors. Both Python launchers maintain their own asset lists. | Load the real page through each launcher. Exercise send, stop, reload and offline model reuse. Keep other chat providers on their existing entry points. |
| Training and evaluation | Training builds text from a single extracted question and answer. The benchmark shims timers, estimates tokens from text and samples the Node heap. Those figures cannot measure GPU memory or neural decoding speed. | Keep the original baseline. Separate tool-only, simulated-runtime and real-model results. Use licensed, deduplicated conversations, native chat templates and an independent evaluation split. |

**Target message flow.** The UI passes the current chat and cancellation signal to the router. Exact tools return verified results directly. For open-ended requests, the context manager assembles a bounded prompt from the user's instructions, relevant local memories and attributed document excerpts. A browser worker owns one active model. It streams generated text and can request a bounded, validated tool call. If the local model is unavailable, the UI identifies which local operations still work. Web retrieval requires the existing user opt-in.

**Verification order.** Establish the independent baseline before changing generation. Then verify the inference boundary, measure candidate models, and work through routing, reasoning, tools, memory and retrieval. Specialist accuracy, performance and mobile/offline checks follow. Record training or device measurements only when actually run. Keep each prompt's changes independently reviewable.

At the audit revision, `node test-prismbot.cjs` and `node test-pet.cjs` both passed. These are Node regression checks. Browser generation and model downloads require separate measurements.

## Original design and implementation history

> **Goal:** Transform PrismBot into a genuinely intelligent, general-purpose, browser-native AI assistant inspired by **Gemini Hydrogen 4** and **Luna 6**—prioritizing reasoning, coding, conversation understanding, accuracy, memory, tool usage, and performance without mandatory backend services or paid APIs.

---

## 1. Executive Summary & Best Realistic Approach

### Architectural Verdict: Tiered Worker-Isolated Neuro-Symbolic Browser Architecture (PrismBot v3)

| Approach | General Reasoning & Novel Coding | Accuracy on Math / CSV / Dates | Browser Footprint & Device Support | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **1. Pure Symbolic / Rule-Based JS** | Poor — hits an asymptotic ceiling on open-ended synthesis and novel code | High only for explicitly coded rules | Instant (<100 KB), universal | **Reject as primary** (retain as Tier D fast-path) |
| **2. Heavy Monolithic Browser LLM Only** | Strong | Weak on exact arithmetic, CSV stats, and dates without tool grounding | Fails on mobile/non-WebGPU; 4 GB+ download; blocks UI on main thread | **Reject** (too heavy & ungrounded) |
| **3. Tiered Worker-Isolated Neuro-Symbolic Architecture** *(Recommended)* | **Strong** — adapts model tier to GPU/CPU; `<think>` CoT + ReAct loop | **Very High** — deterministic math/CSV/JS sandbox tools verify neural outputs | **Lightweight & universal** — <60 KB core boot, lazy Workers, WebGPU + WASM fallback | **Selected Architecture** |

### Honest Capability Envelope vs. Frontier Cloud Models (Hydrogen 4 / Luna 6)
- **Where PrismBot v3 rivals frontier models:** Multi-step math/algebra, unit/date/finance calculations, deep CSV/JSON profiling & chart recommendations, sandbox-verified JS code generation, grounded file/document Q&A, persistent semantic memory, and natural multi-turn conversation.
- **Physical browser limits to respect:** Quantized `0.36B–7B` local models have smaller world-knowledge parameters and tighter context windows (`4K–8K` tokens) than 100B+ cloud models. PrismBot v3 bridges this gap via **ReAct tool verification**, **token-budgeted context management**, **hybrid semantic+BM25 RAG**, and **optional** context-aware web search—with zero mandatory backend or paid APIs.

---

## 2. Repository-Wide Weakness Audit

### 2.1 `prismbot.js` (`218,290` bytes, `4,513` lines)

| Category | Observed Weakness | Impact |
| :--- | :--- | :--- |
| **Intelligence & Reasoning** | `synthesizeGeneralAnswer` (`L3750–3761`) emits hollow template filler (`"### Thinking Through: ... Core angle / Trade-offs"`) and generic `"how to"` boilerplate on unseen queries. | User receives non-answers instead of genuine reasoning or honest capability guidance. |
| **Tool Usage & Verification** | `executeModelToolCall` (`L4229`) parses only 6 regex `<tool>` tags (`web_search`, `open_url`, `calc`, `solve`, `convert`, `save_memory`), WebGPU allows only `turn === 0` tool execution (`L4349`), and there is no schema validation or live JS execution sandbox. | Model cannot test generated code, verify CSV transforms, or self-correct runtime errors. |
| **Web Search & Accuracy** | `runWebNavigation` (`L2705`) sends raw queries without resolving follow-up pronouns (`"Who is its CEO?"`); `formatWebNavigationAnswer` (`L2750`) dumps `wikiSummary` without relevance gating. | Internet search returns off-topic Wikipedia articles or loses conversation context. |
| **Memory & Retrieval** | `prismbot_learned_facts` uses flat `localStorage` (80-item cap) with suffix-stemming lexical overlap (`scoreOverlap`) only; no semantic similarity, no conflict superseding (`Alex` → `Sam`), and no unified ranking with `dotMemory`. | Paraphrased recall fails; contradictory facts persist; 5 MB `localStorage` ceiling. |
| **Context Management** | `streamDesktopWebGpu` (`L4318`) and `streamServerOpenWeights` (`L4397`) slice raw message counts (`-12` / `-16`) without token budgeting or hierarchical summarization. | Risks silent prompt truncation and instruction forgetting in `4K–8K` small models. |
| **Architecture & Performance** | Monolithic 218 KB IIFE runs WebGPU init/decoding, 2,000-row CSV profiling, and text chunking on the main UI thread; `streamBuiltInText` (`L3785`) sleeps `8 ms` per whitespace token (~4 s artificial lag on a 250-word reply); no CPU/WASM neural fallback; `/prismbot-dataset-pack.json` is missing on disk (404 on cold load). | UI jank on large files/WebGPU, sluggish streaming, and mobile/non-WebGPU users stuck on Tier 3 rules. |

### 2.2 `app.js` (`221,946` bytes) & `index.html` (`53,573` bytes)
- **Hidden Neural Capability:** `state.settings.prismbotWebGpu` defaults to `false` (`app.js:260`) and is buried in Settings; eligible desktop users silently hit rule-based fallback with no 1-click capability prompt.
- **Missing Tier C & Cache Controls:** No Transformers.js WASM/ONNX option for non-WebGPU/mobile devices, and no IndexedDB cache size readout or "Clear Model Cache" control in `index.html`.
- **Over-Exposed `runtime` Credentials:** `app.js:2874–2890` passes `apiKey`, `accessToken`, `openaiApiKey`, and `GEMINI_API_BASE` into `PrismBot.runChatStream`, violating least-privilege isolation for an independent model.

### 2.3 `train_prismbot.py` (`252` lines)
- **Chat Template Mismatch (`L169`):** Hardcodes `<|user|>\n...\n<|assistant|>\n` instead of `tokenizer.apply_chat_template(...)`, which mismatches `DeepSeek-R1-Distill-Qwen` and `Qwen2.5`/`SmolLM2` native special tokens.
- **Lossy Truncation (`L115–117`):** Hard-slices `thought[:1200]` and `answer[:1800]`, clipping multi-step reasoning traces mid-proof.
- **Single-Turn Only (`L80–95`):** `and not q` / `and not raw_out` discards all follow-up turns from multi-turn datasets (`OpenHermes-2.5`, `glaive-function-calling-v2`).
- **Missing Pipeline Features:** No `--dataset all` blending, no `--merge` deduplication into existing packs, no validation split / `eval_loss` logging, and no automated LoRA merge or ONNX/MLC browser export.

### 2.4 `test-prismbot.cjs` (`427` lines)
- **Prompt-Overfit Assertions:** Several tests (`L358–373`) assert generic boilerplate phrases (`/Key Advantages/`, `/Clarify the target/`, `/Diving Deeper/`) rather than semantic quality.
- **Zero WebGPU Coverage:** `streamDesktopWebGpu` (and `<think>` + tool loop inside WebGPU) has 0% test coverage even with a mocked engine.
- **Missing Stress & Security Suites:** No paraphrase tests, multi-turn fact-conflict tests, malformed CSV fuzzing, latency/memory benchmarks, or sandbox escape tests.
- **Shared Mutable State:** `localStorage` and `datasetPack` mutate across tests in the same IIFE without per-suite reset.

---

## 3. Target Browser-Native Architecture (PrismBot v3)

```mermaid
flowchart TD
    UI["Main UI Thread: app.js + prismbot.js (Thin Facade)"] --> Orch["Orchestrator & Intent Router"]
    Orch --> Budget["Token-Aware Context Budget Manager"]
    Orch --> ReAct["Neuro-Symbolic ReAct Controller (Plan -> Tool/Verify -> Answer)"]

    ReAct -->|"Deterministic + JS Exec (<50ms)"| SandboxW["Tool & JS Sandbox Worker (Math, Tabular Profiler, Isolated JS Eval)"]
    ReAct -->|"Semantic + BM25 RRF"| MemoryW["Memory & RAG Worker (IndexedDB + MiniLM-L6-v2 ONNX)"]
    ReAct -->|"Tier A/B/C Local LLM"| InfW["Inference Worker (WebLLM WebGPU / Transformers.js ONNX WASM)"]

    Orch -.->|"Optional (Non-Mandatory)"| OptNet["Optional Server Proxy (/api/prismbot/search, parse-file, chat)"]
```

### Hardware-Adaptive Model Tier Matrix

| Tier | Target Device / Capability | Runtime Engine | Recommended Model(s) | Cache Footprint | Target Speed |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Tier A** | Desktop WebGPU (≥6 GB VRAM) | WebLLM (`WebWorkerMLCEngine`) | `DeepSeek-R1-Distill-Qwen-7B-q4f16_1-MLC` / `Llama-3.2-3B-Instruct-q4f16_1-MLC` | ~2.0–4.2 GB (IndexedDB) | 20–45 tok/s |
| **Tier B** | Standard Desktop WebGPU (2–4 GB VRAM) | WebLLM (`WebWorkerMLCEngine`) | `DeepSeek-R1-Distill-Qwen-1.5B-q4f16_1-MLC` (Reasoning) / `Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC` (Coding) | ~1.0 GB (IndexedDB) | 25–60 tok/s |
| **Tier C** | Universal Fallback (Mobile / No WebGPU / Low RAM) | Transformers.js v3 (`ONNX Runtime Web`, WebGPU or WASM) | `SmolLM2-360M-Instruct` (`q4`, ~150 MB) / `Qwen2.5-0.5B-Instruct` (`q4`, ~300 MB) | ~150–300 MB (IndexedDB) | 6–15 tok/s (WASM) |
| **Tier D** | Zero-Download Instant Core (Always Ready) | Symbolic + Verified Local Engine (Worker) | Deterministic Math/Algebra/Units/Dates, Tabular Profiler, Chart Reasoner, Curated KB | 0 MB (~45 KB gzipped) | <50 ms |

### Proposed Modular Layout
- `prismbot.js` — Thin backward-compatible facade preserving all 14 `window.PrismBot` exports (<25 KB).
- `prismbot/intent-router.js` — Task classification, hardware probe, and tier selection.
- `prismbot/context-manager.js` — Token budgeter, hierarchical rolling summary, and least-privilege runtime adapter.
- `prismbot/symbolic-tools.js` — Deterministic math/algebra/units/dates, tabular profiler, chart reasoner, text/code utilities.
- `prismbot/react-controller.js` — Multi-step ReAct loop, schema validator, and self-correction retries.
- `prismbot/workers/inference-worker.js` — `WebWorkerMLCEngine` + Transformers.js v3 ONNX pipeline.
- `prismbot/workers/memory-worker.js` — IndexedDB (`prismbot_db`), BM25 + lazy `all-MiniLM-L6-v2` (`q8`) embeddings + RRF.
- `prismbot/workers/sandbox-worker.js` — Zero-DOM, `1500 ms` timeout-bounded JS execution & verification sandbox.

*(All new static modules must be added to `LOCAL_BUNDLE_FILES` and `PrismChatHandler.send_head` in `server.py` and `local_app.py`.)*

---

## 4. Architectural Decisions (ADRs)

- **ADR-1 — Tiered Client-Side Neural Runtime:** Probe `navigator.gpu`, `navigator.deviceMemory`, and pointer type to select Tier A/B (WebLLM), Tier C (Transformers.js ONNX), or Tier D (Instant Core). Zero mandatory backend or paid APIs.
- **ADR-2 — Strict Web Worker Isolation:** Offload LLM inference, ONNX embeddings, large CSV profiling, and JS execution to dedicated Web Workers so main-thread tasks stay `<16 ms`.
- **ADR-3 — Neuro-Symbolic ReAct Loop:** Bounded 3-step `Plan → Tool/Verify → Answer` loop with structured schema validation and 1-retry error recovery so small models delegate math, CSV stats, and code checks to deterministic tools.
- **ADR-4 — Sandboxed JS Execution Worker:** Strip `fetch`, `XMLHttpRequest`, `WebSocket`, `importScripts`, and `indexedDB`; enforce a `1500 ms` hard `worker.terminate()` watchdog to verify generated JS code and transforms safely.
- **ADR-5 — IndexedDB Semantic Memory + Hybrid RRF:** Migrate `prismbot_learned_facts` to IndexedDB (`prismbot_db`) with typed records (`fact`, `preference`, `episode`, `doc_chunk`), superseding conflicting facts and fusing BM25 + optional `all-MiniLM-L6-v2` (`q8`, ~23 MB) via Reciprocal Rank Fusion.
- **ADR-6 — Token-Aware Context Window Manager:** Allocate explicit token budgets (System 15%, Retrieved Memory/Files 25%, Rolling Summary 15%, Recent Verbatim Turns 30%, Generation Headroom 15%) instead of raw `slice(-12)` message counts.
- **ADR-7 — Zero-Mandatory-Backend & Preservation:** Keep Gemini API Key, Google OAuth, Guest, Demo, OpenRouter/OpenAI, Antigravity Local App, Prism Dot, Animated Pet, and Render deployment 100% intact; trim unrelated credentials from `app.js`'s `PrismBot` runtime payload.
- **ADR-8 — Offline Dataset & Training Pipeline Alignment:** Upgrade `train_prismbot.py` to use `tokenizer.apply_chat_template(...)`, preserve multi-turn conversations, remove lossy `1200/1800`-char truncation, add validation splits, and support `--dataset all` + `--merge` for `prismbot-dataset-pack.json`.

---

## 5. Phased Implementation Tracker

### Phase 0 — Modularization & Evaluation Baseline
- [ ] Split `prismbot.js` internals into `prismbot/` modules while preserving all 14 `window.PrismBot` exports.
- [ ] Trim `app.js:2874` `runtime` object so `PrismBot` does not receive unrelated Gemini/OpenAI credentials.
- [x] Update `server.py` and `local_app.py` static allowlists and `LOCAL_BUNDLE_FILES`.
- [ ] Create `eval/prismbot-eval.cjs` (60+ task benchmark) and isolate `localStorage`/state between test cases in `test-prismbot.cjs`.
- **Exit Criteria:** `node test-prismbot.cjs` and `node test-pet.cjs` pass 100%; baseline scorecard recorded.

### Phase 1 — Context-Aware Search, Honest Fallbacks & Curated Knowledge Pack
- [x] Add `buildContextualSearchQuery(userText, history)` for pronoun resolution (`it`, `its`, `they`, `that`, `he`, `she`).
- [ ] Add relevance-score gating in `formatWebNavigationAnswer` and `server.py` (`run_prismbot_search`) to reject off-topic Wikipedia summaries.
- [x] Replace `"Thinking Through: ... Core angle"` filler in `synthesizeGeneralAnswer` with concise, honest guidance; replace artificial `8 ms` per-token delay with `requestAnimationFrame`/batched streaming.
- [ ] Ship curated `prismbot-dataset-pack.json` in repo root and upgrade `train_prismbot.py` (chat templates, multi-turn, `--dataset all`, `--merge`, eval split).
- **Exit Criteria:** Zero hollow `"Thinking Through"` outputs; contextual search tests pass; zero 404s on `/prismbot-dataset-pack.json`.

### Phase 2 — Worker-Isolated Neural Runtime (WebGPU + WASM Fallback)
- [x] Implement `probeHardwareCapabilities()` and Tier A/B/C/D auto-routing.
- [ ] Move WebLLM to `inference-worker.js` (`WebWorkerMLCEngine`) with `<think>` stream parsing.
- [ ] Add Tier C Transformers.js v3 (`SmolLM2-360M-Instruct` / `Qwen2.5-0.5B-Instruct` `q4`) ONNX pipeline in `inference-worker.js`.
- [ ] Add capability-aware WebGPU/WASM prompt & IndexedDB cache management UI in `index.html` / `app.js`; add mocked WebGPU Worker tests to `test-prismbot.cjs`.
- **Exit Criteria:** Main-thread frame time <16 ms during streaming; abort cancels worker within 200 ms; WebGPU + WASM suites pass.

### Phase 3 — Agentic ReAct Loop, Structured Tool Protocol & JS Sandbox Verifier
- [ ] Upgrade `<tool>` parser to validate structured JSON/XML calls (`calc`, `solve`, `convert`, `csv_query`, `run_js`, `web_search`, `open_url`, `save_memory`) across up to 3 ReAct turns.
- [ ] Implement `sandbox-worker.js` (stripped network/DOM/storage globals, `1500 ms` watchdog).
- [ ] Add 1-retry self-correction loop when `run_js` catches a syntax/runtime error or failed assertion.
- **Exit Criteria:** Sandbox blocks all escape attempts and kills `while(true) {}` in ≤1500 ms; coding pass rate improves ≥10% with 1 retry.

### Phase 4 — IndexedDB Semantic Memory & Hybrid RAG
- [ ] Implement `memory-worker.js` with `prismbot_db` IndexedDB schema and auto-migration from `prismbot_learned_facts`.
- [ ] Add BM25 + lazy-loaded `all-MiniLM-L6-v2` (`q8`) RRF fusion unified with `runtime.dotMemory`, including conflict superseding.
- [ ] Implement `context-manager.js` token-budgeted prompt assembly + hierarchical rolling summaries.
- **Exit Criteria:** Memory Recall Precision@3 ≥88% on paraphrased queries; 20-turn dialogs stay within token budget with ≥90% coreference accuracy.

### Phase 5 — Reasoning, Coding & Conversational Polish
- [ ] Add task-adaptive system prompts (coding partner, data analyst, tutor, concise) honoring `prismbotTraining`.
- [x] Support coding-specialist routing (`Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC`) on WebGPU.
- [ ] Add post-generation grounding checks (verify cited URLs exist in `webData.sources` and CSV numbers match `profileTabularData`).
- **Exit Criteria:** Grounded faithfulness ≥95% on CSV/web QA; zero fabricated source URLs.

### Phase 6 — Performance Tuning, Progressive UX & Release Hardening
- [ ] Enforce <60 KB gzipped initial core boot payload via lazy-loaded workers/packs.
- [ ] Run 20-turn + 10,000-row CSV soak tests and repeated `load`/`unload` VRAM cleanup checks.
- [ ] Verify Render (`render.yaml`) and `/api/download-local-app` ZIP packaging include all modules.
- **Exit Criteria:** All targets in Sections 6–8 pass.

---

## 6. Measurable Performance, Memory & Intelligence Targets

### Latency & Throughput

| Metric | Current Baseline | PrismBot v3 Target | Measurement Method |
| :--- | :--- | :--- | :--- |
| **Core JS Boot Payload** | 218 KB raw (`prismbot.js`) | **<60 KB gzipped** (lazy workers) | File size + gzip check |
| **Main-Thread Long Tasks** | Unbounded (WebGPU + 2K CSV) | **<16 ms** (zero UI frame drops) | Chrome `PerformanceObserver` |
| **Tier D Instant Response** | ~50 ms + `8 ms/tok` artificial lag | **<50 ms** (batched streaming) | `eval/prismbot-eval.cjs` |
| **Tier B WebGPU Warm TTFT** | Main-thread dependent | **<1.2 s** | Worker prompt → 1st token |
| **Tier B WebGPU Throughput** | Hardware-dependent | **≥25 tokens/sec** (desktop GPU) | Tokens / generation time |
| **Tier C WASM Warm TTFT** | Not supported | **<3.5 s** | Worker prompt → 1st token |
| **Tier C WASM Throughput** | Not supported | **≥6 tokens/sec** (CPU) | Tokens / generation time |
| **5,000-Row CSV Profiling** | Main-thread synchronous | **<40 ms** inside Worker | `sandbox-worker` benchmark |

### Memory & Resource Budgets

| Resource | Current Baseline | PrismBot v3 Target |
| :--- | :--- | :--- |
| **Core Idle RAM (Tier D)** | ~15 MB | **<25 MB** |
| **Tier C WASM Peak RAM** | N/A | **<550 MB** |
| **Tier B WebGPU Peak VRAM** | ~1.0–1.8 GB | **<1.8 GB** |
| **Tier A WebGPU Peak VRAM** | ~4.0+ GB | **<4.8 GB** |
| **Embedding Index RAM (1K items)** | N/A | **<60 MB** |
| **Model Unload Cleanup** | Manual `unload()` | **≥90% GPU buffer release** |

### Intelligence & Accuracy (`eval/prismbot-eval.cjs`)

| Benchmark Suite | Current Baseline | PrismBot v3 Target |
| :--- | :--- | :--- |
| **Math, Algebra, Units, Dates & Logic** (30 tasks) | High on covered patterns | **≥98%** (tool-verified) |
| **CSV / JSON Profiling & Chart Recommendation** (20 tasks) | High on covered patterns | **≥95%** |
| **Coding Generation (HumanEval-lite 25 tasks, Tier B)** | Pattern recipes only | **≥70% pass@1** (**≥80%** with 1 sandbox retry) |
| **Multi-Turn Coreference & Fact Updates** (20-turn dialogs) | Weak beyond 1 turn | **≥90%** |
| **Memory Recall Precision@3** (paraphrased queries) | Lexical overlap only | **≥88%** (Hybrid BM25 + MiniLM RRF) |
| **Grounded Faithfulness** (no fabricated stats/URLs) | Partial | **≥95%** |
| **Zero-Regression Gate** (`test-prismbot.cjs` + `test-pet.cjs`) | 100% pass | **100% pass** |

---

## 7. Testing, Evaluation & Security Requirements

1. **Isolated Unit & Module Tests:** Test each extracted module (`symbolic-tools`, `context-manager`, `react-controller`, `createThinkTagParser`, RRF scorer) with fresh `localStorage`/state per test.
2. **Contract & Regression Tests:** `node --check` on all JS files, `node test-prismbot.cjs` (including mocked `streamDesktopWebGpu` + `<think>` + tool loop), and `node test-pet.cjs`.
3. **Evaluation Harness (`eval/prismbot-eval.cjs`):** 60+ task suite outputting a JSON scorecard (`pass_rate`, `avg_latency_ms`, `faithfulness`) tracked across phases.
4. **Browser Matrix E2E Tests:** Desktop Chrome/Edge (WebGPU), Firefox/Safari or WebGPU-disabled (Tier C WASM), mobile viewport (`isDesktopWebGpuEligible() === false`), and offline mode after cache warm.
5. **Security & Sandbox Tests:** Verify `sandbox-worker.js` blocks `fetch`, `importScripts`, `localStorage`, `document`, and `window`, terminates `while(true) {}` in ≤1500 ms, and prevents XSS in rendered replies.
6. **Performance & Memory Soak Tests:** 20-turn conversation + 10,000-row CSV profiling + repeated `load`/`unload` cycles with zero main-thread tasks >16 ms.

---

## 8. Preservation & Compatibility Checklist

- [ ] **Gemini API Key, Google OAuth, Guest Mode, and Demo Mode** work identically in `app.js`.
- [ ] **OpenRouter / DeepSeek / OpenAI / Groq / Ollama** provider flows remain untouched.
- [ ] **Antigravity Local App** (`local_app.py` and `/api/download-local-app` ZIP) serves all new `prismbot/` modules.
- [x] **Prism Dot** (`state.dot.memory`, tasks, approvals) and **Animated AI Pet** (`pet.js`, `pet-agent.js`, `test-pet.cjs`) remain unaffected.
- [ ] **Render Deployment** (`render.yaml` + Python stdlib `server.py`) requires zero new `pip` packages or mandatory env vars.

---

## 9. Verified Progress Log

- **Adaptive Inference Engine (`prismbot-inference.js`)**: Implemented `MODEL_CATALOG` (0.36B–4B quantized WebGPU & WASM ONNX models), `detectDeviceCapabilities()` (no arbitrary mobile/viewport exclusions), `buildFallbackChain()`, `selectBestModel()`, lazy WebLLM/Transformers.js loaders, cache helpers, and `runAdaptiveInference()` with graceful fallback recovery. Wired into `prismbot.js`, `index.html`, `app.js` (default `'auto'`), `server.py`, and `local_app.py`.
- **Context-Aware Task Router (`prismbot-router.js`)**: Implemented 7-intent classification (`casual`, `factual`, `reasoning`, `mathematics`, `coding`, `creative`, `document_analysis`), complexity estimation (`trivial`–`high`), multi-turn anaphoric/elliptical context inheritance, and strategy/tool routing (`skipModel` when deterministic tools satisfy the query, `needsWebSearch` gating to avoid wasted searches on casual/math queries, and task-specific model tier/temperature selection). Wired into `prismbot.js`, `index.html`, `server.py`, and `local_app.py`.
- **Adaptive Reasoning Engine (`prismbot-reasoning.js`)**: Implemented `THINKING_MODES` (`fast`, `balanced`, `deep`), `computeReasoningBudget()` (scaling turns/tokens/decomposition/verification by task complexity while keeping simple queries fast), `decomposeProblem()`, `sanitizePublicAnswer()` (stripping `<think>`/`<tool>` traces from user-facing replies), and `verifyAnswer()` (deterministic checks for leaked tags, unclosed code fences, fabricated URLs, and tool contradictions, triggering at most 1 targeted revision turn only when needed). Wired into `prismbot.js`, `index.html`, `app.js`, `server.py`, and `local_app.py`.
- **Structured Tool-Calling Architecture (`prismbot-tools.js`)**: Implemented `TOOL_SCHEMAS` (7 validated tools: `calc`, `solve`, `convert`, `data_analyze`, `save_memory`, `web_search`, `open_url`), `parseToolCalls()` (`<tool_call>` JSON + legacy `<tool>` XML), `validateToolCall()` (type/range checks, math sandbox injection blocking, SSRF/private URL blocking, prompt-injection memory blocking), `executeToolWorkflow()` (dependent `{{id.result}}` resolution, `maxCallsPerTurn`/`maxTotalCalls`, per-tool timeouts, `signal.aborted` cancellation), `sanitizeUntrustedToolOutput()`, and `detectFabricatedToolOutput()`. Wired into `prismbot.js`, `prismbot-reasoning.js`, `index.html`, `server.py`, and `local_app.py`.
- **On-Device IndexedDB Semantic Memory (`prismbot-memory.js`)**: Implemented `prismbot_memory_db` IndexedDB storage (`localOnly: true`, auto-migration from `prismbot_learned_facts`), 128-dim lightweight semantic embeddings (`computeEmbedding`, `cosineSimilarity`), duplicate detection, single-slot conflict superseding, priority/pin/recency scoring, and context-budgeted retrieval (`retrieveRelevant` with `topK`, `maxChars`, `minScore`). Wired into `prismbot.js`, `index.html` & `app.js` (inspect, search/filter, add, pin, inline edit, delete UI), `server.py`, `local_app.py`, and `eval/prismbot-benchmark.cjs`.
- **Multi-Turn Context Manager (`prismbot-context.js`)**: Implemented incremental conversation state (`chat.prismbotContextState`), O(delta) dynamic summarisation (`updateIncrementalSummary`), standing instruction retention & superseding (`extractActiveInstructions`), explicit correction detection (`detectCorrection`), anaphoric reference resolution (`resolveContextualReferences`), intent-shift detection (`detectIntentShift`), and relevant older-message retrieval (`retrieveRelevantHistory`). Wired into `prismbot.js`, `index.html`, `server.py`, `local_app.py`, and `eval/prismbot-benchmark.cjs`.
- **Hybrid Browser RAG (`prismbot-rag.js`)**: Implemented chunked indexing (`chunkSize=480`, `overlap=80`, `maxChunks=600`), hybrid semantic + BM25 keyword retrieval with Reciprocal Rank Fusion (`retrieve()` with `topK` and `maxChars` budgets), opt-in downloadable knowledge packs (`loadKnowledgePackFromUrl()`, `unloadKnowledgePack()`), source provenance tracking, cross-source conflict detection (`detectConflicts()`), uncertainty communication (`assessUncertainty()`), and optional-only internet integration. Wired into `prismbot.js`, `index.html`, `server.py`, `local_app.py`, and `eval/prismbot-benchmark.cjs`.
- **Syntax & Unit Tests**:
  - `node --check prismbot-rag.js`, `node --check prismbot-context.js`, `node --check prismbot-memory.js`, `node --check prismbot-tools.js`, `node --check prismbot-reasoning.js`, `node --check prismbot-router.js`, `node --check prismbot-inference.js`, `node --check prismbot.js`, `node --check app.js`, `node --check eval/prismbot-benchmark.cjs`: passed.
  - `node test-prismbot.cjs`: passed (`All PrismBot 2.0 tests passed!`, all 51 test suites passing).
  - `node test-pet.cjs`: passed (`Pet identity, variety and lazy animation checks passed.`).
- **Benchmark Comparison (`node eval/prismbot-benchmark.cjs --compare eval/baseline-results.json`, full modular stack loaded)**:
  - Baseline (`eval/baseline-results.json`): `31/50 (62%)`, avg compute `0.53 ms`, unshimmed streaming `1911.8 ms`, hollow filler `13`.
  - Current: `25/50 (50%)`, avg compute `0.46 ms` (`-0.07 ms`), peak heap `9.46 MB`, unshimmed streaming `9.1 ms` for 273 chars (`7486.8 tok/s`), hollow filler `0`, `Contextual Understanding` `4/5 (80%)`, `Memory` `5/6 (83.3%)`. Open-ended knowledge/coding categories drop when no live neural model is loaded because scripted template fallbacks were intentionally removed.
