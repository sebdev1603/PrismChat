# PrismBot Performance & Streaming Profile

## 1. Local Pipeline Optimization (Node Micro-Benchmark)

Measured in Node v24.22.3 (`perf-micro.cjs`, `performance.now()`) over 20 consecutive turns with a 200-message conversation history and 260 indexed RAG chunks (`doc-0.txt`..`doc-19.txt`):

| Workload | Before | After | Delta | Change Applied |
| --- | ---: | ---: | ---: | --- |
| Context assembly (200 msgs × 20 turns) | 189.05 ms | 17.32 ms | -171.73 ms (-90.8%) | `WeakMap` per-message embedding cache in `prismbot-context.js` (`retrieveRelevantHistory`) |
| RAG retrieval (260 chunks × 20 queries) | 16.08 ms | 12.24 ms | -3.84 ms (-23.9%) | Per-scope chunk + DF cache in `prismbot-rag.js` (`scopeStatsCache`, cleared on index mutation) |

## 2. Real Browser Streaming, Stop Latency & Main-Thread Profile

Measured in headless Brave (`HeadlessChrome/158.0.0.0`, AMD Radeon RX 6600 XT) with `Qwen2.5-1.5B-Instruct-q4f32_1-MLC` (`WebLLM 0.2.80`, cached in `prismbot-models-H3dq2U`, `context_window_size: 1024`, `temperature: 0`, `seed: 17`):

| Metric | Measured Value | Notes |
| --- | ---: | --- |
| Cold load (from Prompt 4 uncached/partial) | 242,374 ms (4B partial cache) | Initial download depends on network bandwidth (~278 MB for 0.5B, ~869 MB for 1.5B, ~2.26 GB for 4B) |
| Warm load (`1.5B` cached) | 8,501 ms | `CreateMLCEngine` from browser CacheStorage |
| First visible token (`firstVisibleMs`) | 218 ms | Prompt → first streamed non-empty delta |
| Decode speed (`decodeTokensPerSec`) | 25.69 tok/s | 75 completion tokens in 3,150 ms |
| Genuine streaming granularity | 75 chunks / 75 tokens | 1 chunk per token emitted incrementally |
| Stop latency (`interruptGenerate` mid-stream) | <1 ms (`0 ms` rounded) | Halted at chunk 3 (`8` chars) with zero trailing chunks |
| Main-thread long tasks (`PerformanceObserver`) | 4 tasks (max 219 ms; 64, 219, 68, 67 ms) | Measured across load + 2 generations + unload |

## 3. Concurrency, Cancellation & Known Bottlenecks

- **Single active model:** `prismbot-inference.js` uses single-flight load deduplication (`pendingWebLlmLoad` / `pendingTransformersLoad`) and unloads any active WebLLM engine or Transformers pipeline before switching models.
- **Late-chunk protection:** `prismbot.js` hooks `signal.addEventListener('abort', ...)` directly to `activeEngine.interruptGenerate()` and drops any late callback deltas once `signal.aborted` is true.
- **Remaining main-thread limitation:** `CreateMLCEngine` executes shader/runtime setup on the page thread (`4` long tasks, peak `219 ms` during warm init/prefill). Moving WebLLM into `CreateWebWorkerMLCEngine` (a dedicated Web Worker) would eliminate those remaining main-thread stalls.
