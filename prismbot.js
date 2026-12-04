/* ==========================================================================
   PrismBot — Trained Day-to-Day AI Agent
   Outputs with Hydrogen-grade clarity & Markdown formatting, supports live
   Internet research when the Internet checkbox is checked, and includes
   built-in math, unit conversion, date/time, and URL reading tools.
   ========================================================================== */

(() => {
  'use strict';

  // -------------------- Safe Math Evaluator (no eval) --------------------
  function evaluateMathExpression(expr) {
    const cleaned = String(expr || '').replace(/,/g, '').trim();
    if (!cleaned || cleaned.length > 120) return null;
    if (!/^[0-9+\-*/%^().\s]+$/.test(cleaned)) return null;

    const tokens = [];
    let i = 0;
    while (i < cleaned.length) {
      const ch = cleaned[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }
      if (/[0-9.]/.test(ch)) {
        let numStr = '';
        while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) {
          numStr += cleaned[i++];
        }
        const val = Number(numStr);
        if (!Number.isFinite(val)) return null;
        tokens.push({ type: 'num', value: val });
        continue;
      }
      if ('+-*/%^()'.includes(ch)) {
        tokens.push({ type: 'op', value: ch });
        i++;
        continue;
      }
      return null;
    }
    if (tokens.length === 0) return null;

    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    function parseExpr() {
      let left = parseTerm();
      while (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }

    function parseTerm() {
      let left = parsePower();
      while (peek()?.type === 'op' && (peek().value === '*' || peek().value === '/' || peek().value === '%')) {
        const op = consume().value;
        const right = parsePower();
        if (op === '*') left *= right;
        else if (op === '/') {
          if (right === 0) throw new Error('Division by zero');
          left /= right;
        } else {
          if (right === 0) throw new Error('Modulo by zero');
          left %= right;
        }
      }
      return left;
    }

    function parsePower() {
      const base = parseUnary();
      if (peek()?.type === 'op' && peek().value === '^') {
        consume();
        return Math.pow(base, parsePower());
      }
      return base;
    }

    function parseUnary() {
      if (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const val = parseUnary();
        return op === '-' ? -val : val;
      }
      return parsePrimary();
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error('Unexpected end');
      if (tok.type === 'num') {
        consume();
        return tok.value;
      }
      if (tok.type === 'op' && tok.value === '(') {
        consume();
        const val = parseExpr();
        if (peek()?.type !== 'op' || peek().value !== ')') throw new Error('Missing )');
        consume();
        return val;
      }
      throw new Error('Unexpected token');
    }

    try {
      const res = parseExpr();
      if (pos !== tokens.length || !Number.isFinite(res)) return null;
      return Math.round(res * 1e10) / 1e10;
    } catch {
      return null;
    }
  }

  // -------------------- Built-in Day-to-Day Local Tools --------------------
  const UNIT_CONVERSIONS = [
    { from: /^(km|kilometers?|kilometres?)$/i, to: /^(mi|miles?)$/i, fn: (v) => v * 0.621371, label: ['km', 'mi'] },
    { from: /^(mi|miles?)$/i, to: /^(km|kilometers?|kilometres?)$/i, fn: (v) => v * 1.60934, label: ['mi', 'km'] },
    { from: /^(m|meters?|metres?)$/i, to: /^(ft|feet|foot)$/i, fn: (v) => v * 3.28084, label: ['m', 'ft'] },
    { from: /^(ft|feet|foot)$/i, to: /^(m|meters?|metres?)$/i, fn: (v) => v * 0.3048, label: ['ft', 'm'] },
    { from: /^(cm|centimeters?|centimetres?)$/i, to: /^(in|inch|inches)$/i, fn: (v) => v * 0.393701, label: ['cm', 'in'] },
    { from: /^(in|inch|inches)$/i, to: /^(cm|centimeters?|centimetres?)$/i, fn: (v) => v * 2.54, label: ['in', 'cm'] },
    { from: /^(kg|kilograms?)$/i, to: /^(lb|lbs|pounds?)$/i, fn: (v) => v * 2.20462, label: ['kg', 'lbs'] },
    { from: /^(lb|lbs|pounds?)$/i, to: /^(kg|kilograms?)$/i, fn: (v) => v * 0.453592, label: ['lbs', 'kg'] },
    { from: /^(c|celsius)$/i, to: /^(f|fahrenheit)$/i, fn: (v) => (v * 9) / 5 + 32, label: ['°C', '°F'] },
    { from: /^(f|fahrenheit)$/i, to: /^(c|celsius)$/i, fn: (v) => ((v - 32) * 5) / 9, label: ['°F', '°C'] },
    { from: /^(gb|gigabytes?)$/i, to: /^(mb|megabytes?)$/i, fn: (v) => v * 1024, label: ['GB', 'MB'] },
    { from: /^(mb|megabytes?)$/i, to: /^(gb|gigabytes?)$/i, fn: (v) => v / 1024, label: ['MB', 'GB'] },
    { from: /^(tb|terabytes?)$/i, to: /^(gb|gigabytes?)$/i, fn: (v) => v * 1024, label: ['TB', 'GB'] },
    { from: /^(l|liters?|litres?)$/i, to: /^(gal|gallons?)$/i, fn: (v) => v * 0.264172, label: ['L', 'gal'] },
    { from: /^(gal|gallons?)$/i, to: /^(l|liters?|litres?)$/i, fn: (v) => v * 3.78541, label: ['gal', 'L'] },
  ];

  function runLocalTools(userText) {
    const text = (userText || '').trim();
    const notes = [];

    // 1. Date / Time
    if (/\b(what\s+(?:day|date|time)|today'?s\s+date|current\s+(?:date|time)|day\s+of\s+(?:the\s+)?week)\b/i.test(text)) {
      const now = new Date();
      notes.push({
        tool: 'Date & Time',
        result: `${now.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })} at ${now.toLocaleTimeString()}`,
      });
    }

    // 2. Unit conversion
    const convMatch = text.match(/(-?\d+(?:\.\d+)?)\s*°?\s*([a-zA-Z]+)\s+(?:to|in|into|as)\s+°?\s*([a-zA-Z]+)/i);
    if (convMatch) {
      const val = Number(convMatch[1]);
      const uFrom = convMatch[2];
      const uTo = convMatch[3];
      const rule = UNIT_CONVERSIONS.find((r) => r.from.test(uFrom) && r.to.test(uTo));
      if (rule && Number.isFinite(val)) {
        const out = Math.round(rule.fn(val) * 10000) / 10000;
        notes.push({
          tool: 'Unit Converter',
          result: `${val} ${rule.label[0]} = ${out} ${rule.label[1]}`,
        });
      }
    }

    // 3. Percentage (e.g. "15% of 240")
    const pctMatch = text.match(/(\d+(?:\.\d+)?)\s*%\s+of\s+(\d+(?:\.\d+)?)/i);
    if (pctMatch) {
      const pct = Number(pctMatch[1]);
      const base = Number(pctMatch[2]);
      if (Number.isFinite(pct) && Number.isFinite(base)) {
        const res = Math.round(((pct / 100) * base) * 100000) / 100000;
        notes.push({
          tool: 'Calculator',
          result: `${pct}% of ${base} = ${res}`,
        });
      }
    }

    // 4. Arithmetic expression
    const mathMatch = text.match(/(?:calculate|compute|what\s+is|eval|solve)?\s*([0-9(][0-9+\-*/%^().\s]{1,80}[0-9)])/i);
    if (mathMatch && /[+\-*/%^]/.test(mathMatch[1])) {
      const val = evaluateMathExpression(mathMatch[1]);
      if (val !== null) {
        notes.push({
          tool: 'Calculator',
          result: `${mathMatch[1].trim()} = ${val}`,
        });
      }
    }

    return notes;
  }

  // -------------------- Live Web Research Tool --------------------
  async function runWebResearch(userText, signal) {
    const raw = (userText || '').trim();
    const urlMatch = raw.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/i);
    const targetUrl = urlMatch ? urlMatch[0] : '';
    const cleanedQuery = raw
      .replace(/https?:\/\/[^\s]+/gi, ' ')
      .replace(/\b(search\s+(?:the\s+)?(?:web|internet|online)\s+(?:for|about)?|look\s+up|google|find\s+me)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 180);

    if (!cleanedQuery && !targetUrl) {
      return { results: [], pageTitle: '', pageExcerpt: '', sources: [] };
    }

    try {
      const resp = await fetch('/api/prismbot/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: cleanedQuery || targetUrl,
          url: targetUrl,
          maxResults: 5,
        }),
        signal,
      });
      if (!resp.ok) {
        return { results: [], pageTitle: '', pageExcerpt: '', sources: [] };
      }
      const data = await resp.json();
      const results = Array.isArray(data.results) ? data.results : [];
      const sources = [];
      if (targetUrl && (data.pageTitle || data.pageExcerpt)) {
        sources.push({ title: data.pageTitle || targetUrl, uri: targetUrl });
      }
      results.forEach((r) => {
        if (r.url && !sources.some((s) => s.uri === r.url)) {
          sources.push({ title: r.title || r.url, uri: r.url });
        }
      });
      return {
        results,
        pageTitle: data.pageTitle || '',
        pageExcerpt: data.pageExcerpt || '',
        sources,
      };
    } catch {
      return { results: [], pageTitle: '', pageExcerpt: '', sources: [] };
    }
  }

  // -------------------- Trained System Prompt --------------------
  function buildPrismBotSystemPrompt({ baseSystemPrompt, trainingRules, localTools, webData, internetEnabled }) {
    const nowStr = new Date().toLocaleString(undefined, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const sections = [
      'You are **PrismBot**, a highly capable, practical day-to-day AI assistant in PrismChat, engineered to deliver crisp, Hydrogen-quality answers.',
      `Current local date & time: ${nowStr}.`,
      'Core Behavior & Formatting Training:\n' +
        '- Lead with the direct answer or solution first, then give clear supporting steps or context.\n' +
        '- Use clean GitHub-flavored Markdown: short headings, bullet lists, comparison tables when helpful, and complete runnable code blocks with language tags.\n' +
        '- For emails, writing, or plans: provide ready-to-send drafts with clear placeholders.\n' +
        '- For debugging or coding: identify the root cause, give the exact fix, and avoid hand-waving.\n' +
        '- Be honest about uncertainty; never fabricate URLs, statistics, or tool results.',
    ];

    if (trainingRules && trainingRules.trim()) {
      sections.push(`User's Custom PrismBot Training Rules:\n${trainingRules.trim()}`);
    }
    if (baseSystemPrompt && baseSystemPrompt.trim()) {
      sections.push(baseSystemPrompt.trim());
    }
    if (localTools && localTools.length > 0) {
      const lines = localTools.map((t) => `- [${t.tool}]: ${t.result}`).join('\n');
      sections.push(`Verified Local Tool Calculations (use these exact values):\n${lines}`);
    }
    if (internetEnabled) {
      if (webData?.pageExcerpt || (webData?.results && webData.results.length > 0)) {
        let webBlock = 'Live Internet Research Results (synthesize these and cite relevant links in Markdown):\n';
        if (webData.pageExcerpt) {
          webBlock += `\nFetched Page (${webData.pageTitle || 'URL'}):\n${webData.pageExcerpt}\n`;
        }
        if (webData.results.length > 0) {
          webBlock += '\nWeb Search Snippets:\n';
          webData.results.forEach((r, idx) => {
            webBlock += `${idx + 1}. **${r.title}** (${r.url})\n   ${r.snippet}\n`;
          });
        }
        sections.push(webBlock);
      } else {
        sections.push(
          'Internet access is enabled, but live web search returned no external snippets for this query. Answer accurately from verified knowledge and state if live data could not be fetched.'
        );
      }
    }

    return sections.join('\n\n');
  }

  // -------------------- Smart Standalone / Offline Synthesizer --------------------
  function synthesizeFallbackReply({ userText, localTools, webData, internetEnabled }) {
    const parts = [];

    if (localTools.length > 0) {
      parts.push(localTools.map((t) => `**${t.tool}:** \`${t.result}\``).join('\n\n'));
    }

    if (internetEnabled && (webData.pageExcerpt || webData.results.length > 0)) {
      parts.push('### 🌐 Live Web Findings');
      if (webData.pageExcerpt) {
        parts.push(`**${webData.pageTitle || 'Fetched Page'}**\n\n${webData.pageExcerpt.slice(0, 900)}${webData.pageExcerpt.length > 900 ? '…' : ''}`);
      }
      if (webData.results.length > 0) {
        const bullets = webData.results
          .map((r) => `- **[${r.title}](${r.url})** — ${r.snippet || 'No summary snippet available.'}`)
          .join('\n');
        parts.push(bullets);
      }
      parts.push(
        '> *Tip: Connect a free Google AI Studio key or OpenRouter key in **Sign in** for full Hydrogen-level synthesis of these live web results.*'
      );
      return parts.join('\n\n');
    }

    const lower = (userText || '').toLowerCase();
    if (localTools.length > 0 && userText.trim().length < 80) {
      return parts.join('\n\n');
    }

    if (/\b(email|follow[- ]?up|message|letter|draft)\b/i.test(lower)) {
      parts.push(
        `### Draft Template\n\n` +
          `**Subject:** Following up — [Topic]\n\n` +
          `Hi [Name],\n\n` +
          `Hope you're doing well! I wanted to follow up regarding **${userText.slice(0, 70).trim()}**.\n\n` +
          `- **Key point:** [Add main takeaway or question]\n` +
          `- **Next step:** [Proposed time or action]\n\n` +
          `Best,\n[Your Name]`
      );
    } else if (/\b(python|javascript|js|html|css|sql|code|script|function)\b/i.test(lower)) {
      const lang = /\bpython\b/i.test(lower) ? 'python' : /\bsql\b/i.test(lower) ? 'sql' : 'javascript';
      const snippet =
        lang === 'python'
          ? `def solve(task: str) -> str:\n    # PrismBot starter template\n    return f"Completed: {task}"\n\nif __name__ == "__main__":\n    print(solve("${userText.slice(0, 40).replace(/"/g, "'")}"))`
          : lang === 'sql'
            ? `-- PrismBot starter query\nSELECT *\nFROM items\nORDER BY created_at DESC\nLIMIT 20;`
            : `// PrismBot starter snippet\nexport function runTask(input) {\n  return { ok: true, input };\n}\n\nconsole.log(runTask(${JSON.stringify(userText.slice(0, 40))}));`;
      parts.push(`Here is a clean starting point:\n\n\`\`\`${lang}\n${snippet}\n\`\`\``);
    } else {
      parts.push(
        `### PrismBot Ready\n\n` +
          `I analyzed your request:\n> ${userText.slice(0, 200)}\n\n` +
          `To unlock full live **Gemini 4 Hydrogen** reasoning in PrismBot, click **Sign in** and paste a free Google AI Studio key (or OpenRouter key). ` +
          `You can also check the **Internet** box in the composer anytime so I can fetch live web results.`
      );
    }

    return parts.join('\n\n');
  }

  // -------------------- Agentic Chat Stream Runner --------------------
  async function runChatStream({ chat, assistantMsg, signal, runtime }) {
    const history = chat.messages.slice(0, -1);
    const lastUserMsg = [...history].reverse().find((m) => m.role === 'user');
    const userText = lastUserMsg?.text || '';
    const internetEnabled = Boolean(runtime.useSearchGrounding);

    const logThought = (line) => {
      if (!runtime.showThinking) return;
      runtime.appendThoughtChunk(assistantMsg, line + '\n');
      runtime.updateStreamingMessageDOM(assistantMsg);
    };

    logThought(`1. PrismBot analyzing request${internetEnabled ? ' (Internet access enabled)' : ''}...`);

    const localTools = runLocalTools(userText);
    if (localTools.length > 0) {
      localTools.forEach((t) => logThought(`2. Tool [${t.tool}] → ${t.result}`));
    }

    let webData = { results: [], pageTitle: '', pageExcerpt: '', sources: [] };
    if (internetEnabled) {
      logThought('3. Searching the live web for up-to-date context...');
      webData = await runWebResearch(userText, signal);
      if (webData.sources.length > 0) {
        assistantMsg.sources = webData.sources;
        logThought(`   Found ${webData.sources.length} live web source(s).`);
      } else {
        logThought('   No external web snippets returned; proceeding with model knowledge.');
      }
    }

    const effectiveSystem = buildPrismBotSystemPrompt({
      baseSystemPrompt: runtime.buildEffectiveSystemPrompt(),
      trainingRules: runtime.settings?.prismbotTraining || '',
      localTools,
      webData,
      internetEnabled,
    });

    const authMode = runtime.authMode;
    const canStreamLive =
      authMode === 'apikey' ||
      authMode === 'google' ||
      authMode === 'openai' ||
      authMode === 'antigravity' ||
      (authMode === 'guest' && runtime.guestLive);

    if (!canStreamLive) {
      runtime.markThinkingDone(assistantMsg);
      const reply = synthesizeFallbackReply({ userText, localTools, webData, internetEnabled });
      for (const tok of reply.split(/(\s+)/)) {
        if (signal.aborted) break;
        assistantMsg.text += tok;
        runtime.updateStreamingMessageDOM(assistantMsg);
        await new Promise((r) => setTimeout(r, 12));
      }
      return;
    }

    // Stream via Gemini (Hydrogen-tier)
    if (authMode === 'apikey' || authMode === 'google') {
      const candidates = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
      const contents = history.map((m) => {
        const parts = [];
        if (m.attachments?.length) {
          m.attachments.forEach((att) => {
            if (att.dataBase64 && att.mimeType) {
              parts.push({ inlineData: { mimeType: att.mimeType, data: att.dataBase64 } });
            }
          });
        }
        if (m.text) parts.push({ text: m.text });
        return { role: m.role === 'assistant' ? 'model' : 'user', parts: parts.length ? parts : [{ text: '' }] };
      });

      for (let idx = 0; idx < candidates.length; idx++) {
        const modelId = candidates[idx];
        const endpoint = `${runtime.GEMINI_API_BASE}/models/${encodeURIComponent(modelId)}:streamGenerateContent?alt=sse`;
        const { url, headers } = runtime.buildGeminiRequest(endpoint);
        const payload = {
          contents,
          systemInstruction: { parts: [{ text: effectiveSystem }] },
          generationConfig: {
            temperature: Number(runtime.settings?.temperature) || 0.7,
            ...(runtime.showThinking ? { thinkingConfig: { includeThoughts: true } } : {}),
          },
          ...(internetEnabled ? { tools: [{ google_search: {} }] } : {}),
        };

        try {
          const resp = await fetch(url, { method: 'POST', headers, body: JSON.stringify(payload), signal });
          if (!resp.ok) {
            if (idx < candidates.length - 1) continue;
            let errDetail = `${resp.status} ${resp.statusText}`;
            try {
              const errJson = await resp.json();
              if (errJson.error?.message) errDetail = errJson.error.message;
            } catch {
              // ignore
            }
            assistantMsg.text = `⚠️ **PrismBot Error:** ${errDetail}`;
            return;
          }

          const reader = resp.body.getReader();
          const decoder = new TextDecoder('utf-8');
          let buffer = '';
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';
            for (const rawLine of lines) {
              const line = rawLine.trim();
              if (!line.startsWith('data:')) continue;
              const jsonStr = line.slice(5).trim();
              if (!jsonStr || jsonStr === '[DONE]') continue;
              try {
                const chunk = JSON.parse(jsonStr);
                const candidate = chunk.candidates?.[0];
                for (const part of candidate?.content?.parts || []) {
                  if (part.thought && part.text && runtime.showThinking) {
                    runtime.appendThoughtChunk(assistantMsg, part.text);
                  } else if (part.text) {
                    runtime.markThinkingDone(assistantMsg);
                    assistantMsg.text += part.text;
                  }
                }
                const gChunks = candidate?.groundingMetadata?.groundingChunks;
                if (Array.isArray(gChunks)) {
                  gChunks.forEach((c) => {
                    if (c.web?.uri && !assistantMsg.sources.some((s) => s.uri === c.web.uri)) {
                      assistantMsg.sources.push({ title: c.web.title || c.web.uri, uri: c.web.uri });
                    }
                  });
                }
                runtime.updateStreamingMessageDOM(assistantMsg);
              } catch {
                // ignore
              }
            }
          }
          if (!assistantMsg.text && !assistantMsg.thought) {
            assistantMsg.text = '_No response returned._';
          }
          return;
        } catch (err) {
          if (err.name === 'AbortError') {
            if (!assistantMsg.text) assistantMsg.text = '_Generation stopped._';
            return;
          }
          if (idx === candidates.length - 1) {
            assistantMsg.text = `⚠️ **PrismBot Network Error:** ${err.message}`;
          }
        }
      }
      return;
    }

    // Stream via OpenAI-compatible provider
    if (authMode === 'openai') {
      const prov = runtime.OPENAI_PROVIDERS?.[runtime.openaiProvider] || runtime.OPENAI_PROVIDERS?.openrouter;
      const baseUrl = (runtime.openaiBaseUrl || prov?.baseUrl || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
      const modelId = prov?.models?.[0]?.id || 'openrouter/free';
      const oaiHistory = history.map((m) => ({
        role: m.role,
        text: m.text || '',
        attachments: (m.attachments || [])
          .filter((a) => a.dataBase64 && a.mimeType?.startsWith('image/') && a.dataBase64.length <= 2 * 1024 * 1024)
          .map((a) => ({ name: a.name, mimeType: a.mimeType, dataBase64: a.dataBase64 })),
      }));

      try {
        const resp = await fetch('/api/openai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            baseUrl,
            apiKey: runtime.openaiApiKey || '',
            model: modelId,
            messages: oaiHistory,
            systemPrompt: effectiveSystem,
            temperature: Number(runtime.settings?.temperature) || 0.7,
            showThinking: runtime.showThinking,
          }),
          signal,
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        await pumpSseStream(resp, assistantMsg, runtime);
      } catch (err) {
        if (err.name === 'AbortError') {
          if (!assistantMsg.text) assistantMsg.text = '_Generation stopped._';
        } else {
          assistantMsg.text = `⚠️ **PrismBot Provider Error:** ${err.message}`;
        }
      }
      return;
    }

    // Stream via Antigravity Local or Guest Live
    const endpoint = authMode === 'antigravity' ? '/api/antigravity/chat' : '/api/guest/chat';
    const bodyPayload =
      authMode === 'antigravity'
        ? {
            model: 'gemini-4-neon',
            messages: history.map((m) => ({ role: m.role, text: m.text || '' })),
            systemPrompt: effectiveSystem,
          }
        : {
            messages: history.map((m) => ({ role: m.role, text: m.text || '' })),
            systemPrompt: effectiveSystem,
            showThinking: runtime.showThinking,
          };

    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
        signal,
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      await pumpSseStream(resp, assistantMsg, runtime);
    } catch (err) {
      if (err.name === 'AbortError') {
        if (!assistantMsg.text) assistantMsg.text = '_Generation stopped._';
      } else {
        assistantMsg.text = `⚠️ **PrismBot Error:** ${err.message}`;
      }
    }
  }

  async function pumpSseStream(resp, assistantMsg, runtime) {
    const reader = resp.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payloadStr = line.slice(5).trim();
        if (!payloadStr || payloadStr === '[DONE]') continue;
        try {
          const chunk = JSON.parse(payloadStr);
          if (chunk.thought && runtime.showThinking) {
            runtime.appendThoughtChunk(assistantMsg, chunk.thought);
            runtime.updateStreamingMessageDOM(assistantMsg);
          }
          if (chunk.text) {
            runtime.markThinkingDone(assistantMsg);
            assistantMsg.text += chunk.text;
            runtime.updateStreamingMessageDOM(assistantMsg);
          }
        } catch {
          // ignore
        }
      }
    }
    if (!assistantMsg.text && !assistantMsg.thought) {
      assistantMsg.text = '_No response returned._';
    }
  }

  window.PrismBot = {
    runChatStream,
    runLocalTools,
    runWebResearch,
    buildPrismBotSystemPrompt,
  };
})();
