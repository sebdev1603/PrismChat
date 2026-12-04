// Run on localhost. Each model sees the same prompts, decoded greedily.
const candidates = [
  'Qwen2.5-0.5B-Instruct-q4f32_1-MLC',
  'Qwen2.5-1.5B-Instruct-q4f32_1-MLC',
  'Qwen3-4B-q4f16_1-MLC',
];
const questions = [
  ['reasoning', 'Amber arrives after Violet but before Green. Which arrives last? Reply with only its color.', /^green[.!]?$/i],
  ['reasoning', 'A pack of six cards costs 18 coins. How many cards can 27 coins buy at the same unit price? Answer with one integer.', /^9[.]?$/],
  ['coding', 'Give only the value printed by Python: print(sum(range(2, 10, 3)))', /^15[.]?$/],
  ['coding', 'In JavaScript what does typeof null return? Reply with just the resulting word.', /^["\x27]?object["\x27]?[.]?$/i],
  ['knowledge', 'Which element has atomic number 26? Return only its full English name.', /^iron[.!]?$/i],
  ['instructions', 'Output only the middle word in this sequence: thistle copper maple.', /^copper[.!]?$/i],
];

const report = document.querySelector('#report');
const button = document.querySelector('#run');
const results = { browser: navigator.userAgent, runtime: 'WebLLM 0.2.80', models: [] };
function show(status) {
  report.textContent = JSON.stringify({ status, ...results }, null, 2);
}
async function run() {
  button.disabled = true;
  try {
    const adapter = await navigator.gpu?.requestAdapter();
    results.gpu = adapter?.info?.description || adapter?.info?.architecture || null;
    if (!adapter) throw Error('No WebGPU adapter');
    const { CreateMLCEngine, prebuiltAppConfig } = await import('https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.80/lib/index.js');
    for (const model of candidates) {
      const row = { model, tasks: [] };
      results.models.push(row);
      let engine;
      try {
        const entry = prebuiltAppConfig.model_list.find(item => item.model_id === model);
        if (!entry) throw Error('Model absent from pinned runtime registry');
        row.registryVramMB = entry.vram_required_MB ?? null;
        const before = (await navigator.storage.estimate()).usage;
        const start = performance.now();
        engine = await CreateMLCEngine(model, {
          initProgressCallback: progress => show(progress.text),
        }, { context_window_size: 1024 });
        row.loadMs = Math.round(performance.now() - start);
        row.cacheGrowthBytes = (await navigator.storage.estimate()).usage - before;
        for (const [category, prompt, expected] of questions) {
          show(model + ' / ' + category);
          const answer = await engine.chat.completions.create({
            messages: [{ role: 'user', content: prompt }],
            temperature: 0, max_tokens: 64, seed: 17,
            ...(model.startsWith('Qwen3') ? { extra_body: { enable_thinking: false } } : {}),
          });
          const output = (answer.choices[0].message.content || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
          row.tasks.push({ category, prompt, output, pass: expected.test(output),
            tokens: answer.usage?.completion_tokens, decodeTokensPerSec: answer.usage?.extra?.decode_tokens_per_s ?? null,
            firstTokenSeconds: answer.usage?.extra?.time_to_first_token_s ?? null });
        }
      } catch (error) {
        row.error = String(error);
      } finally {
        if (engine) await engine.unload();
      }
    }
  } catch (error) {
    results.error = String(error);
  } finally {
    show('finished');
    document.title = 'Benchmark finished';
  }
}
button.onclick = run;
if (location.search === '?run') run();
