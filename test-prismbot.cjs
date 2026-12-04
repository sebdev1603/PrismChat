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
  const origSetTimeout = global.setTimeout;
  global.setTimeout = (fn) => {
    fn();
    return 0;
  };
  await PB.runChatStream({ chat, assistantMsg, signal: { aborted: false }, runtime });
  global.setTimeout = origSetTimeout;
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

  // 9. Deep CSV Chart Recommendation (Time-series -> Line Chart)
  const tsCsv = [
    'date,revenue,region',
    '2026-01-01,$1000,North',
    '2026-02-01,$1200,North',
    '2026-03-01,$1500,South',
    '2026-04-01,$1900,North',
    '2026-05-01,$2400,South',
  ].join('\n');
  const tsB64 = Buffer.from(tsCsv, 'utf8').toString('base64');
  const rTsChart = await ask('what chart would best suit this csv?', [], {
    attachments: [{ name: 'sales.csv', mimeType: 'text/csv', dataBase64: tsB64 }],
  });
  assert.match(rTsChart.assistantMsg.text, /Line Chart/i);
  assert.match(rTsChart.assistantMsg.text, /date/i);
  assert.match(rTsChart.assistantMsg.text, /revenue/i);
  assert.match(rTsChart.assistantMsg.text, /Chart\.js|matplotlib/i);
  assert.match(rTsChart.assistantMsg.thought, /Scored \d+ chart types/i);

  // 10. High-Cardinality Categorical CSV -> Horizontal Bar Chart + Pie Chart Warning
  const catRows = ['category,sales'];
  for (let i = 1; i <= 12; i++) catRows.push(`Category_${i},${i * 100}`);
  const catB64 = Buffer.from(catRows.join('\n'), 'utf8').toString('base64');
  const rCatChart = await ask('What chart best suits this CSV?', [], {
    attachments: [{ name: 'cats.csv', mimeType: 'text/csv', dataBase64: catB64 }],
  });
  assert.match(rCatChart.assistantMsg.text, /Horizontal Bar Chart/i);
  assert.match(rCatChart.assistantMsg.text, /Avoid a Pie/i);

  // 11. Correlated Numeric CSV -> Scatter Plot + Correlation r
  const scatterCsv = [
    'ad_spend,conversions',
    '100,12',
    '200,25',
    '300,34',
    '400,48',
    '500,59',
    '600,72',
  ].join('\n');
  const scatterB64 = Buffer.from(scatterCsv, 'utf8').toString('base64');
  const rScatter = await ask('Which visualization should I use for this csv?', [], {
    attachments: [{ name: 'ads.csv', mimeType: 'text/csv', dataBase64: scatterB64 }],
  });
  assert.match(rScatter.assistantMsg.text, /Scatter Plot/i);
  assert.match(rScatter.assistantMsg.text, /r = 0\.99/);

  // 12. CSV Insights (Outlier + Trend + Correlation) & Quantitative QA
  const outlierCsv = [
    'region,revenue',
    'North,100',
    'North,110',
    'South,95',
    'South,105',
    'West,102',
    'West,98',
    'East,99',
    'East,5000',
  ].join('\n');
  const outlierB64 = Buffer.from(outlierCsv, 'utf8').toString('base64');
  const rInsights = await ask('What insights and outliers stand out in this csv?', [], {
    attachments: [{ name: 'regions.csv', mimeType: 'text/csv', dataBase64: outlierB64 }],
  });
  assert.match(rInsights.assistantMsg.text, /Outliers Detected/i);
  assert.match(rInsights.assistantMsg.text, /5000/);

  const rQa = await ask('Which region has the highest revenue?', [], {
    attachments: [{ name: 'regions.csv', mimeType: 'text/csv', dataBase64: outlierB64 }],
  });
  assert.match(rQa.assistantMsg.text, /East/);

  // 13. JSON Array Chart Recommendation
  const jsonArrB64 = Buffer.from(
    JSON.stringify([
      { month: '2026-01', users: 120 },
      { month: '2026-02', users: 180 },
      { month: '2026-03', users: 260 },
      { month: '2026-04', users: 340 },
    ]),
    'utf8'
  ).toString('base64');
  const rJsonChart = await ask('What chart best suits this dataset?', [], {
    attachments: [{ name: 'growth.json', mimeType: 'application/json', dataBase64: jsonArrB64 }],
  });
  assert.match(rJsonChart.assistantMsg.text, /Line Chart/i);

  // 14. Code Unit Test Generation & Log Clustering
  const codeB64 = Buffer.from('function add(a, b) { return a + b; }\nfunction mul(a, b) { return a * b; }\n', 'utf8').toString('base64');
  const rCodeTests = await ask('Write unit tests for this code', [], {
    attachments: [{ name: 'math.js', mimeType: 'text/javascript', dataBase64: codeB64 }],
  });
  assert.match(rCodeTests.assistantMsg.text, /Unit Test Starter/i);
  assert.match(rCodeTests.assistantMsg.text, /add/);

  const logB64 = Buffer.from(
    '2026-12-04T10:00:01Z ERROR Timeout connecting to DB 101\n2026-12-04T10:00:02Z ERROR Timeout connecting to DB 102\n2026-12-04T10:00:03Z WARN High memory 90%\n',
    'utf8'
  ).toString('base64');
  const rLogs = await ask('Find errors in this log', [], {
    attachments: [{ name: 'app.log', mimeType: 'text/plain', dataBase64: logB64 }],
  });
  assert.match(rLogs.assistantMsg.text, /2×/);

  // 15. Streaming <think>...</think> parser (split across arbitrary chunk boundaries)
  let parsedThought = '';
  let parsedText = '';
  const tp = PB.createThinkTagParser(
    (th) => { parsedThought += th; },
    (tx) => { parsedText += tx; }
  );
  for (const ch of ['<thi', 'nk>step 1', ' -> step 2', '</th', 'ink>Final ', 'answer!']) {
    tp.push(ch);
  }
  tp.end();
  assert.equal(parsedThought, 'step 1 -> step 2');
  assert.equal(parsedText, 'Final answer!');

  // 16. Dataset Pack loader & reasoning exemplar retrieval
  const loadedCount = PB.loadDatasetPack([
    {
      q: 'How do you prove there are infinitely many prime numbers?',
      thought: 'Assume finitely many primes p1..pk, consider N = p1*...*pk + 1.',
      a: "Euclid's proof: assume finitely many primes p₁...pₖ and form N = (p₁·...·pₖ) + 1.",
      tags: ['math', 'proof', 'primes'],
    },
  ]);
  assert.equal(loadedCount, 1);
  assert.equal(PB.getDatasetPackCount(), 1);

  const rDataset = await ask('Prove there are infinitely many prime numbers');
  assert.match(rDataset.assistantMsg.text, /Euclid/i);
  assert.match(rDataset.assistantMsg.thought, /p1\.\.pk/);

  const rUnrelated = await ask('What is the weather on Mars?');
  assert.ok(!rUnrelated.assistantMsg.text.includes('Euclid'));
  assert.ok(!rUnrelated.assistantMsg.text.includes("couldn't find an exact built-in match"));

  // 17. Universal Comparison ("compare X and Y", "which is better X or Y")
  const rCmpAnd = await ask('compare Python and JavaScript');
  assert.match(rCmpAnd.assistantMsg.text, /Python vs\. JavaScript/i);
  assert.match(rCmpAnd.assistantMsg.text, /Dynamic/);
  assert.ok(!rCmpAnd.assistantMsg.text.includes("couldn't find an exact built-in match"));

  const rCmpCats = await ask('compare cats and dogs');
  assert.match(rCmpCats.assistantMsg.text, /Cats vs\. Dogs/i);

  const rCmpBetter = await ask('which is better, React or Vue?');
  assert.match(rCmpBetter.assistantMsg.text, /React vs\. Vue/i);

  // 18. General-purpose reasoning, pros/cons, how-to, and natural conversation
  const rProsCons = await ask('what are the pros and cons of remote work?');
  assert.match(rProsCons.assistantMsg.text, /Key Advantages/i);
  assert.match(rProsCons.assistantMsg.text, /Trade-offs/i);

  const rHowTo = await ask('how do I prepare for a technical interview?');
  assert.match(rHowTo.assistantMsg.text, /Clarify the target/i);

  const rHowAreYou = await ask('how are you?');
  assert.match(rHowAreYou.assistantMsg.text, /Doing great/i);

  const rThanks = await ask('thanks!');
  assert.match(rThanks.assistantMsg.text, /welcome/i);

  const rMore = await ask('tell me more', rHowTo.chat.messages);
  assert.match(rMore.assistantMsg.text, /Diving Deeper/i);

  // 19. Famous AI Stress Tests & Everyday Reasoning Benchmarks
  const rStrawberry = await ask("How many r's are in strawberry?");
  assert.match(rStrawberry.assistantMsg.text, /3 "r"s/i);

  const rDecCmp = await ask('Which is bigger: 9.11 or 9.9?');
  assert.match(rDecCmp.assistantMsg.text, /9\.9 is bigger/i);

  const rBatBall = await ask('A bat and a ball cost $1.10 in total. The bat costs $1.00 more than the ball. How much does the ball cost?');
  assert.match(rBatBall.assistantMsg.text, /\$0\.05/);

  const rLily = await ask('A patch of lily pads doubles in size every day. If it takes 48 days to cover the entire lake, how long does it take to cover half?');
  assert.match(rLily.assistantMsg.text, /47 days/);

  const rMachines = await ask('If it takes 5 machines 5 minutes to make 5 widgets, how long would it take 100 machines to make 100 widgets?');
  assert.match(rMachines.assistantMsg.text, /5 minutes/);

  const rRace = await ask('If you overtake the person in 2nd place in a race, what place are you in?');
  assert.match(rRace.assistantMsg.text, /2nd place/);

  const rFeathers = await ask('Which is heavier: a pound of feathers or a pound of bricks?');
  assert.match(rFeathers.assistantMsg.text, /exact same/i);

  const rTransitive = await ask('Alice is taller than Bob, and Bob is taller than Charlie. Who is the shortest?');
  assert.match(rTransitive.assistantMsg.text, /Charlie is the shortest/i);

  const rRev = await ask("Reverse the word 'antigravity'");
  assert.match(rRev.assistantMsg.text, /ytivargitna/);

  const rSort = await ask('Sort these numbers: 42, 7, 19, 3, 88, 12');
  assert.match(rSort.assistantMsg.text, /3, 7, 12, 19, 42, 88/);

  const rSplit = await ask('Split a $135 bill with 20% tip between 4 people');
  assert.match(rSplit.assistantMsg.text, /\$40\.50/);

  const rDrive = await ask('If I drive 180 miles at 60 mph, how long will it take?');
  assert.match(rDrive.assistantMsg.text, /3 hour/);

  const rInterest = await ask('How much is $1000 invested at 7% annual interest for 10 years?');
  assert.match(rInterest.assistantMsg.text, /1,967\.15/);

  const rLeap = await ask('Is 2028 a leap year?');
  assert.match(rLeap.assistantMsg.text, /Yes, 2028 is a leap year/);

  const rRoman = await ask('Convert 2026 to Roman numerals');
  assert.match(rRoman.assistantMsg.text, /MMXXVI/);

  const rFizz = await ask('Write FizzBuzz in Python');
  assert.match(rFizz.assistantMsg.text, /def fizzbuzz/);

  const rAnagram = await ask('Check if two strings are anagrams in JavaScript');
  assert.match(rAnagram.assistantMsg.text, /function isAnagram/);

  // 20. Contextual Web Search Query & Relevance Filtering
  const ctxQ = PB.buildContextualSearchQuery('Who is its CEO?', [
    { role: 'user', text: 'Tell me about SpaceX' },
  ]);
  assert.match(ctxQ, /spacex/i);
  assert.match(ctxQ, /ceo/i);

  const origFetchWeb = global.fetch;
  global.fetch = async (url) => {
    if (url === '/api/prismbot/search') {
      return {
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => ({
          ok: true,
          pageTitle: 'Unrelated Gardening',
          wikiSummary: 'Gardening is the practice of growing and cultivating plants as part of horticulture.',
          results: [
            { title: 'SpaceX Leadership', url: 'https://example.com/spacex', snippet: 'Elon Musk is the CEO of SpaceX.' },
          ],
        }),
      };
    }
    return { ok: false, headers: { get: () => 'application/json' }, json: async () => ({}) };
  };
  const rWeb = await ask('Who is its CEO?', [{ role: 'user', text: 'Tell me about SpaceX' }], { internet: true });
  global.fetch = origFetchWeb;
  assert.ok(!rWeb.assistantMsg.text.includes('horticulture'), 'Unrelated wikiSummary must be filtered out');
  assert.match(rWeb.assistantMsg.text, /Elon Musk is the CEO of SpaceX/);

  // 21. Real Shipped Dataset Pack (Science, Economics, Geography, Career, Math) & No Hollow Filler
  const realPack = JSON.parse(require('node:fs').readFileSync('prismbot-dataset-pack.json', 'utf8'));
  assert.ok(realPack.length >= 60);
  PB.loadDatasetPack(realPack);

  const rBlackHole = await ask('How do black holes form?');
  assert.match(rBlackHole.assistantMsg.text, /supernova|massive star/i);

  const rInflation = await ask('What causes inflation?');
  assert.match(rInflation.assistantMsg.text, /Demand-pull|Cost-push/i);

  const rJapan = await ask('What is the capital of Japan?');
  assert.match(rJapan.assistantMsg.text, /Tokyo/);

  const rStar = await ask('How does the STAR interview method work?');
  assert.match(rStar.assistantMsg.text, /Situation/i);

  const rBayes = await ask("What is Bayes' theorem?");
  assert.match(rBayes.assistantMsg.text, /P\(A \| B\)/);

  const rUnknown = await ask('What is the exact price of Zorgon-99999 crystal?');
  assert.ok(!rUnknown.assistantMsg.text.includes('Thinking Through:'));
  assert.ok(!rUnknown.assistantMsg.text.includes('Core angle'));

  console.log('All PrismBot 2.0 tests passed!');
})();
