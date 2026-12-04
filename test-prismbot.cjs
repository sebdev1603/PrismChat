const assert = require('node:assert/strict');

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

require('./prismbot.js');
const PB = global.window.PrismBot;

async function ask(text, history = [], opts = {}) {
  const msgs = [
    ...history,
    { id: 'u-' + Date.now(), role: 'user', text, attachments: opts.attachments || [] },
    { id: 'a-' + Date.now(), role: 'assistant', text: '', thought: '' },
  ];
  const chat = { messages: msgs };
  const assistantMsg = msgs[msgs.length - 1];
  const runtime = {
    useSearchGrounding: Boolean(opts.internet),
    showThinking: true,
    settings: opts.settings || {},
    dotMemory: opts.dotMemory || [],
    appendThoughtChunk(m, t) {
      m.thought += t;
    },
    updateStreamingMessageDOM() {},
    markThinkingDone() {},
  };
  await PB.runChatStream({ chat, assistantMsg, signal: { aborted: false }, runtime });
  return { assistantMsg, chat };
}

(async () => {
  // 1. Scientific Math & Bug Fixes
  assert.equal(PB.evaluateMathExpression('2^10 + sqrt(144) * 3'), 1060);
  assert.equal(PB.evaluateMathExpression('2(3+4) + 5!'), 134);
  assert.equal(PB.evaluateMathExpression('pow(2, 8) + max(3, 9, 1)'), 265);

  const rCompoundMath = await ask('What is 2^10 + sqrt(144) * 3?');
  assert.match(rCompoundMath.assistantMsg.text, /1060/);

  // ISO Date must NOT be parsed as subtraction (2027 - 1 - 1 = 2025)
  const rDateUntil = await ask('How many days until 2027-01-01?');
  assert.ok(!rDateUntil.assistantMsg.text.includes('= 2025'), 'ISO date must not be evaluated as math');
  assert.match(rDateUntil.assistantMsg.text, /Date Calculator/i);

  // 2. Algebra, Finance, Number Theory, Units
  const rLinear = await ask('Solve 2x + 5 = 17');
  assert.match(rLinear.assistantMsg.text, /x = 6\b/);

  const rQuad = await ask('Solve x^2 - 5x + 6 = 0');
  assert.match(rQuad.assistantMsg.text, /x = 3.*x = 2|x = 2.*x = 3/);

  const rDiscount = await ask('What is 15% off $80?');
  assert.match(rDiscount.assistantMsg.text, /\$68/);
  assert.match(rDiscount.assistantMsg.text, /\$12/);

  const rTip = await ask('20% tip on $45');
  assert.match(rTip.assistantMsg.text, /\$9/);
  assert.match(rTip.assistantMsg.text, /\$54/);

  const rFact = await ask('What is the factorial of 6?');
  assert.match(rFact.assistantMsg.text, /720/);

  const rPrime = await ask('Is 97 a prime?');
  assert.match(rPrime.assistantMsg.text, /97 is prime/i);

  const rGcd = await ask('gcd of 48 and 18');
  assert.match(rGcd.assistantMsg.text, /GCD\(48, 18\) = 6/);

  const rMultiUnits = await ask('What is 100 kg in lbs and 5 km in miles?');
  assert.match(rMultiUnits.assistantMsg.text, /220\.4623 lbs/);
  assert.match(rMultiUnits.assistantMsg.text, /3\.1069 mi/);

  const rBase = await ask('255 to hex');
  assert.match(rBase.assistantMsg.text, /0xFF/);

  // 3. Multi-turn follow-up math & memory
  const turn1 = await ask('What is 25 * 4?');
  assert.match(turn1.assistantMsg.text, /100/);
  const turn2 = await ask('now multiply by 3', turn1.chat.messages);
  assert.match(turn2.assistantMsg.text, /300/);

  const mem1 = await ask('My name is Alex and I prefer dark mode');
  const mem2 = await ask('What is my name?', mem1.chat.messages);
  assert.match(mem2.assistantMsg.text, /Alex/);

  await ask('remember that my favorite editor is Neovim');
  assert.ok(PB.getLearnedFacts().some((f) => f.includes('Neovim')));
  const mem3 = await ask('forget Neovim');
  assert.match(mem3.assistantMsg.text, /Forgot 1 memory/i);
  assert.ok(!PB.getLearnedFacts().some((f) => f.includes('Neovim')));

  const prevAsk = await ask('What did I just ask?', mem1.chat.messages);
  assert.match(prevAsk.assistantMsg.text, /My name is Alex/);

  // 4. Natural Developer & Text Utilities
  const rJson = await ask('Can you check my JSON: {"a": 1, "b": [2,3]}');
  assert.match(rJson.assistantMsg.text, /Valid JSON/);

  const rPass = await ask('Generate a strong password of 16 characters');
  assert.match(rPass.assistantMsg.text, /Generated Password \(16 chars\)/);

  const rUuid = await ask('Generate a uuid');
  assert.match(rUuid.assistantMsg.text, /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i);

  const rHttp = await ask('What is HTTP 429?');
  assert.match(rHttp.assistantMsg.text, /Too Many Requests/i);

  const rCron = await ask('Explain cron */15 * * * *');
  assert.match(rCron.assistantMsg.text, /15 minute/);

  const rColor = await ask('Convert color #60A5FA to rgb');
  assert.match(rColor.assistantMsg.text, /rgb\(96, 165, 250\)/);

  // 5. Knowledge Base, Comparisons & Code Synthesis
  const rHooks = await ask('Explain how React hooks work');
  assert.match(rHooks.assistantMsg.text, /useState/);

  const rSky = await ask('Why is the sky blue?');
  assert.match(rSky.assistantMsg.text, /Rayleigh/i);

  const rCmp = await ask('Compare Python vs Rust for backend APIs');
  assert.match(rCmp.assistantMsg.text, /### Python vs\. Rust \(for backend APIs\)/);
  assert.match(rCmp.assistantMsg.text, /borrow checker/i);

  const rCode = await ask('Write a Python function to reverse a linked list');
  assert.match(rCode.assistantMsg.text, /def reverse_list/);

  // 6. File Intelligence (CSV with blank cells, deep JSON, code)
  const csvB64 = Buffer.from('name,score\nAlice,90\nBob,\nCara,80\n', 'utf8').toString('base64');
  const rCsv = await ask('Analyze this csv', [], {
    attachments: [{ name: 'scores.csv', mimeType: 'text/csv', dataBase64: csvB64 }],
  });
  // Bob's blank cell must NOT be counted as 0 (avg should be 85, not 56.67)
  assert.match(rCsv.assistantMsg.text, /avg=85/);

  const jsonB64 = Buffer.from(JSON.stringify({ service: { retryLimit: 5, endpoint: 'https://api.example.com' } }), 'utf8').toString('base64');
  const rJsonFile = await ask('What is the retryLimit?', [], {
    attachments: [{ name: 'config.json', mimeType: 'application/json', dataBase64: jsonB64 }],
  });
  assert.match(rJsonFile.assistantMsg.text, /\$\.service\.retryLimit/);

  // 7. Navigation notice only for explicit nav when internet is off, and never duplicated
  const rNewsNoNet = await ask('What is the latest on React hooks?', [], { internet: false });
  assert.match(rNewsNoNet.assistantMsg.text, /React Hooks/);
  assert.ok(!rNewsNoNet.assistantMsg.text.includes('currently unchecked'));

  const rExplicitNav = await ask('go to https://example.com', [], { internet: false });
  assert.equal(rExplicitNav.assistantMsg.text.match(/currently unchecked/g)?.length, 1);

  // 8. Mocked Server SSE Stream with Agentic Tool Call (<tool name="calc">...</tool>)
  let callNum = 0;
  const origFetch = global.fetch;
  global.fetch = async (url) => {
    if (url === '/api/prismbot/chat') {
      callNum++;
      const sse =
        callNum === 1
          ? 'data: {"meta":{"brain":"server","model":"mock-7b"}}\n\ndata: {"text":"<tool name=\\"calc\\">12 * 12</tool>"}\n\n'
          : 'data: {"meta":{"brain":"server","model":"mock-7b"}}\n\ndata: {"text":"The answer is 144."}\n\n';
      const bytes = new TextEncoder().encode(sse);
      let read = false;
      return {
        ok: true,
        headers: { get: () => 'text/event-stream' },
        body: {
          getReader() {
            return {
              async read() {
                if (read) return { done: true };
                read = true;
                return { done: false, value: bytes };
              },
            };
          },
        },
      };
    }
    return { ok: false, headers: { get: () => 'application/json' }, json: async () => ({}) };
  };
  const rSse = await ask('Compute 12 times 12');
  global.fetch = origFetch;
  assert.equal(callNum, 2);
  assert.equal(rSse.assistantMsg.prismbotBrain, 'server');
  assert.equal(rSse.assistantMsg.text, 'The answer is 144.');

  console.log('All PrismBot 2.0 tests passed!');
})();
