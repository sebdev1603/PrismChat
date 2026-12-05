(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.PrismBotInference = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  const MODEL_CATALOG = [
    {
      id: 'Qwen3-4B-q4f16_1-MLC',
      name: 'Qwen 3 4B (WebGPU)',
      backend: 'webgpu',
      tier: 'high',
      paramsB: 4.0,
      requiresF16: true,
      minMemoryGB: 8,
      minStorageMB: 2800,
      downloadMB: 2263,
      license: 'Apache-2.0',
      strengths: ['reasoning', 'general', 'coding'],
    },
    {
      id: 'Llama-3.2-3B-Instruct-q4f16_1-MLC',
      name: 'Llama 3.2 3B Instruct (WebGPU)',
      backend: 'webgpu',
      tier: 'high',
      paramsB: 3.2,
      requiresF16: true,
      minMemoryGB: 8,
      minStorageMB: 2400,
      downloadMB: 1850,
      license: 'Llama-3.2',
      strengths: ['general', 'instruction'],
    },
    {
      id: 'Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC',
      name: 'Qwen 2.5 Coder 1.5B (WebGPU)',
      backend: 'webgpu',
      tier: 'mid',
      paramsB: 1.5,
      requiresF16: true,
      minMemoryGB: 4,
      minStorageMB: 1500,
      downloadMB: 1000,
      license: 'Apache-2.0',
      strengths: ['coding'],
    },
    {
      id: 'DeepSeek-R1-Distill-Qwen-1.5B-q4f16_1-MLC',
      name: 'DeepSeek-R1 Distill Qwen 1.5B (WebGPU)',
      backend: 'webgpu',
      tier: 'mid',
      paramsB: 1.5,
      requiresF16: true,
      minMemoryGB: 4,
      minStorageMB: 1500,
      downloadMB: 1050,
      license: 'MIT',
      strengths: ['reasoning', 'math'],
    },
    {
      id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
      name: 'Qwen 2.5 1.5B Instruct (WebGPU)',
      backend: 'webgpu',
      tier: 'mid',
      paramsB: 1.5,
      requiresF16: true,
      minMemoryGB: 4,
      minStorageMB: 1500,
      downloadMB: 1000,
      license: 'Apache-2.0',
      strengths: ['general', 'coding', 'reasoning'],
    },
    {
      id: 'Qwen2.5-0.5B-Instruct-q4f32_1-MLC',
      name: 'Qwen 2.5 0.5B Instruct (WebGPU Lite)',
      backend: 'webgpu',
      tier: 'lite',
      paramsB: 0.5,
      requiresF16: false,
      minMemoryGB: 2,
      minStorageMB: 700,
      downloadMB: 278,
      license: 'Apache-2.0',
      strengths: ['general', 'fast'],
    },
    {
      id: 'onnx-community/Qwen2.5-0.5B-Instruct',
      name: 'Qwen 2.5 0.5B Instruct (ONNX q4)',
      backend: 'wasm',
      tier: 'wasm',
      paramsB: 0.5,
      requiresF16: false,
      minMemoryGB: 2,
      minStorageMB: 900,
      downloadMB: 786,
      dtype: 'q4',
      license: 'Apache-2.0',
      strengths: ['general', 'coding'],
    },
    {
      id: 'onnx-community/SmolLM2-360M-Instruct',
      name: 'SmolLM2 360M Instruct (ONNX q4)',
      backend: 'wasm',
      tier: 'wasm-lite',
      paramsB: 0.36,
      requiresF16: false,
      minMemoryGB: 1,
      minStorageMB: 500,
      downloadMB: 260,
      dtype: 'q4',
      license: 'Apache-2.0',
      strengths: ['fast', 'general'],
    },
  ];

  const TIER_RANK = {
    high: 4,
    mid: 3,
    lite: 2,
    wasm: 1,
    'wasm-lite': 0,
  };

  let activeWebLlmEngine = null;
  let activeWebLlmModelId = '';
  let activeTransformersPipe = null;
  let activeTransformersModelId = '';
  let pendingWebLlmLoad = null;
  let pendingTransformersLoad = null;

  function raceAbort(promise, signal) {
    if (!signal) return promise.then((value) => ({ aborted: false, value }));
    if (signal.aborted) return Promise.resolve({ aborted: true, value: null });
    return new Promise((resolve, reject) => {
      const onAbort = () => resolve({ aborted: true, value: null });
      if (typeof signal.addEventListener === 'function') {
        signal.addEventListener('abort', onAbort, { once: true });
      }
      Promise.resolve(promise).then(
        (value) => {
          if (typeof signal.removeEventListener === 'function') {
            signal.removeEventListener('abort', onAbort);
          }
          resolve({ aborted: Boolean(signal.aborted), value });
        },
        (err) => {
          if (typeof signal.removeEventListener === 'function') {
            signal.removeEventListener('abort', onAbort);
          }
          if (signal.aborted) resolve({ aborted: true, value: null });
          else reject(err);
        }
      );
    });
  }

  function getModelInfo(modelId) {
    return MODEL_CATALOG.find((m) => m.id === modelId) || null;
  }

  let currentStatus = {
    loading: false,
    loaded: false,
    progress: 0,
    text: '',
    modelId: '',
    backend: '',
  };

  function emitStatus(patch, onProgress) {
    currentStatus = { ...currentStatus, ...patch };
    if (typeof onProgress === 'function') {
      try {
        onProgress({ ...currentStatus });
      } catch {}
    }
    if (root && typeof root.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      try {
        root.dispatchEvent(new CustomEvent('prismbot:webgpu-progress', { detail: { ...currentStatus } }));
      } catch {}
    }
  }

  function getStatus() {
    return { ...currentStatus };
  }

  /**
   * Probes actual hardware and browser capabilities without arbitrary mobile/viewport exclusions.
   * Accepts an optional `env` override for deterministic testing.
   */
  async function detectDeviceCapabilities(env) {
    const nav = env && 'navigator' in env ? env.navigator : (typeof navigator !== 'undefined' ? navigator : null);
    const hasWasm = env && typeof env.hasWasm === 'boolean'
      ? env.hasWasm
      : typeof WebAssembly === 'object';

    const deviceMemoryGB = Number(nav?.deviceMemory) > 0 ? Number(nav.deviceMemory) : 4;
    const cpuCores = Number(nav?.hardwareConcurrency) > 0 ? Number(nav.hardwareConcurrency) : 4;

    let availableStorageMB = 4096;
    let storageQuotaMB = 0;
    let storageUsageMB = 0;
    let storageEstimated = false;
    try {
      if (nav?.storage && typeof nav.storage.estimate === 'function') {
        const est = await nav.storage.estimate();
        const quota = Number(est?.quota || 0);
        const usage = Number(est?.usage || 0);
        if (quota > 0) {
          storageQuotaMB = Math.floor(quota / (1024 * 1024));
          storageUsageMB = Math.floor(usage / (1024 * 1024));
          availableStorageMB = Math.max(0, Math.floor((quota - usage) / (1024 * 1024)));
          storageEstimated = true;
        }
      }
    } catch {}

    let hasWebGpu = false;
    let hasF16 = false;
    let maxBufferSizeMB = 0;
    let adapterInfo = null;

    try {
      if (nav?.gpu && typeof nav.gpu.requestAdapter === 'function') {
        const adapter = await nav.gpu.requestAdapter();
        if (adapter) {
          hasWebGpu = true;
          hasF16 = Boolean(adapter.features && typeof adapter.features.has === 'function' && adapter.features.has('shader-f16'));
          const maxBuf = Number(adapter.limits?.maxStorageBufferBindingSize || adapter.limits?.maxBufferSize || 0);
          maxBufferSizeMB = maxBuf > 0 ? Math.floor(maxBuf / (1024 * 1024)) : 256;
          adapterInfo = adapter?.info?.description || adapter?.info?.architecture || null;
        }
      }
    } catch {
      hasWebGpu = false;
      hasF16 = false;
    }

    let tier = 'none';
    if (hasWebGpu) {
      if (hasF16 && deviceMemoryGB >= 8 && availableStorageMB >= 2400) {
        tier = 'high';
      } else if (hasF16 && deviceMemoryGB >= 4 && availableStorageMB >= 1500) {
        tier = 'mid';
      } else {
        tier = 'lite';
      }
    } else if (hasWasm) {
      if (deviceMemoryGB >= 2 && availableStorageMB >= 900) {
        tier = 'wasm';
      } else {
        tier = 'wasm-lite';
      }
    }

    const supportedRuntimes = [...(hasWebGpu ? ['webgpu'] : []), ...(hasWasm ? ['wasm'] : [])];
    const recommendedBackend = hasWebGpu ? 'webgpu' : (hasWasm ? 'wasm' : 'none');

    return {
      hasWebGpu,
      hasF16,
      maxBufferSizeMB,
      adapterInfo,
      deviceMemoryGB,
      cpuCores,
      availableStorageMB,
      storageQuotaMB,
      storageUsageMB,
      storageEstimated,
      hasWasm,
      supportedRuntimes,
      tier,
      recommendedBackend,
    };
  }

  function isModelSupportedByCapabilities(model, caps, allowWasm = true) {
    if (!model || !caps) return false;
    if (model.backend === 'webgpu') {
      if (!caps.hasWebGpu) return false;
      if (model.requiresF16 && !caps.hasF16) return false;
    } else if (model.backend === 'wasm') {
      if (!allowWasm || !caps.hasWasm) return false;
    } else {
      return false;
    }
    if ((caps.deviceMemoryGB || 0) < (model.minMemoryGB || 0)) return false;
    if ((caps.availableStorageMB || 0) < (model.minStorageMB || 0)) return false;
    return true;
  }

  function scoreModelForTask(model, taskType) {
    const strengths = model.strengths || [];
    if (taskType === 'coding') {
      if (model.id.includes('Coder')) return 3;
      if (strengths.includes('coding')) return 2;
      return 0;
    }
    if (taskType === 'reasoning') {
      if (model.id.includes('DeepSeek-R1') || model.id.includes('Qwen3')) return 3;
      if (strengths.includes('reasoning') || strengths.includes('math')) return 2;
      return 0;
    }
    if (strengths.includes('general')) return 2;
    return 1;
  }

  /**
   * Builds an ordered fallback chain from strongest compatible model to lightest.
   */
  function buildFallbackChain(capabilities, options = {}) {
    const caps = capabilities || {};
    const taskType = options.taskType || 'general';
    const allowWasm = options.allowWasm !== false;
    const preferredModel = options.preferredModel;

    let candidates = MODEL_CATALOG.filter((m) => isModelSupportedByCapabilities(m, caps, allowWasm));

    // If strict storage/memory checks filtered out all WASM models on a WASM-capable device,
    // keep the lightest WASM model as a last-resort candidate.
    if (candidates.length === 0 && allowWasm && caps.hasWasm) {
      const lightest = MODEL_CATALOG.find((m) => m.id === 'onnx-community/SmolLM2-360M-Instruct');
      if (lightest) candidates = [lightest];
    }

    candidates.sort((a, b) => {
      if (a.backend !== b.backend) return a.backend === 'webgpu' ? -1 : 1;
      const tierDiff = (TIER_RANK[b.tier] ?? 0) - (TIER_RANK[a.tier] ?? 0);
      if (tierDiff !== 0) return tierDiff;
      const taskDiff = scoreModelForTask(b, taskType) - scoreModelForTask(a, taskType);
      if (taskDiff !== 0) return taskDiff;
      return (b.paramsB || 0) - (a.paramsB || 0);
    });

    if (preferredModel && preferredModel !== 'auto') {
      const match = MODEL_CATALOG.find((m) => m.id === preferredModel);
      if (match) {
        const backendOk = match.backend === 'webgpu' ? Boolean(caps.hasWebGpu) : (allowWasm && Boolean(caps.hasWasm));
        if (backendOk) {
          candidates = [match, ...candidates.filter((m) => m.id !== match.id)];
        }
      } else if (caps.hasWebGpu) {
        const customModel = {
          id: preferredModel,
          name: preferredModel,
          backend: 'webgpu',
          tier: 'custom',
          paramsB: 1.5,
          requiresF16: false,
          minMemoryGB: 2,
          minStorageMB: 500,
          downloadMB: 1000,
          license: 'custom',
          strengths: ['general'],
        };
        candidates = [customModel, ...candidates];
      }
    }

    return candidates;
  }

  function selectBestModel(capabilities, options = {}) {
    const chain = buildFallbackChain(capabilities, options);
    return chain.length > 0 ? chain[0] : null;
  }

  async function getCachedModelIds() {
    const found = new Set();
    try {
      if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
        const keys = await caches.keys();
        for (const k of keys) {
          if (/webllm|mlc|transformers|onnx/i.test(k)) found.add(k);
        }
      }
    } catch {}
    try {
      if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
        const dbs = await indexedDB.databases();
        for (const db of dbs || []) {
          if (db?.name && /webllm|mlc|transformers|onnx/i.test(db.name)) {
            found.add(db.name);
          }
        }
      }
    } catch {}
    return Array.from(found);
  }

  async function clearModelCache(modelId) {
    let cleared = false;
    try {
      if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
        const keys = await caches.keys();
        for (const k of keys) {
          const matchesTarget = modelId ? k.includes(modelId) : /webllm|mlc|transformers|onnx/i.test(k);
          if (matchesTarget) {
            await caches.delete(k);
            cleared = true;
          }
        }
      }
    } catch {}
    return cleared;
  }

  async function unload() {
    try {
      if (activeWebLlmEngine && typeof activeWebLlmEngine.unload === 'function') {
        await activeWebLlmEngine.unload();
      }
    } catch {}
    try {
      if (activeTransformersPipe && typeof activeTransformersPipe.dispose === 'function') {
        await activeTransformersPipe.dispose();
      }
    } catch {}
    activeWebLlmEngine = null;
    activeWebLlmModelId = '';
    activeTransformersPipe = null;
    activeTransformersModelId = '';
    emitStatus({ loading: false, loaded: false, progress: 0, text: 'Unloaded', modelId: '', backend: '' });
  }

  async function loadWebLlmEngine(modelId, { onProgress, loaders, signal } = {}) {
    if (signal?.aborted) return null;
    if (activeWebLlmEngine && activeWebLlmModelId === modelId) {
      return activeWebLlmEngine;
    }

    if (pendingWebLlmLoad && pendingWebLlmLoad.modelId === modelId) {
      pendingWebLlmLoad.waiters += 1;
      try {
        const res = await raceAbort(pendingWebLlmLoad.promise, signal);
        return res.aborted ? null : res.value;
      } finally {
        if (pendingWebLlmLoad) pendingWebLlmLoad.waiters -= 1;
      }
    }

    if (pendingWebLlmLoad && pendingWebLlmLoad.modelId !== modelId) {
      const waitOther = await raceAbort(pendingWebLlmLoad.promise.catch(() => null), signal);
      if (waitOther.aborted || signal?.aborted) return null;
    }

    if (activeTransformersPipe) {
      try {
        if (typeof activeTransformersPipe.dispose === 'function') await activeTransformersPipe.dispose();
      } catch {}
      activeTransformersPipe = null;
      activeTransformersModelId = '';
    }

    if (activeWebLlmEngine && activeWebLlmModelId !== modelId) {
      try {
        if (typeof activeWebLlmEngine.unload === 'function') {
          await activeWebLlmEngine.unload();
        }
      } catch {}
      activeWebLlmEngine = null;
      activeWebLlmModelId = '';
    }

    emitStatus({ loading: true, loaded: false, progress: 0, text: `Loading ${modelId}...`, modelId, backend: 'webgpu' }, onProgress);

    const loadState = { modelId, waiters: 1, promise: null };
    loadState.promise = (async () => {
      const webllm = loaders?.importWebLlm
        ? await loaders.importWebLlm()
        : await import('https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.80/lib/index.js');

      if (loadState.waiters <= 0) return null;

      const engine = await webllm.CreateMLCEngine(modelId, {
        initProgressCallback: (report) => {
          const pct = Math.round((report?.progress || 0) * 100);
          emitStatus(
            {
              loading: pct < 100,
              loaded: pct >= 100,
              progress: pct,
              text: report?.text || `${pct}%`,
              modelId,
              backend: 'webgpu',
            },
            onProgress
          );
        },
      });

      if (loadState.waiters <= 0) {
        try {
          if (engine && typeof engine.unload === 'function') await engine.unload();
        } catch {}
        return null;
      }

      activeWebLlmEngine = engine;
      activeWebLlmModelId = modelId;
      emitStatus({ loading: false, loaded: true, progress: 100, text: `Ready (${modelId})`, modelId, backend: 'webgpu' }, onProgress);
      return engine;
    })().finally(() => {
      if (pendingWebLlmLoad === loadState) {
        pendingWebLlmLoad = null;
      }
    });

    pendingWebLlmLoad = loadState;
    try {
      const res = await raceAbort(loadState.promise, signal);
      return res.aborted ? null : res.value;
    } finally {
      loadState.waiters -= 1;
    }
  }

  async function loadTransformersPipeline(modelId, { dtype = 'q4', device = 'wasm', loaders, signal, onProgress } = {}) {
    if (signal?.aborted) return null;
    if (activeTransformersPipe && activeTransformersModelId === modelId) {
      return activeTransformersPipe;
    }

    if (pendingTransformersLoad && pendingTransformersLoad.modelId === modelId) {
      pendingTransformersLoad.waiters += 1;
      try {
        const res = await raceAbort(pendingTransformersLoad.promise, signal);
        return res.aborted ? null : res.value;
      } finally {
        if (pendingTransformersLoad) pendingTransformersLoad.waiters -= 1;
      }
    }

    if (pendingTransformersLoad && pendingTransformersLoad.modelId !== modelId) {
      const waitOther = await raceAbort(pendingTransformersLoad.promise.catch(() => null), signal);
      if (waitOther.aborted || signal?.aborted) return null;
    }

    if (activeWebLlmEngine) {
      try {
        if (typeof activeWebLlmEngine.unload === 'function') await activeWebLlmEngine.unload();
      } catch {}
      activeWebLlmEngine = null;
      activeWebLlmModelId = '';
    }

    if (activeTransformersPipe && activeTransformersModelId !== modelId) {
      try {
        if (typeof activeTransformersPipe.dispose === 'function') await activeTransformersPipe.dispose();
      } catch {}
      activeTransformersPipe = null;
      activeTransformersModelId = '';
    }

    emitStatus({ loading: true, loaded: false, progress: 0, text: `Loading ${modelId} (ONNX)...`, modelId, backend: 'wasm' }, onProgress);

    const loadState = { modelId, waiters: 1, promise: null };
    loadState.promise = (async () => {
      const transformers = loaders?.importTransformers
        ? await loaders.importTransformers()
        : await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3');

      if (loadState.waiters <= 0) return null;

      const pipe = await transformers.pipeline('text-generation', modelId, { dtype, device });
      if (loadState.waiters <= 0) {
        try {
          if (pipe && typeof pipe.dispose === 'function') await pipe.dispose();
        } catch {}
        return null;
      }

      activeTransformersPipe = pipe;
      activeTransformersModelId = modelId;
      emitStatus({ loading: false, loaded: true, progress: 100, text: `Ready (${modelId})`, modelId, backend: 'wasm' }, onProgress);
      return pipe;
    })().finally(() => {
      if (pendingTransformersLoad === loadState) {
        pendingTransformersLoad = null;
      }
    });

    pendingTransformersLoad = loadState;
    try {
      const res = await raceAbort(loadState.promise, signal);
      return res.aborted ? null : res.value;
    } finally {
      loadState.waiters -= 1;
    }
  }

  async function runWebLlmCompletion(engine, { messages, temperature = 0.6, signal, onToken }) {
    let text = '';
    const chunks = await engine.chat.completions.create({
      messages,
      temperature,
      stream: true,
    });
    for await (const chunk of chunks) {
      if (signal?.aborted) break;
      const delta = chunk?.choices?.[0]?.delta?.content || '';
      if (delta) {
        text += delta;
        if (typeof onToken === 'function') onToken(delta);
      }
    }
    return text;
  }

  /**
   * Executes adaptive inference with lazy loading and graceful fallback recovery.
   */
  async function runAdaptiveInference({
    messages,
    signal,
    temperature = 0.6,
    capabilities,
    preferredModel = 'auto',
    taskType = 'general',
    allowWasm = true,
    injectedEngine = null,
    loaders = null,
    onProgress = null,
    onToken = null,
    onStatus = null,
  } = {}) {
    const errors = [];

    if (signal?.aborted) {
      return { ok: false, aborted: true, errors };
    }

    if (injectedEngine) {
      try {
        const text = await runWebLlmCompletion(injectedEngine, { messages, temperature, signal, onToken });
        if (signal?.aborted) return { ok: false, aborted: true, errors };
        if (!text.trim()) {
          errors.push({ modelId: preferredModel || 'injected', error: 'Empty model output' });
          return { ok: false, aborted: false, errors };
        }
        return {
          ok: true,
          aborted: false,
          backend: 'webgpu',
          model: { id: preferredModel || 'injected', backend: 'webgpu', tier: 'custom' },
          text,
          errors,
        };
      } catch (err) {
        errors.push({ modelId: preferredModel || 'injected', error: err?.message || String(err) });
        return { ok: false, aborted: false, errors };
      }
    }

    const caps = capabilities || (await detectDeviceCapabilities());
    const chain = buildFallbackChain(caps, { preferredModel, taskType, allowWasm });

    for (const candidate of chain) {
      if (signal?.aborted) {
        return { ok: false, aborted: true, errors };
      }
      if (typeof onStatus === 'function') {
        try {
          onStatus(`Trying ${candidate.id} (${candidate.backend})...`, candidate);
        } catch {}
      }

      try {
        if (candidate.backend === 'webgpu') {
          const engine = await loadWebLlmEngine(candidate.id, { onProgress, loaders, signal });
          if (signal?.aborted) return { ok: false, aborted: true, errors };
          if (!engine) throw new Error('WebLLM engine initialization returned null');

          const text = await runWebLlmCompletion(engine, { messages, temperature, signal, onToken });
          if (signal?.aborted) return { ok: false, aborted: true, errors };
          if (!text.trim()) throw new Error('Empty model output');

          return {
            ok: true,
            aborted: false,
            backend: 'webgpu',
            model: candidate,
            text,
            errors,
          };
        }

        if (candidate.backend === 'wasm') {
          const pipe = await loadTransformersPipeline(candidate.id, {
            dtype: candidate.dtype || 'q4',
            device: caps.hasWebGpu ? 'webgpu' : 'wasm',
            loaders,
            signal,
            onProgress,
          });
          if (signal?.aborted) return { ok: false, aborted: true, errors };
          if (!pipe) throw new Error('Transformers pipeline initialization returned null');

          const out = await pipe(messages, { max_new_tokens: 384, temperature });
          if (signal?.aborted) return { ok: false, aborted: true, errors };
          const generated = out?.[0]?.generated_text;
          const reply = Array.isArray(generated)
            ? generated[generated.length - 1]?.content || ''
            : String(generated || '');
          if (!reply.trim()) throw new Error('Empty ONNX model output');

          if (typeof onToken === 'function') onToken(reply.trim());
          return {
            ok: true,
            aborted: false,
            backend: 'wasm',
            model: candidate,
            text: reply.trim(),
            errors,
          };
        }
      } catch (err) {
        if (signal?.aborted) {
          return { ok: false, aborted: true, errors };
        }
        errors.push({ modelId: candidate.id, backend: candidate.backend, error: err?.message || String(err) });
        if (candidate.backend === 'webgpu') {
          activeWebLlmEngine = null;
          activeWebLlmModelId = '';
        } else if (candidate.backend === 'wasm') {
          activeTransformersPipe = null;
          activeTransformersModelId = '';
        }
        emitStatus(
          {
            loading: false,
            loaded: false,
            progress: 0,
            text: `${candidate.id} failed (${err?.message || 'error'}), trying fallback...`,
            modelId: candidate.id,
            backend: candidate.backend,
          },
          onProgress
        );
      }
    }

    return { ok: false, aborted: false, errors };
  }

  return {
    MODEL_CATALOG,
    getModelInfo,
    detectDeviceCapabilities,
    buildFallbackChain,
    selectBestModel,
    getCachedModelIds,
    clearModelCache,
    loadWebLlmEngine,
    loadTransformersPipeline,
    runAdaptiveInference,
    getStatus,
    unload,
  };
});
