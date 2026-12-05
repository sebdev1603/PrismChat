# Lightweight browser models

The WebGPU comparison uses a fresh Chromium profile, WebLLM 0.2.80, a 1,024-token context and identical greedy decoding settings. Six short questions check ordering, arithmetic, code comprehension, factual recall and instruction following. Scoring checks the requested answer format. This sample cannot establish general coding proficiency or creative writing quality.

| Candidate | Format | Weight bytes | License of upstream weights |
| --- | --- | ---: | --- |
| Qwen2.5 0.5B Instruct | MLC q4f32_1 | 277,996,288 | Apache-2.0 |
| Qwen2.5 1.5B Instruct | MLC q4f32_1 | 868,547,584 | Apache-2.0 |
| Qwen3 4B | MLC q4f16_1 | 2,262,920,192 | Apache-2.0 |
| Qwen2.5 0.5B Instruct | Transformers.js ONNX q4 | 786,156,820 | Apache-2.0 |

Weight sizes sum the published shard or ONNX file lengths. Tokenizers, runtime code, cache overhead and GPU allocations are additional. Registry VRAM is a publisher estimate. Browser storage usage is an origin-level estimate and can be padded for privacy.

On the Windows test machine, the installed display adapter was an AMD Radeon RX 6600 XT. During the first model download the seven processes associated with the isolated Brave profile had a summed working set of 607.9 MiB. That single sample includes browser overhead and may count shared pages more than once. It does not measure peak GPU memory.

The SmolLM3 authors also evaluated competing checkpoints on harder questions. In their non-thinking comparison, Qwen3 4B scored 24.9 on LiveCodeBench v4 and 44.4 on GPQA Diamond. SmolLM3 3B scored 15.2 and 35.7 respectively. These published scores motivated including Qwen3 in the browser test. They apply to the authors' evaluation configuration. [Evaluation settings and results](https://huggingface.co/HuggingFaceTB/SmolLM3-3B/blob/0a27da171a4ef1e26230ac2b43c9dbf037957625/README.md)

The three MLC model repositories identify the WebLLM-compatible builds. [0.5B manifest](https://huggingface.co/mlc-ai/Qwen2.5-0.5B-Instruct-q4f32_1-MLC/tree/8e6ec5f417c7d0e1414703ef619b8a24686e3ab0) · [1.5B manifest](https://huggingface.co/mlc-ai/Qwen2.5-1.5B-Instruct-q4f32_1-MLC/tree/a822ee410075710c9673005eafa017b90136b85d) · [4B manifest](https://huggingface.co/mlc-ai/Qwen3-4B-q4f16_1-MLC/tree/a5c9fab855e3ccbdfed2e7e69683d75f30332161)

The ONNX conversion publishes a q4 graph for Transformers.js. Its graph alone exceeds the previous catalog estimate of 380 MB. [ONNX artifacts](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct/tree/22942cb7d7ba4cc81bb4673549ca4d4614469b5e/onnx)

Qwen identifies the license on each original model card. [0.5B](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) · [1.5B](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct) · [4B](https://huggingface.co/Qwen/Qwen3-4B)

Run `node eval/run-browser-models.mjs "<Chromium executable>"` from the repository root. The runner opens an isolated temporary profile, prints its location and records the browser, adapter, per-question output, decode rate and model load failures in `eval/browser-model-results.json`. A finished run with failed models is still a compatibility result. The runner keeps its temporary profile so the cached weights can be inspected.

## Measured WebGPU smoke test (`eval/browser-model-results.json`)

- **Browser & runtime:** `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36` (Brave headless) with `WebLLM 0.2.80`.
- **Adapter reporting:** `navigator.gpu.requestAdapter()` succeeded and ran WebGPU inference, while `adapter.info` (`results.gpu`) reported `null` in headless Brave; the host display adapter is AMD Radeon RX 6600 XT.
- **Decoding settings:** `context_window_size: 1024`, `temperature: 0`, `max_tokens: 64`, `seed: 17` (`extra_body: { enable_thinking: false }` for `Qwen3-4B-q4f16_1-MLC`).
- **Cache reuse note:** An earlier benchmark run stalled after caching `0.5B`, `1.5B`, and most of `4B` in the isolated profile (`prismbot-models-H3dq2U`). The completed run reused that profile on `127.0.0.1:64705`, so `loadMs` and `cacheGrowthBytes` below reflect warm cache loads for `0.5B` and `1.5B` (`0` added bytes) and partial-cache + remaining shard download (`372,602,112` bytes added) for `4B` rather than cold network downloads from an empty profile.
- **Memory measurement method:** `registryVramMB` values are WebLLM publisher estimates from `prebuiltAppConfig.model_list`; `cacheGrowthBytes` comes from `navigator.storage.estimate()`; and the `607.9 MiB` Brave working-set sample above was summed across OS processes during initial download. Neither metric directly measures peak GPU VRAM allocation.

### Model performance summary

| Model ID | Runtime & Quant | Strict Pass | Format / Verbosity Failures | Wrong Answers | Load Time (`loadMs`) | First-Token Latency avg (min–max) | Decode Speed avg (min–max) | Weight Bytes / `cacheGrowthBytes` | Registry VRAM Est. |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `Qwen2.5-0.5B-Instruct-q4f32_1-MLC` | WebLLM 0.2.80 (`q4f32_1`) | 1 / 6 | 1 (Q2 truncated at 64 tok) | 4 | 4,519 ms (warm cache) | 80.7 ms (64.1–130.8 ms) | 30.14 tok/s (23.53–33.96) | 277,996,288 / 0 B | 1,060.20 MB |
| `Qwen2.5-1.5B-Instruct-q4f32_1-MLC` | WebLLM 0.2.80 (`q4f32_1`) | 2 / 6 | 2 (Q2 truncated; Q6 sentence with `copper`) | 2 | 7,415 ms (warm cache) | 162.0 ms (148.7–210.8 ms) | 27.47 tok/s (24.27–29.28) | 868,547,584 / 0 B | 1,888.97 MB |
| `Qwen3-4B-q4f16_1-MLC` | WebLLM 0.2.80 (`q4f16_1`) | 2 / 6 | 1 (Q2 truncated at 64 tok) | 3 | 242,374 ms (partial cache + 372.6 MB) | 346.7 ms (308.1–442.4 ms) | 16.66 tok/s (14.03–19.46) | 2,262,920,192 / 372,602,112 B | 3,431.59 MB |

### Identical-question comparison

| # | Category | Prompt (abbreviated) | `Qwen2.5-0.5B` | `Qwen2.5-1.5B` | `Qwen3-4B` (`enable_thinking: false`) |
| --- | --- | --- | --- | --- | --- |
| 1 | reasoning | Amber after Violet, before Green; last? (only color) | `Blue` (wrong) | `Green` (pass) | `Green.` (pass) |
| 2 | reasoning | 6 cards = 18 coins; 27 coins = ? (one integer) | Verbose LaTeX derivation truncated at 63 tok (format/verbosity) | Verbose LaTeX derivation truncated at 63 tok (format/verbosity) | Verbose LaTeX derivation truncated at 59 tok (format/verbosity) |
| 3 | coding | `print(sum(range(2, 10, 3)))` (only value) | `19` (wrong; expected `15`) | `24` (wrong; expected `15`) | `7` (wrong; expected `15`) |
| 4 | coding | JS `typeof null` (just the word) | `"object"` (pass) | `object` (pass) | `null` (wrong) |
| 5 | knowledge | Element atomic number 26 (only name) | `Platinum` (wrong) | `Sodium` (wrong) | `Iron.` (pass) |
| 6 | instructions | Middle word: `thistle copper maple` | `maple` (wrong) | `The middle word in the sequence "thistle copper maple" is "copper".` (strict-format fail; right answer) | `maple` (wrong) |

### Load failures and untested configurations

- **WebLLM load failures:** None among the three tested MLC models; all three loaded on WebGPU and produced non-empty outputs on all 6 prompts.
- **Untested runtime:** The `Qwen2.5-0.5B-Instruct` Transformers.js ONNX `q4` candidate (`786,156,820` weight bytes) was not executed by `eval/browser-models.mjs` in this WebLLM pass and remains unmeasured for WASM/ONNX latency, memory, and accuracy.
- **Unmeasured cold-load timings:** Because `0.5B` and `1.5B` ran from the reused cache, true cold-network download times on a clean profile were not captured for those two models in `browser-model-results.json`.

### Evidence-backed device-tier recommendations

Treat these six short questions strictly as a smoke test; they do not establish general coding proficiency, multi-turn instruction adherence, or creative writing quality.

1. **Do not rely on unassisted small local models for exact arithmetic or code execution traces:** All three models failed Q2 (`max_tokens: 64` consumed by unrequested step-by-step derivation) and Q3 (`0/3` on `sum(range(2, 10, 3))`). Keep deterministic tools (`calc`, math/data tools) as the primary path for exact calculations.
2. **Standard desktop WebGPU (2–4 GB VRAM tier):** Evidence supports **`Qwen2.5-1.5B-Instruct-q4f32_1-MLC`** as the default in this tier. On the smoke test it matched or exceeded `0.5B` and `4B` semantically (3/6 semantic, 2/6 strict) while running ~1.65x faster than `4B` (27.47 vs. 16.66 tok/s), with less than half the first-token latency (162.0 vs. 346.7 ms) and ~55% of `4B`'s estimated VRAM (1,888.97 vs. 3,431.59 MB).
3. **Constrained WebGPU (~1–2 GB VRAM tier):** **`Qwen2.5-0.5B-Instruct-q4f32_1-MLC`** loaded and decoded fastest (30.14 tok/s, 80.7 ms TTFT, 278.0 MB weights), but scored 1/6 with 4 wrong answers. Use it only when `1.5B` exceeds available VRAM/storage, paired with deterministic tool routing.
4. **High-VRAM WebGPU (>4 GB) and CPU/WASM fallback:** Insufficient evidence from this smoke test to recommend `Qwen3-4B-q4f16_1-MLC` (2/6 at 16.66 tok/s in non-thinking mode, missed `typeof null` and middle-word) as a default over `1.5B` without broader multi-turn/coding evaluation, and WASM ONNX (`Qwen2.5-0.5B-Instruct` ONNX `q4`) still needs live browser measurement.
