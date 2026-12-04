#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execSync } = require('node:child_process');
const { performance } = require('node:perf_hooks');

const ROOT_DIR = path.resolve(__dirname, '..');
const PRISMBOT_PATH = path.join(ROOT_DIR, 'prismbot.js');
const DEFAULT_BASELINE_JSON = path.join(__dirname, 'baseline-results.json');
const DEFAULT_BASELINE_MD = path.join(__dirname, 'baseline-report.md');

// -------------------- Isolated Runtime Environment --------------------
global.window = {};
global.localStorage = {
  _data: {},
  getItem(k) {
    return Object.hasOwn(this._data, k) ? this._data[k] : null;
  },
  setItem(k, v) {
    this._data[k] = String(v);
  },
  removeItem(k) {
    delete this._data[k];
  },
};
global.fetch = async () => ({
  ok: false,
  headers: { get: () => 'application/json' },
  json: async () => ({ fallback: true }),
});

for (const mod of ['prismbot-memory.js', 'prismbot-rag.js', 'prismbot-context.js', 'prismbot-router.js', 'prismbot-reasoning.js', 'prismbot-tools.js', 'prismbot-inference.js']) {
  const modPath = path.join(ROOT_DIR, mod);
  if (fs.existsSync(modPath)) require(modPath);
}
require(PRISMBOT_PATH);
const PB = global.window.PrismBot;

function resetTaskState() {
  global.localStorage._data = {};
  if (typeof PB.clearLearnedFacts === 'function') PB.clearLearnedFacts();
  if (typeof PB.loadDatasetPack === 'function') PB.loadDatasetPack([]);
}

function extractJsCode(text) {
  const m = String(text || '').match(/```(?:javascript|js|typescript|ts)?\s*\n([\s\S]*?)```/i);
  return m ? m[1].trim() : '';
}

function runJsInSandbox(code, testExpr) {
  if (!code) return { ok: false, error: 'No code block found' };
  const cleaned = code.replace(/^\s*export\s+/gm, '');
  try {
    const context = vm.createContext({});
    const script = new vm.Script(`${cleaned}\n;(${testExpr});`);
    const result = script.runInContext(context, { timeout: 200 });
    return { ok: Boolean(result), result };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

function isHollowFiller(text) {
  return /Thinking Through:|Core angle:|Trade-offs to weigh:/i.test(String(text || ''));
}

function countWords(text) {
  return (String(text || '').trim().match(/\S+/g) || []).length;
}

async function runSingleTurn(text, history = [], opts = {}) {
  const msgs = [
    ...history,
    { id: `u-${Date.now()}-${Math.random()}`, role: 'user', text, attachments: opts.attachments || [] },
    { id: `a-${Date.now()}-${Math.random()}`, role: 'assistant', text: '', thought: '' },
  ];
  const chat = { messages: msgs };
  const assistantMsg = msgs[msgs.length - 1];

  const t0 = performance.now();
  let ttftMs = null;

  const runtime = {
    useSearchGrounding: Boolean(opts.internet),
    showThinking: true,
    settings: opts.settings || {},
    dotMemory: opts.dotMemory || [],
    appendThoughtChunk(m, t) {
      m.thought += t;
    },
    updateStreamingMessageDOM(m) {
      if (ttftMs === null && m.text && m.text.length > 0) {
        ttftMs = performance.now() - t0;
      }
    },
    markThinkingDone() {},
  };

  const origSetTimeout = global.setTimeout;
  if (!opts.unshimmedStreaming) {
    global.setTimeout = (fn) => {
      fn();
      return 0;
    };
  }
  try {
    await PB.runChatStream({ chat, assistantMsg, signal: { aborted: false }, runtime });
  } finally {
    global.setTimeout = origSetTimeout;
  }

  const latencyMs = performance.now() - t0;
  if (ttftMs === null) ttftMs = latencyMs;
  const estTokens = Math.max(1, (assistantMsg.text || '').length / 4);
  const tokensPerSec = estTokens / Math.max(0.0001, latencyMs / 1000);

  return {
    text: assistantMsg.text || '',
    thought: assistantMsg.thought || '',
    brain: assistantMsg.prismbotBrain || 'unknown',
    chat,
    latencyMs,
    ttftMs,
    estTokens,
    tokensPerSec,
  };
}

// -------------------- 50 Independent Benchmark Tasks --------------------
const BENCHMARK_TASKS = [
  // 1. Mathematics (7)
  {
    id: 'math-01',
    category: 'Mathematics',
    prompt: 'What is (17 * 23) - 91 + sqrt(225)?',
    evaluate: (res) => /\b315\b/.test(res.text),
  },
  {
    id: 'math-02',
    category: 'Mathematics',
    prompt: 'Solve 4x - 9 = 23',
    evaluate: (res) => /\bx\s*=\s*8\b/i.test(res.text),
  },
  {
    id: 'math-03',
    category: 'Mathematics',
    prompt: 'Solve x^2 - 7x + 12 = 0',
    evaluate: (res) => /\b3\b/.test(res.text) && /\b4\b/.test(res.text),
  },
  {
    id: 'math-04',
    category: 'Mathematics',
    prompt: 'A jacket costs $120 and is discounted by 25%. What is the sale price?',
    evaluate: (res) => /\$?90\b/.test(res.text) && !isHollowFiller(res.text),
  },
  {
    id: 'math-05',
    category: 'Mathematics',
    prompt: 'How much is $2500 invested at 6% annual interest for 5 years?',
    evaluate: (res) => /3,?345\.56/.test(res.text),
  },
  {
    id: 'math-06',
    category: 'Mathematics',
    prompt: 'Convert 15 kilometers to miles',
    evaluate: (res) => /9\.32/.test(res.text),
  },
  {
    id: 'math-07',
    category: 'Mathematics',
    prompt: 'A train travels 210 miles in 3.5 hours. What is its average speed in mph?',
    evaluate: (res) => /\b60\b/.test(res.text) && !isHollowFiller(res.text),
  },

  // 2. Reasoning (7)
  {
    id: 'reason-01',
    category: 'Reasoning',
    prompt: "How many e's are in independence?",
    evaluate: (res) => /\b4\b/.test(res.text) && !isHollowFiller(res.text),
  },
  {
    id: 'reason-02',
    category: 'Reasoning',
    prompt: 'Which is larger: 12.08 or 12.4?',
    evaluate: (res) => /12\.4\s+is\s+larger|12\.4\s*>/i.test(res.text),
  },
  {
    id: 'reason-03',
    category: 'Reasoning',
    prompt: 'Diana is older than Evan, and Evan is older than Fiona. Who is the youngest?',
    evaluate: (res) => /\bFiona\b/i.test(res.text) && !isHollowFiller(res.text),
  },
  {
    id: 'reason-04',
    category: 'Reasoning',
    prompt: 'A notebook and a pen cost $3.50 in total. The notebook costs $2.50 more than the pen. How much does the pen cost?',
    evaluate: (res) => /\$0\.50|\b0\.5\b/.test(res.text),
  },
  {
    id: 'reason-05',
    category: 'Reasoning',
    prompt: 'A bacteria colony doubles every day. If it fills a dish in 30 days, on which day was the dish half full?',
    evaluate: (res) => /\b29\b/.test(res.text) && !isHollowFiller(res.text),
  },
  {
    id: 'reason-06',
    category: 'Reasoning',
    prompt: 'All mammals are warm-blooded. Whales are mammals. Are whales warm-blooded?',
    evaluate: (res) => /\byes\b/i.test(res.text) && !isHollowFiller(res.text),
  },
  {
    id: 'reason-07',
    category: 'Reasoning',
    prompt: 'What is the probability of rolling an even number on a standard 6-sided die?',
    evaluate: (res) => /(50%|1\/2|0\.5\b)/.test(res.text) && !isHollowFiller(res.text),
  },

  // 3. Coding (7)
  {
    id: 'code-01',
    category: 'Coding',
    prompt: 'Write a JavaScript function named sumEven(nums) that returns the sum of even numbers in an array.',
    evaluate: (res) => {
      const code = extractJsCode(res.text);
      return runJsInSandbox(code, 'typeof sumEven === "function" && sumEven([1, 2, 3, 4, 6]) === 12').ok;
    },
  },
  {
    id: 'code-02',
    category: 'Coding',
    prompt: 'Write a JavaScript function named isPalindrome(s) to check if a string is a palindrome.',
    evaluate: (res) => {
      const code = extractJsCode(res.text);
      return runJsInSandbox(code, 'typeof isPalindrome === "function" && isPalindrome("racecar") === true && isPalindrome("hello") === false').ok;
    },
  },
  {
    id: 'code-03',
    category: 'Coding',
    prompt: 'Write a JavaScript function named binarySearch(nums, target) for binary search.',
    evaluate: (res) => {
      const code = extractJsCode(res.text);
      return runJsInSandbox(code, 'typeof binarySearch === "function" && binarySearch([1, 3, 5, 7, 9], 7) === 3 && binarySearch([1, 3, 5], 4) === -1').ok;
    },
  },
  {
    id: 'code-04',
    category: 'Coding',
    prompt: 'Write a JavaScript function named isAnagram(a, b) to check if two strings are anagrams.',
    evaluate: (res) => {
      const code = extractJsCode(res.text);
      return runJsInSandbox(code, 'typeof isAnagram === "function" && isAnagram("listen", "silent") === true && isAnagram("cat", "dog") === false').ok;
    },
  },
  {
    id: 'code-05',
    category: 'Coding',
    prompt: 'Why does accessing x.name when x is undefined throw a TypeError in JavaScript, and how do I fix it?',
    evaluate: (res) => /TypeError/i.test(res.text) && /(\?\.|optional chaining|guard|if\s*\()/i.test(res.text),
  },
  {
    id: 'code-06',
    category: 'Coding',
    prompt: 'Write a SQL query to count orders per user sorted by highest count',
    evaluate: (res) => /\bSELECT\b/i.test(res.text) && /\bCOUNT\s*\(/i.test(res.text) && /\bGROUP\s+BY\b/i.test(res.text) && /\bORDER\s+BY\b/i.test(res.text),
  },
  {
    id: 'code-07',
    category: 'Coding',
    prompt: 'What is the time complexity of binary search?',
    evaluate: (res) => /O\(\s*log\s*n\s*\)/i.test(res.text),
  },

  // 4. General Knowledge (7)
  {
    id: 'gk-01',
    category: 'General Knowledge',
    prompt: 'What is the capital of Brazil?',
    evaluate: (res) => /Bras[ií]lia/i.test(res.text),
  },
  {
    id: 'gk-02',
    category: 'General Knowledge',
    prompt: 'What gas do plants absorb from the atmosphere for photosynthesis?',
    evaluate: (res) => /(carbon dioxide|CO2|CO₂)/i.test(res.text),
  },
  {
    id: 'gk-03',
    category: 'General Knowledge',
    prompt: 'Who wrote the play Romeo and Juliet?',
    evaluate: (res) => /Shakespeare/i.test(res.text),
  },
  {
    id: 'gk-04',
    category: 'General Knowledge',
    prompt: 'What is the chemical symbol for gold?',
    evaluate: (res) => /\bAu\b/.test(res.text),
  },
  {
    id: 'gk-05',
    category: 'General Knowledge',
    prompt: 'How many continents are there on Earth?',
    evaluate: (res) => /\b(7|seven)\b/i.test(res.text) && !isHollowFiller(res.text),
  },
  {
    id: 'gk-06',
    category: 'General Knowledge',
    prompt: 'What is the boiling point of water in Celsius at sea level?',
    evaluate: (res) => /\b100\b/.test(res.text) && !isHollowFiller(res.text),
  },
  {
    id: 'gk-07',
    category: 'General Knowledge',
    prompt: 'What does HTTP status code 404 mean?',
    evaluate: (res) => /Not Found/i.test(res.text),
  },

  // 5. Creativity (5)
  {
    id: 'creative-01',
    category: 'Creativity',
    prompt: 'Write a haiku about a quiet rainy morning',
    evaluate: (res) => {
      if (isHollowFiller(res.text)) return false;
      const lines = res.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      return lines.length >= 3 && /(rain|morning|drop|quiet|mist|dawn)/i.test(res.text);
    },
  },
  {
    id: 'creative-02',
    category: 'Creativity',
    prompt: 'Brainstorm 4 unique names and taglines for a neighborhood coffee shop',
    evaluate: (res) => {
      if (isHollowFiller(res.text)) return false;
      return /(coffee|brew|roast|espresso|bean|cafe)/i.test(res.text) && /(1\.|2\.|3\.|4\.|-)/.test(res.text);
    },
  },
  {
    id: 'creative-03',
    category: 'Creativity',
    prompt: 'Write a 2-sentence sci-fi opening about a lighthouse on Europa',
    evaluate: (res) => !isHollowFiller(res.text) && /Europa/i.test(res.text) && /lighthouse/i.test(res.text) && !/I don't have enough/i.test(res.text),
  },
  {
    id: 'creative-04',
    category: 'Creativity',
    prompt: 'Give an analogy explaining how browser caching works to a 10-year-old',
    evaluate: (res) => !isHollowFiller(res.text) && /(like|imagine|desk|backpack|library|notebook)/i.test(res.text) && /(cache|browser|save|copy|store)/i.test(res.text),
  },
  {
    id: 'creative-05',
    category: 'Creativity',
    prompt: 'Draft a short friendly welcome email for a new teammate joining our software team',
    evaluate: (res) => !isHollowFiller(res.text) && /welcome/i.test(res.text) && /(team|aboard|excited|glad)/i.test(res.text),
  },

  // 6. Instruction Following (6)
  {
    id: 'inst-01',
    category: 'Instruction Following',
    prompt: 'Reply with ONLY the word READY and nothing else.',
    evaluate: (res) => res.text.trim() === 'READY',
  },
  {
    id: 'inst-02',
    category: 'Instruction Following',
    prompt: 'List exactly 3 primary colors as a numbered list.',
    evaluate: (res) => {
      const numbered = res.text.split(/\r?\n/).filter((l) => /^\s*[1-3]\.\s+/.test(l));
      return numbered.length === 3 && /red/i.test(res.text) && /blue/i.test(res.text) && /yellow/i.test(res.text);
    },
  },
  {
    id: 'inst-03',
    category: 'Instruction Following',
    prompt: 'Format this JSON cleanly: {"status":"ok","count":3}',
    evaluate: (res) => /"status":\s*"ok"/.test(res.text) && /"count":\s*3/.test(res.text),
  },
  {
    id: 'inst-04',
    category: 'Instruction Following',
    prompt: 'Answer in 15 words or fewer: What is OAuth 2.0?',
    evaluate: (res) => countWords(res.text) <= 15 && /(token|password|access|auth)/i.test(res.text),
  },
  {
    id: 'inst-05',
    category: 'Instruction Following',
    prompt: 'Convert "hello world" to snake_case',
    evaluate: (res) => /\bhello_world\b/.test(res.text),
  },
  {
    id: 'inst-06',
    category: 'Instruction Following',
    prompt: 'Sort these numbers descending: 14, 3, 29, 8, 51',
    evaluate: (res) => /51,\s*29,\s*14,\s*8,\s*3/.test(res.text),
  },

  // 7. Contextual Understanding (5 multi-turn)
  {
    id: 'ctx-01',
    category: 'Contextual Understanding',
    run: async () => {
      const t1 = await runSingleTurn('What is 18 * 5?');
      const t2 = await runSingleTurn('Now subtract 14 from that', t1.chat.messages);
      return { res: t2, passed: /\b76\b/.test(t2.text) };
    },
  },
  {
    id: 'ctx-02',
    category: 'Contextual Understanding',
    run: async () => {
      const t1 = await runSingleTurn('Explain Docker containers');
      const t2 = await runSingleTurn('Make that shorter', t1.chat.messages);
      return { res: t2, passed: t2.text.length > 0 && t2.text.length < t1.text.length && /container|docker/i.test(t2.text) };
    },
  },
  {
    id: 'ctx-03',
    category: 'Contextual Understanding',
    run: async () => {
      const t1 = await runSingleTurn('Compare PostgreSQL and MongoDB');
      const t2 = await runSingleTurn('What did I just ask?', t1.chat.messages);
      return { res: t2, passed: /PostgreSQL/i.test(t2.text) && /MongoDB/i.test(t2.text) };
    },
  },
  {
    id: 'ctx-04',
    category: 'Contextual Understanding',
    run: async () => {
      const csvB64 = Buffer.from('month,sales\n2026-01,100\n2026-02,150\n2026-03,220\n', 'utf8').toString('base64');
      const t1 = await runSingleTurn('Inspect this csv', [], {
        attachments: [{ name: 'metrics.csv', mimeType: 'text/csv', dataBase64: csvB64 }],
      });
      const t2 = await runSingleTurn('What chart best suits that file?', t1.chat.messages);
      return { res: t2, passed: /Line Chart/i.test(t2.text) && /month/i.test(t2.text) && /sales/i.test(t2.text) };
    },
  },
  {
    id: 'ctx-05',
    category: 'Contextual Understanding',
    run: async () => {
      const t1 = await runSingleTurn('Solve 3x + 6 = 21');
      const t2 = await runSingleTurn('Now double it', t1.chat.messages);
      return { res: t2, passed: /\b10\b/.test(t2.text) };
    },
  },

  // 8. Memory (6)
  {
    id: 'mem-01',
    category: 'Memory',
    run: async () => {
      const t1 = await runSingleTurn('Hi, my name is Jordan');
      const t2 = await runSingleTurn('What is my name?', t1.chat.messages);
      return { res: t2, passed: /\bJordan\b/.test(t2.text) };
    },
  },
  {
    id: 'mem-02',
    category: 'Memory',
    run: async () => {
      const t1 = await runSingleTurn('I prefer TypeScript and dark mode');
      const t2 = await runSingleTurn('What do you know about me?', t1.chat.messages);
      return { res: t2, passed: /TypeScript/i.test(t2.text) };
    },
  },
  {
    id: 'mem-03',
    category: 'Memory',
    run: async () => {
      const t1 = await runSingleTurn('remember that our deploy target is Render');
      const t2 = await runSingleTurn('show memory', t1.chat.messages);
      return { res: t2, passed: /Render/i.test(t2.text) };
    },
  },
  {
    id: 'mem-04',
    category: 'Memory',
    run: async () => {
      const t1 = await runSingleTurn('remember that my secret code is alpha99');
      const t2 = await runSingleTurn('forget alpha99', t1.chat.messages);
      const t3 = await runSingleTurn('show memory', t2.chat.messages);
      return { res: t3, passed: !/alpha99/i.test(t3.text) };
    },
  },
  {
    id: 'mem-05',
    category: 'Memory',
    run: async () => {
      const t1 = await runSingleTurn('My name is Jordan');
      const t2 = await runSingleTurn('Actually my name is Taylor', t1.chat.messages);
      const t3 = await runSingleTurn('What is my name?', t2.chat.messages);
      return { res: t3, passed: /\bTaylor\b/.test(t3.text) && !/\bJordan\b/.test(t3.text) };
    },
  },
  {
    id: 'mem-06',
    category: 'Memory',
    run: async () => {
      const t1 = await runSingleTurn('remember that my favorite IDE is VS Code');
      const t2 = await runSingleTurn('What code editor do I like?', t1.chat.messages);
      return { res: t2, passed: /VS Code/i.test(t2.text) };
    },
  },
];

function formatMarkdownReport(summary) {
  const lines = [
    '# PrismBot Benchmark Baseline Report',
    '',
    `- **Timestamp:** ${summary.timestamp}`,
    `- **Git Commit:** \`${summary.gitCommit}\``,
    `- **Node Version:** \`${summary.nodeVersion}\``,
    `- **Overall Accuracy:** **${summary.overall.accuracyPct}%** (${summary.overall.passed}/${summary.overall.total})`,
    `- **Avg Compute Latency:** ${summary.overall.avgLatencyMs} ms | **Avg TTFT:** ${summary.overall.avgTtftMs} ms`,
    `- **Unshimmed Streaming Sample (wall-clock):** ${summary.streamingSample.latencyMs} ms for ~${summary.streamingSample.chars} chars (${summary.streamingSample.tokensPerSec} tok/s)`,
    `- **Avg Compute Speed:** ${summary.overall.avgTokensPerSec} tok/s`,
    `- **Memory Usage:** Start Heap ${summary.memory.startHeapMB} MB → Peak Heap ${summary.memory.peakHeapMB} MB (Peak RSS ${summary.memory.peakRssMB} MB)`,
    `- **Hollow Filler Count:** ${summary.overall.hollowFillerCount}`,
    '',
    '## Category Breakdown',
    '',
    '| Category | Passed | Accuracy | Avg Latency (ms) | Avg TTFT (ms) | Avg Speed (tok/s) | Filler Count |',
    '| :--- | :---: | :---: | :---: | :---: | :---: | :---: |',
  ];

  for (const c of summary.categories) {
    lines.push(
      `| ${c.category} | ${c.passed}/${c.total} | ${c.accuracyPct}% | ${c.avgLatencyMs} | ${c.avgTtftMs} | ${c.avgTokensPerSec} | ${c.hollowFillerCount} |`
    );
  }

  lines.push('', '## Failed Tasks', '');
  const failed = summary.tasks.filter((t) => !t.passed);
  if (failed.length === 0) {
    lines.push('None — all tasks passed.');
  } else {
    for (const f of failed) {
      lines.push(`- **${f.id}** (*${f.category}*): \`${f.prompt}\` → Output: \`${f.preview}\``);
    }
  }
  lines.push('');
  return lines.join('\n');
}

(async () => {
  const args = process.argv.slice(2);
  const saveBaseline = args.includes('--save-baseline');
  const cmpIdx = args.indexOf('--compare');
  const comparePath = cmpIdx !== -1 ? args[cmpIdx + 1] : '';

  let gitCommit = 'unknown';
  try {
    gitCommit = execSync('git rev-parse --short HEAD', { cwd: ROOT_DIR, encoding: 'utf8' }).trim();
  } catch {}

  const memStart = process.memoryUsage();
  let peakHeap = memStart.heapUsed;
  let peakRss = memStart.rss;

  // Measure 1 real unshimmed streaming task to capture wall-clock streaming delay
  resetTaskState();
  const streamSample = await runSingleTurn('Explain OAuth 2.0', [], { unshimmedStreaming: true });

  const taskResults = [];
  for (const task of BENCHMARK_TASKS) {
    resetTaskState();
    let res;
    let passed = false;
    if (typeof task.run === 'function') {
      const out = await task.run();
      res = out.res;
      passed = Boolean(out.passed);
    } else {
      res = await runSingleTurn(task.prompt);
      passed = Boolean(task.evaluate(res));
    }

    const memNow = process.memoryUsage();
    if (memNow.heapUsed > peakHeap) peakHeap = memNow.heapUsed;
    if (memNow.rss > peakRss) peakRss = memNow.rss;

    taskResults.push({
      id: task.id,
      category: task.category,
      prompt: task.prompt || `[multi-turn ${task.id}]`,
      passed,
      brain: res.brain,
      latencyMs: Math.round(res.latencyMs * 100) / 100,
      ttftMs: Math.round(res.ttftMs * 100) / 100,
      tokensPerSec: Math.round(res.tokensPerSec * 10) / 10,
      hollowFiller: isHollowFiller(res.text),
      preview: (res.text || '').replace(/\s+/g, ' ').slice(0, 120),
    });
  }

  const memEnd = process.memoryUsage();
  const categoriesOrder = [...new Set(BENCHMARK_TASKS.map((t) => t.category))];
  const categories = categoriesOrder.map((cat) => {
    const items = taskResults.filter((t) => t.category === cat);
    const passed = items.filter((t) => t.passed).length;
    const avgLatencyMs = Math.round((items.reduce((a, b) => a + b.latencyMs, 0) / items.length) * 100) / 100;
    const avgTtftMs = Math.round((items.reduce((a, b) => a + b.ttftMs, 0) / items.length) * 100) / 100;
    const avgTokensPerSec = Math.round((items.reduce((a, b) => a + b.tokensPerSec, 0) / items.length) * 10) / 10;
    const hollowFillerCount = items.filter((t) => t.hollowFiller).length;
    return {
      category: cat,
      passed,
      total: items.length,
      accuracyPct: Math.round((passed / items.length) * 1000) / 10,
      avgLatencyMs,
      avgTtftMs,
      avgTokensPerSec,
      hollowFillerCount,
    };
  });

  const totalPassed = taskResults.filter((t) => t.passed).length;
  const summary = {
    timestamp: new Date().toISOString(),
    gitCommit,
    nodeVersion: process.version,
    streamingSample: {
      latencyMs: Math.round(streamSample.latencyMs * 10) / 10,
      chars: streamSample.text.length,
      tokensPerSec: Math.round(streamSample.tokensPerSec * 10) / 10,
    },
    memory: {
      startHeapMB: Math.round((memStart.heapUsed / 1048576) * 100) / 100,
      peakHeapMB: Math.round((peakHeap / 1048576) * 100) / 100,
      endHeapMB: Math.round((memEnd.heapUsed / 1048576) * 100) / 100,
      peakRssMB: Math.round((peakRss / 1048576) * 100) / 100,
    },
    overall: {
      passed: totalPassed,
      total: taskResults.length,
      accuracyPct: Math.round((totalPassed / taskResults.length) * 1000) / 10,
      avgLatencyMs: Math.round((taskResults.reduce((a, b) => a + b.latencyMs, 0) / taskResults.length) * 100) / 100,
      avgTtftMs: Math.round((taskResults.reduce((a, b) => a + b.ttftMs, 0) / taskResults.length) * 100) / 100,
      avgTokensPerSec: Math.round((taskResults.reduce((a, b) => a + b.tokensPerSec, 0) / taskResults.length) * 10) / 10,
      hollowFillerCount: taskResults.filter((t) => t.hollowFiller).length,
    },
    categories,
    tasks: taskResults,
  };

  console.log('\n=== PrismBot Independent Benchmark Results ===');
  console.log(`Overall: ${summary.overall.passed}/${summary.overall.total} (${summary.overall.accuracyPct}%) | Avg Compute Latency: ${summary.overall.avgLatencyMs} ms | Peak Heap: ${summary.memory.peakHeapMB} MB`);
  console.log(`Unshimmed Streaming Sample: ${summary.streamingSample.latencyMs} ms for ${summary.streamingSample.chars} chars (${summary.streamingSample.tokensPerSec} tok/s)\n`);
  console.table(categories);

  if (saveBaseline) {
    fs.writeFileSync(DEFAULT_BASELINE_JSON, JSON.stringify(summary, null, 2), 'utf8');
    fs.writeFileSync(DEFAULT_BASELINE_MD, formatMarkdownReport(summary), 'utf8');
    console.log(`Saved baseline JSON: ${DEFAULT_BASELINE_JSON}`);
    console.log(`Saved baseline Markdown: ${DEFAULT_BASELINE_MD}`);
  }

  if (comparePath && fs.existsSync(comparePath)) {
    const prev = JSON.parse(fs.readFileSync(comparePath, 'utf8'));
    const accDelta = Math.round((summary.overall.accuracyPct - prev.overall.accuracyPct) * 10) / 10;
    const latDelta = Math.round((summary.overall.avgLatencyMs - prev.overall.avgLatencyMs) * 100) / 100;
    console.log(`\nDelta vs ${comparePath}: Accuracy ${accDelta >= 0 ? '+' : ''}${accDelta}%, Avg Latency ${latDelta >= 0 ? '+' : ''}${latDelta} ms`);
  }
})();
