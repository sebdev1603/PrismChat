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
