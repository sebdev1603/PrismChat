# Low-Resource, Offline Reload & Device Coverage Report

## 1. Low-Resource & Capability-Based Selection (Node Regression Tests)

Verified in `test-prismbot.cjs` (Tests 21–24, 94–95):
- **Constrained storage (`availableStorageMB: 300`, WebGPU + f16 present):** Skips heavy WebGPU weights and selects the lightest compatible model (`onnx-community/SmolLM2-360M-Instruct`).
- **Unavailable GPU + low RAM (`hasWebGpu: false`, `deviceMemoryGB: 1`, `availableStorageMB: 600`):** Selects `wasm-lite` (`onnx-community/SmolLM2-360M-Instruct`).
- **Memory pressure / OOM recovery:** `runAdaptiveInference` recovers onto compatible `wasm` fallback when WebGPU throws `Out of device memory`, and `unload()` releases the active pipeline (`loaded: false`).

## 2. Real Browser Offline Reload Test (Headless Brave)

- **Browser & device:** Headless Brave (`HeadlessChrome/158.0.0.0`, Windows x64, AMD Radeon RX 6600 XT) on `http://127.0.0.1:64705/` with cached profile `prismbot-models-H3dq2U`.
- **Cached artifacts before reload:** `CacheStorage` keys `["webllm/config", "webllm/wasm", "webllm/model"]` + HTTP-cached pinned runtime `https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.80/lib/index.js` (`prismbot-inference.js` updated from unpinned `esm.run`).
- **Procedure:**
  1. Warmed `Qwen2.5-1.5B-Instruct-q4f32_1-MLC` online (`onlineWarm`: `{ ok: true, reply: "READY" }`).
  2. Enabled CDP `Fetch.enable` failing all requests to external origins (`InternetDisconnected`), then executed `Page.reload({ ignoreCache: false })`.
  3. Reloaded `Qwen2.5-1.5B-Instruct-q4f32_1-MLC` and generated a new completion.
- **Measured result:** `offlineAfterReload`: `{ ok: true, reply: "READY" }`, `blockedExternalCount: 0`. Runtime ESM, tokenizer/config, WASM runtime, and quantized weights all survived normal page reload offline and generated a fresh response.
- **Limitation:** Because the WebLLM ES module is imported from `cdn.jsdelivr.net` without a local bundle or Service Worker precache, a hard cache-bypass reload (`ignoreCache: true`) while offline would not load the external CDN script.

## 3. Mobile Viewport Emulation vs. Physical Devices

- **Tested (Desktop Emulation):** Headless Brave with CDP `Emulation.setDeviceMetricsOverride({ width: 390, height: 844, deviceScaleFactor: 2, mobile: true })` against `python server.py`:
  - `window.innerWidth`: `390`
  - `#prismbot-webgpu-group` visible (`groupVisible: true`, no mobile UA exclusion)
  - Capability probe summary: `"Runtimes: WebGPU (f16) + WASM · 2047 MB free · Est. download: ~1.00 GB (Qwen2.5-1.5B-Instruct-q4f16_1-MLC)"`
  - Sent `19 * 21` through the mobile UI → rendered `399` with `0` page errors and `0` console errors.
- **Untested:** Physical iOS Safari, physical Android Chrome, Firefox, and desktop Safari were **not** tested in this environment (desktop Brave mobile emulation only).
