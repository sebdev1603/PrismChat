/* ==========================================================================
   PrismBot 1.0 — Independent Built-In AI Model
   Deep File Intelligence + Live Web Navigator + Trained Day-to-Day Assistant
   Runs 100% independently of Gemini, OpenAI, OpenRouter, or external LLM keys.
   ========================================================================== */

(() => {
  'use strict';

  const LEARNED_STORAGE_KEY = 'prismbot_learned_facts';
  const lastNavState = {
    visitedUrl: '',
    pageTitle: '',
    pageLinks: [],
  };

  const STOPWORDS = new Set([
    'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should',
    'can', 'may', 'might', 'must', 'shall', 'to', 'of', 'in', 'for', 'on', 'with',
    'at', 'by', 'from', 'as', 'into', 'about', 'like', 'through', 'after', 'over',
    'between', 'out', 'against', 'during', 'without', 'before', 'under', 'around',
    'among', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'where', 'why', 'how',
    'what', 'which', 'who', 'whom', 'this', 'that', 'these', 'those', 'i', 'me', 'my',
    'we', 'our', 'you', 'your', 'it', 'its', 'they', 'them', 'their', 'please', 'tell',
  ]);

  function tokenizeKeywords(text) {
    return (String(text || '').toLowerCase().match(/[a-z0-9_+#.-]{2,}/g) || []).filter(
      (w) => !STOPWORDS.has(w)
    );
  }

  function scoreOverlap(queryTokens, candidateText) {
    if (!queryTokens.length || !candidateText) return 0;
    const candTokens = tokenizeKeywords(candidateText);
    if (!candTokens.length) return 0;
    const candSet = new Set(candTokens);
    let hits = 0;
    for (const qt of queryTokens) {
      if (candSet.has(qt)) hits++;
    }
    return hits / Math.sqrt(queryTokens.length * Math.max(1, candSet.size));
  }

  // -------------------- Scientific Math & Stats Evaluator --------------------
  const MATH_CONSTANTS = { pi: Math.PI, e: Math.E };
  const MATH_FUNCS = {
    sqrt: Math.sqrt,
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    abs: Math.abs,
    round: Math.round,
    floor: Math.floor,
    ceil: Math.ceil,
    log: Math.log10,
    ln: Math.log,
  };

  function evaluateMathExpression(expr) {
    const cleaned = String(expr || '').replace(/,/g, '').trim();
    if (!cleaned || cleaned.length > 160) return null;
    if (!/^[a-zA-Z0-9+\-*/%^().\s]+$/.test(cleaned)) return null;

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
        while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) numStr += cleaned[i++];
        const val = Number(numStr);
        if (!Number.isFinite(val)) return null;
        tokens.push({ type: 'num', value: val });
        continue;
      }
      if (/[a-zA-Z]/.test(ch)) {
        let ident = '';
        while (i < cleaned.length && /[a-zA-Z]/.test(cleaned[i])) ident += cleaned[i++];
        const lower = ident.toLowerCase();
        if (Object.hasOwn(MATH_CONSTANTS, lower)) {
          tokens.push({ type: 'num', value: MATH_CONSTANTS[lower] });
        } else if (Object.hasOwn(MATH_FUNCS, lower)) {
          tokens.push({ type: 'fn', value: lower });
        } else {
          return null;
        }
        continue;
      }
      if ('+-*/%^()'.includes(ch)) {
        tokens.push({ type: 'op', value: ch });
        i++;
        continue;
      }
      return null;
    }
    if (!tokens.length) return null;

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
      if (tok.type === 'fn') {
        const fnName = consume().value;
        if (peek()?.type !== 'op' || peek().value !== '(') throw new Error('Expected (');
        consume();
        const arg = parseExpr();
        if (peek()?.type !== 'op' || peek().value !== ')') throw new Error('Expected )');
        consume();
        return MATH_FUNCS[fnName](arg);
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

  // -------------------- Unit Converter, Stats & Date Tools --------------------
  const UNIT_CONVERSIONS = [
    { from: /^(km|kilometers?|kilometres?)$/i, to: /^(mi|miles?)$/i, fn: (v) => v * 0.621371, label: ['km', 'mi'] },
    { from: /^(mi|miles?)$/i, to: /^(km|kilometers?|kilometres?)$/i, fn: (v) => v * 1.60934, label: ['mi', 'km'] },
    { from: /^(m|meters?|metres?)$/i, to: /^(ft|feet|foot)$/i, fn: (v) => v * 3.28084, label: ['m', 'ft'] },
    { from: /^(ft|feet|foot)$/i, to: /^(m|meters?|metres?)$/i, fn: (v) => v * 0.3048, label: ['ft', 'm'] },
    { from: /^(cm|centimeters?|centimetres?)$/i, to: /^(in|inch|inches)$/i, fn: (v) => v * 0.393701, label: ['cm', 'in'] },
    { from: /^(in|inch|inches)$/i, to: /^(cm|centimeters?|centimetres?)$/i, fn: (v) => v * 2.54, label: ['in', 'cm'] },
    { from: /^(kg|kilograms?)$/i, to: /^(lb|lbs|pounds?)$/i, fn: (v) => v * 2.20462, label: ['kg', 'lbs'] },
    { from: /^(lb|lbs|pounds?)$/i, to: /^(kg|kilograms?)$/i, fn: (v) => v * 0.453592, label: ['lbs', 'kg'] },
    { from: /^(g|grams?)$/i, to: /^(oz|ounces?)$/i, fn: (v) => v * 0.035274, label: ['g', 'oz'] },
    { from: /^(oz|ounces?)$/i, to: /^(g|grams?)$/i, fn: (v) => v * 28.3495, label: ['oz', 'g'] },
    { from: /^(c|celsius)$/i, to: /^(f|fahrenheit)$/i, fn: (v) => (v * 9) / 5 + 32, label: ['°C', '°F'] },
    { from: /^(f|fahrenheit)$/i, to: /^(c|celsius)$/i, fn: (v) => ((v - 32) * 5) / 9, label: ['°F', '°C'] },
    { from: /^(gb|gigabytes?)$/i, to: /^(mb|megabytes?)$/i, fn: (v) => v * 1024, label: ['GB', 'MB'] },
    { from: /^(mb|megabytes?)$/i, to: /^(gb|gigabytes?)$/i, fn: (v) => v / 1024, label: ['MB', 'GB'] },
    { from: /^(tb|terabytes?)$/i, to: /^(gb|gigabytes?)$/i, fn: (v) => v * 1024, label: ['TB', 'GB'] },
    { from: /^(l|liters?|litres?)$/i, to: /^(gal|gallons?)$/i, fn: (v) => v * 0.264172, label: ['L', 'gal'] },
    { from: /^(gal|gallons?)$/i, to: /^(l|liters?|litres?)$/i, fn: (v) => v * 3.78541, label: ['gal', 'L'] },
    { from: /^(mph)$/i, to: /^(kph|kmh|km\/h)$/i, fn: (v) => v * 1.60934, label: ['mph', 'km/h'] },
    { from: /^(kph|kmh|km\/h)$/i, to: /^(mph)$/i, fn: (v) => v * 0.621371, label: ['km/h', 'mph'] },
  ];

  function runLocalTools(userText) {
    const text = (userText || '').trim();
    const notes = [];

    const offsetFuture = text.match(/\bin\s+(\d{1,4})\s+days?\b/i);
    const offsetPast = text.match(/\b(\d{1,4})\s+days?\s+ago\b/i);
    if (offsetFuture || offsetPast) {
      const delta = offsetFuture ? Number(offsetFuture[1]) : -Number(offsetPast[1]);
      const d = new Date(Date.now() + delta * 86400000);
      notes.push({
        tool: 'Date Calculator',
        result: d.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
      });
    } else if (/\b(what\s+(?:day|date|time)|today'?s\s+date|current\s+(?:date|time)|day\s+of\s+(?:the\s+)?week)\b/i.test(text)) {
      const now = new Date();
      notes.push({
        tool: 'Date & Time',
        result: `${now.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })} at ${now.toLocaleTimeString()}`,
      });
    }

    const convMatch = text.match(/(-?\d+(?:\.\d+)?)\s*°?\s*([a-zA-Z/]+)\s+(?:to|in|into|as)\s+°?\s*([a-zA-Z/]+)/i);
    if (convMatch) {
      const val = Number(convMatch[1]);
      const rule = UNIT_CONVERSIONS.find((r) => r.from.test(convMatch[2]) && r.to.test(convMatch[3]));
      if (rule && Number.isFinite(val)) {
        const out = Math.round(rule.fn(val) * 10000) / 10000;
        notes.push({ tool: 'Unit Converter', result: `${val} ${rule.label[0]} = ${out} ${rule.label[1]}` });
      }
    }

    if (/\b(average|mean|median|sum|min|max|stats|statistics|std|standard deviation)\b/i.test(text)) {
      const nums = (text.match(/-?\d+(?:\.\d+)?/g) || []).map(Number).filter(Number.isFinite);
      if (nums.length >= 2) {
        const sorted = [...nums].sort((a, b) => a - b);
        const sum = nums.reduce((a, b) => a + b, 0);
        const mean = sum / nums.length;
        const mid = Math.floor(sorted.length / 2);
        const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
        const std = Math.sqrt(nums.reduce((acc, n) => acc + Math.pow(n - mean, 2), 0) / nums.length);
        notes.push({
          tool: 'Statistics',
          result: `count=${nums.length}, sum=${Math.round(sum * 1e4) / 1e4}, mean=${Math.round(mean * 1e4) / 1e4}, median=${Math.round(median * 1e4) / 1e4}, min=${sorted[0]}, max=${sorted[sorted.length - 1]}, std=${Math.round(std * 1e4) / 1e4}`,
        });
      }
    }

    const pctMatch = text.match(/(\d+(?:\.\d+)?)\s*%\s+of\s+(\d+(?:\.\d+)?)/i);
    if (pctMatch) {
      const pct = Number(pctMatch[1]);
      const base = Number(pctMatch[2]);
      if (Number.isFinite(pct) && Number.isFinite(base)) {
        notes.push({
          tool: 'Calculator',
          result: `${pct}% of ${base} = ${Math.round(((pct / 100) * base) * 100000) / 100000}`,
        });
      }
    }

    const fnMath = text.match(/\b((?:sqrt|sin|cos|tan|abs|round|floor|ceil|log|ln)\s*\([^)]+\))/i);
    const plainMath = text.match(/([0-9(][0-9+\-*/%^().\s]{1,80}[0-9)])/);
    const exprCandidate = fnMath ? fnMath[1] : plainMath && /[+\-*/%^]/.test(plainMath[1]) ? plainMath[1] : '';
    if (exprCandidate) {
      const val = evaluateMathExpression(exprCandidate);
      if (val !== null) {
        notes.push({ tool: 'Calculator', result: `${exprCandidate.trim()} = ${val}` });
      }
    }

    return notes;
  }

  // -------------------- In-Chat Learning & Training Rules --------------------
  function loadLearnedFacts() {
    try {
      const raw = localStorage.getItem(LEARNED_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveLearnedFact(fact) {
    const clean = String(fact || '').trim();
    if (!clean) return;
    const facts = loadLearnedFacts();
    if (!facts.includes(clean)) {
      facts.unshift(clean);
      try {
        localStorage.setItem(LEARNED_STORAGE_KEY, JSON.stringify(facts.slice(0, 80)));
      } catch {
        // ignore quota
      }
    }
  }

  function deleteLearnedFact(index) {
    const facts = loadLearnedFacts();
    if (index < 0 || index >= facts.length) return facts;
    facts.splice(index, 1);
    try {
      localStorage.setItem(LEARNED_STORAGE_KEY, JSON.stringify(facts));
    } catch {
      // ignore quota
    }
    return facts;
  }

  function clearLearnedFacts() {
    try {
      localStorage.removeItem(LEARNED_STORAGE_KEY);
    } catch {
      // ignore
    }
    return [];
  }

  function updateRollingSummary(chat) {
    const msgs = Array.isArray(chat?.messages) ? chat.messages : [];
    if (msgs.length <= 14) return chat?.prismbotSummary || '';
    const older = msgs.slice(0, -10);
    const items = [];
    const seen = new Set();
    for (const m of older) {
      if (!m) continue;
      if (m.role === 'user') {
        const txt = (m.text || '').replace(/\s+/g, ' ').trim();
        const atts = Array.isArray(m.attachments) && m.attachments.length
          ? ` [files: ${m.attachments.map((a) => a.name).filter(Boolean).join(', ')}]`
          : '';
        if (txt || atts) {
          const line = `- User: ${txt.slice(0, 110)}${atts}`;
          if (!seen.has(line)) {
            seen.add(line);
            items.push(line);
          }
        }
      }
    }
    const summary = items.slice(-8).join('\n').slice(0, 900);
    if (chat && summary) chat.prismbotSummary = summary;
    return summary;
  }

  function parseTrainingPreferences(trainingRules = '') {
    const lower = String(trainingRules || '').toLowerCase();
    return {
      concise: /\b(concise|short|brief|under \d+ words|tldr|tl;dr|no filler)\b/.test(lower),
      tldr: /\b(tldr|tl;dr|lead with)\b/.test(lower),
      bullets: /\b(bullet|bullets|action items|list)\b/.test(lower),
      table: /\b(table|tables)\b/.test(lower),
      tutor: /\b(tutor|analogy|analogies|step-by-step|beginner)\b/.test(lower),
      preferredLang: /\btypescript\b/.test(lower)
        ? 'typescript'
        : /\bpython\b/.test(lower)
          ? 'python'
          : /\bjavascript\b/.test(lower)
            ? 'javascript'
            : '',
      rawRules: String(trainingRules || '')
        .split(/\n+/)
        .map((s) => s.trim())
        .filter(Boolean),
    };
  }

  function findMatchingMemory(userText, prefs, dotMemory = []) {
    const qTokens = tokenizeKeywords(userText);
    const learned = loadLearnedFacts();
    const candidates = [
      ...learned,
      ...prefs.rawRules,
      ...(Array.isArray(dotMemory) ? dotMemory.map((m) => m.text) : []),
    ];
    return candidates
      .map((line) => ({ line, score: scoreOverlap(qTokens, line) }))
      .filter((item) => item.score >= 0.25)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map((item) => item.line);
  }

  // -------------------- Deep Multi-Format File Intelligence --------------------
  function decodeBase64Utf8(b64) {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  }

  function chunkAndRetrieveText(text, query, maxChars = 4200, chunkSize = 700, overlap = 120) {
    const clean = String(text || '').trim();
    if (!clean) return '';
    if (clean.length <= maxChars) return clean;
    const chunks = [];
    const step = Math.max(200, chunkSize - overlap);
    for (let pos = 0; pos < clean.length; pos += step) {
      chunks.push({ idx: chunks.length, text: clean.slice(pos, pos + chunkSize) });
      if (pos + chunkSize >= clean.length) break;
    }
    const qTokens = tokenizeKeywords(query);
    if (!qTokens.length) return clean.slice(0, maxChars);

    const scored = chunks
      .map((c) => {
        const overlapScore = scoreOverlap(qTokens, c.text);
        let tf = 0;
        const lower = c.text.toLowerCase();
        for (const qt of qTokens) {
          if (lower.includes(qt)) tf += 0.15;
        }
        return { ...c, score: overlapScore + tf };
      })
      .sort((a, b) => b.score - a.score);

    const picked = [];
    let used = 0;
    for (const item of scored) {
      if (used + item.text.length + 12 > maxChars && picked.length > 0) continue;
      picked.push(item);
      used += item.text.length + 12;
      if (used >= maxChars || picked.length >= 6) break;
    }
    picked.sort((a, b) => a.idx - b.idx);
    return picked.map((p) => `[Chunk ${p.idx + 1}]\n${p.text.trim()}`).join('\n---\n');
  }

  function parseDelimitedRow(line, delim = ',') {
    const cells = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delim && !inQuotes) {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  }

  function analyzeImageMeta(att) {
    return new Promise((resolve) => {
      const src = att.previewUrl || (att.dataBase64 ? `data:${att.mimeType};base64,${att.dataBase64}` : '');
      if (!src) {
        resolve(`🖼️ **${att.name || 'image'}** (${att.mimeType})`);
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = 32;
          c.height = 32;
          const ctx = c.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, 32, 32);
          const data = ctx.getImageData(0, 0, 32, 32).data;
          const buckets = new Map();
          for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] < 64) continue;
            const qr = Math.min(240, Math.round(data[i] / 24) * 24);
            const qg = Math.min(240, Math.round(data[i + 1] / 24) * 24);
            const qb = Math.min(240, Math.round(data[i + 2] / 24) * 24);
            const hex = `#${((1 << 24) | (qr << 16) | (qg << 8) | qb).toString(16).slice(1)}`;
            buckets.set(hex, (buckets.get(hex) || 0) + 1);
          }
          const topColors = Array.from(buckets.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4)
            .map(([h]) => `\`${h}\``);
          resolve(
            `🖼️ **${att.name || 'Image'}** (${att.mimeType})\n` +
              `- **Dimensions:** ${img.naturalWidth} × ${img.naturalHeight} px\n` +
              `- **Dominant Colors:** ${topColors.join(', ') || 'N/A'}`
          );
        } catch {
          resolve(`🖼️ **${att.name || 'Image'}** (${img.naturalWidth} × ${img.naturalHeight} px, ${att.mimeType})`);
        }
      };
      img.onerror = () => resolve(`🖼️ **${att.name || 'Image'}** (${att.mimeType})`);
      img.src = src;
    });
  }

  function analyzeCsvFile(name, text, userText) {
    const delim = name.endsWith('.tsv') ? '\t' : ',';
    const rawLines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (rawLines.length === 0) return `📊 **${name}** is empty.`;
    const headers = parseDelimitedRow(rawLines[0], delim);
    const rows = rawLines.slice(1).map((l) => parseDelimitedRow(l, delim));
    const lower = userText.toLowerCase();

    if (/\b(to json|convert.*json|as json)\b/i.test(lower)) {
      const objects = rows.slice(0, 15).map((r) => {
        const obj = {};
        headers.forEach((h, idx) => {
          obj[h || `col_${idx + 1}`] = r[idx] ?? '';
        });
        return obj;
      });
      return `### 📊 ${name} → JSON (first ${objects.length} rows)\n\n\`\`\`json\n${JSON.stringify(objects, null, 2)}\n\`\`\``;
    }

    const qTokens = tokenizeKeywords(userText);
    const matchedRows = qTokens.length
      ? rows.filter((r) => scoreOverlap(qTokens, r.join(' ')) > 0).slice(0, 6)
      : [];

    const numericStats = [];
    headers.forEach((h, colIdx) => {
      const vals = rows.map((r) => Number(r[colIdx])).filter((n) => Number.isFinite(n) && rCellNonEmpty(rows, colIdx));
      if (vals.length >= Math.max(2, Math.floor(rows.length * 0.6))) {
        const sum = vals.reduce((a, b) => a + b, 0);
        numericStats.push(
          `- **${h || `Col ${colIdx + 1}`}**: min=${Math.min(...vals)}, max=${Math.max(...vals)}, avg=${(sum / vals.length).toFixed(2)}`
        );
      }
    });

    function rCellNonEmpty(allRows, colIdx) {
      return allRows.some((r) => (r[colIdx] || '').trim() !== '');
    }

    const previewRows = (matchedRows.length ? matchedRows : rows.slice(0, 5)).map(
      (r) => '| ' + headers.map((_, idx) => (r[idx] || '').replace(/\|/g, '\\|')).join(' | ') + ' |'
    );
    const table =
      '| ' + headers.map((h) => h || 'Col').join(' | ') + ' |\n' +
      '| ' + headers.map(() => '---').join(' | ') + ' |\n' +
      previewRows.join('\n');

    const parts = [
      `### 📊 ${name} (${rows.length} rows × ${headers.length} columns)`,
      matchedRows.length ? `**Matching Rows (${matchedRows.length}):**\n${table}` : `**Preview:**\n${table}`,
    ];
    if (numericStats.length) {
      parts.push(`**Numeric Column Stats:**\n${numericStats.slice(0, 5).join('\n')}`);
    }
    return parts.join('\n\n');
  }

  function analyzeJsonFile(name, text, userText) {
    try {
      const parsed = JSON.parse(text);
      const lower = userText.toLowerCase();
      if (/\b(pretty|format|beautify)\b/i.test(lower)) {
        return `### 🧩 Formatted ${name}\n\n\`\`\`json\n${JSON.stringify(parsed, null, 2).slice(0, 3500)}\n\`\`\``;
      }
      if (Array.isArray(parsed)) {
        const keys = parsed[0] && typeof parsed[0] === 'object' ? Object.keys(parsed[0]).slice(0, 6) : [];
        let out = `### 🧩 ${name} — Valid JSON Array (${parsed.length} items)`;
        if (keys.length > 0) {
          out += `\n\n**Item Keys:** \`${keys.join('`, `')}\``;
          const rows = parsed.slice(0, 5).map(
            (item) => '| ' + keys.map((k) => String(item?.[k] ?? '').slice(0, 32).replace(/\|/g, '\\|')).join(' | ') + ' |'
          );
          out += `\n\n| ${keys.join(' | ')} |\n| ${keys.map(() => '---').join(' | ')} |\n${rows.join('\n')}`;
        }
        return out;
      }
      const keys = Object.keys(parsed);
      const qTokens = tokenizeKeywords(userText);
      const matched = keys
        .filter((k) => scoreOverlap(qTokens, `${k} ${JSON.stringify(parsed[k])}`) > 0)
        .slice(0, 6);
      let out = `### 🧩 ${name} — Valid JSON Object (${keys.length} top-level keys)\n\n**Keys:** \`${keys.slice(0, 15).join('`, `')}\``;
      if (matched.length > 0) {
        const subset = {};
        matched.forEach((k) => (subset[k] = parsed[k]));
        out += `\n\n**Matched Fields:**\n\`\`\`json\n${JSON.stringify(subset, null, 2).slice(0, 2000)}\n\`\`\``;
      }
      return out;
    } catch (err) {
      return `### ⚠️ ${name} — Invalid JSON\n\nParse error: \`${err.message}\``;
    }
  }

  function analyzeCodeFile(name, text, userText) {
    const lines = text.split(/\r?\n/);
    const lower = userText.toLowerCase();
    const ext = (name.split('.').pop() || '').toLowerCase();
    const funcs = [];
    const fnPatterns = [
      /(?:async\s+)?function\s+([a-zA-Z0-9_$]+)/g,
      /(?:const|let|var)\s+([a-zA-Z0-9_$]+)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>/g,
      /^\s*(?:async\s+)?def\s+([a-zA-Z0-9_]+)/gm,
      /^\s*class\s+([a-zA-Z0-9_]+)/gm,
    ];
    for (const rx of fnPatterns) {
      let m;
      while ((m = rx.exec(text)) !== null) {
        if (!funcs.includes(m[1])) funcs.push(m[1]);
        if (funcs.length >= 20) break;
      }
    }

    const todos = lines
      .map((l, idx) => ({ line: idx + 1, text: l.trim() }))
      .filter((x) => /\b(TODO|FIXME|HACK|BUG)\b/.test(x.text))
      .slice(0, 5);

    const issues = [];
    if (/\beval\s*\(/.test(text)) issues.push('Uses `eval(...)` which is a security/performance risk.');
    if (/except\s*:/.test(text)) issues.push('Contains bare `except:` clauses (prefer specific exception types).');
    const opens = (text.match(/\{/g) || []).length;
    const closes = (text.match(/\}/g) || []).length;
    if (ext !== 'py' && opens !== closes) {
      issues.push(`Unbalanced curly braces detected (${opens} \`{\` vs ${closes} \`}\`).`);
    }

    const out = [
      `### 💻 ${name} (${lines.length} lines, ${ext.toUpperCase() || 'CODE'})`,
    ];
    if (funcs.length > 0) {
      out.push(`**Functions / Classes (${funcs.length}):** \`${funcs.join('`, `')}\``);
    }
    if (issues.length > 0 && /\b(bug|review|check|issue|error|fix|audit)\b/i.test(lower)) {
      out.push(`**Static Checks:**\n${issues.map((x) => `- ⚠️ ${x}`).join('\n')}`);
    } else if (issues.length > 0) {
      out.push(`**Notes:**\n${issues.map((x) => `- ${x}`).join('\n')}`);
    }
    if (todos.length > 0) {
      out.push(`**TODOs:**\n${todos.map((t) => `- Line ${t.line}: \`${t.text.slice(0, 80)}\``).join('\n')}`);
    }

    const qTokens = tokenizeKeywords(userText);
    if (qTokens.length > 0) {
      const hitLines = lines
        .map((l, idx) => ({ num: idx + 1, text: l, sc: scoreOverlap(qTokens, l) }))
        .filter((x) => x.sc > 0)
        .sort((a, b) => b.sc - a.sc)
        .slice(0, 6);
      if (hitLines.length > 0) {
        out.push(
          '**Relevant Lines:**\n```' + ext + '\n' +
          hitLines.map((h) => `${h.num}: ${h.text}`).join('\n') +
          '\n```'
        );
      }
    }
    return out.join('\n\n');
  }

  function analyzePdfFile(name, text) {
    const pageMatches = text.match(/\/Type\s*\/Page\b/g);
    const pageCount = pageMatches ? pageMatches.length : 0;
    const literalRuns = (text.match(/\(([^()\\]{3,120})\)\s*Tj/g) || [])
      .map((m) => m.replace(/^\(|\)\s*Tj$/g, ''))
      .filter((s) => /[a-zA-Z]{2,}/.test(s))
      .slice(0, 25);

    let out = `### 📕 ${name} (PDF${pageCount ? `, ~${pageCount} page(s)` : ''})`;
    if (literalRuns.length > 0) {
      out += `\n\n**Extracted Text:**\n> ${literalRuns.join(' ').slice(0, 900)}`;
    } else {
      out += '\n\nThis PDF uses compressed/binary streams or scanned pages. Copy-paste the text or attach a `.txt`/`.md`/`.csv` export for full local analysis.';
    }
    return out;
  }

  function analyzeTextOrLogFile(name, text, userText) {
    const lines = text.split(/\r?\n/);
    const words = (text.match(/\S+/g) || []).length;
    const isLog = name.endsWith('.log') || /\b(error|exception|traceback|warn)\b/i.test(userText);

    if (isLog) {
      const errLines = lines
        .map((l, idx) => ({ num: idx + 1, text: l.trim() }))
        .filter((x) => /\b(error|exception|fatal|fail|warn|traceback)\b/i.test(x.text))
        .slice(0, 8);
      if (errLines.length > 0) {
        return (
          `### 📋 ${name} (${lines.length} lines) — Log Errors/Warnings\n\n` +
          '```\n' + errLines.map((e) => `L${e.num}: ${e.text.slice(0, 140)}`).join('\n') + '\n```'
        );
      }
    }

    const headings = lines.filter((l) => /^#{1,3}\s+/.test(l)).slice(0, 8);
    const qTokens = tokenizeKeywords(userText);
    const sentences = text.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).filter((s) => s.length > 20);
    const ranked = sentences
      .map((s) => ({ s, sc: scoreOverlap(qTokens, s) }))
      .sort((a, b) => b.sc - a.sc)
      .slice(0, 4)
      .map((x) => x.s);

    const parts = [`### 📄 ${name} (${lines.length} lines, ${words} words)`];
    if (headings.length > 0) {
      parts.push(`**Sections:** ${headings.map((h) => h.replace(/^#+\s*/, '')).join(' · ')}`);
    }
    parts.push(`**Key Excerpt:**\n> ${(ranked.length ? ranked.join(' ') : text.slice(0, 600)).slice(0, 900)}`);
    return parts.join('\n\n');
  }

  async function inspectAttachments(history, userText) {
    // Use attachments on latest user message, or fall back to most recent attached file in history
    let atts = [];
    for (let i = history.length - 1; i >= 0; i--) {
      const m = history[i];
      if (m.role === 'user' && Array.isArray(m.attachments) && m.attachments.length > 0) {
        if (i === history.length - 1 || /\b(file|attachment|document|csv|json|code|script|pdf|image|photo|it|that)\b/i.test(userText)) {
          atts = m.attachments;
        }
        break;
      }
    }
    if (atts.length === 0) return [];

    const reports = [];
    for (const att of atts) {
      if (!att) continue;
      const name = att.name || 'file';
      const lowerName = name.toLowerCase();

      if (att.mimeType?.startsWith('image/')) {
        reports.push(await analyzeImageMeta(att));
        continue;
      }
      if (!att.dataBase64) {
        reports.push(`📎 **${name}** (attached earlier in conversation; re-attach to inspect full contents).`);
        continue;
      }

      let decoded = '';
      try {
        decoded = decodeBase64Utf8(att.dataBase64);
      } catch {
        reports.push(`📎 **${name}** (${att.mimeType || 'binary'})`);
        continue;
      }

      if (lowerName.endsWith('.pdf') || lowerName.endsWith('.docx') || lowerName.endsWith('.xlsx') ||
          att.mimeType === 'application/pdf' ||
          /wordprocessingml|spreadsheetml/i.test(att.mimeType || '')) {
        let serverParsed = null;
        try {
          const pResp = await fetch('/api/prismbot/parse-file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, mimeType: att.mimeType || '', dataBase64: att.dataBase64 }),
          });
          if (pResp.ok) serverParsed = await pResp.json();
        } catch {}

        if (serverParsed?.ok && serverParsed.text) {
          const pagesNote = serverParsed.meta?.pages ? `, ~${serverParsed.meta.pages} page(s)` : '';
          const excerpt = chunkAndRetrieveText(serverParsed.text, userText, 4200);
          reports.push(`### 📄 ${name} (${serverParsed.meta?.chars || serverParsed.text.length} chars${pagesNote})\n\n**Extracted & Retrieved Content:**\n${excerpt}`);
        } else if (lowerName.endsWith('.pdf') || att.mimeType === 'application/pdf') {
          reports.push(analyzePdfFile(name, decoded));
        } else {
          reports.push(`📎 **${name}** (${att.mimeType || 'office document'}) — could not extract text locally.`);
        }
      } else if (lowerName.endsWith('.csv') || lowerName.endsWith('.tsv')) {
        reports.push(analyzeCsvFile(name, decoded, userText));
      } else if (lowerName.endsWith('.json') || att.mimeType === 'application/json') {
        reports.push(analyzeJsonFile(name, decoded, userText));
      } else if (/\.(js|ts|jsx|tsx|py|html|css|java|cpp|c|go|rs|sh|ps1|sql)$/i.test(lowerName)) {
        let rep = analyzeCodeFile(name, decoded, userText);
        if (decoded.length > 2500) {
          rep += `\n\n**Relevant Excerpts (Retrieved):**\n${chunkAndRetrieveText(decoded, userText, 3200)}`;
        }
        reports.push(rep);
      } else {
        let rep = analyzeTextOrLogFile(name, decoded, userText);
        if (decoded.length > 2500) {
          rep += `\n\n**Relevant Excerpts (Retrieved):**\n${chunkAndRetrieveText(decoded, userText, 3200)}`;
        }
        reports.push(rep);
      }
    }
    return reports;
  }

  // -------------------- Live Web Navigator --------------------
  function detectNavigationIntent(userText) {
    const raw = (userText || '').trim();
    const urlMatch = raw.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/i);
    if (urlMatch) {
      return { isNav: true, url: urlMatch[0], followTop: false, query: raw.replace(urlMatch[0], '').trim() };
    }

    // Follow-up link click: "open link 2" / "click 3" / "visit link 1"
    const linkNum = raw.match(/\b(?:open|click|visit|follow|go\s+to)\s+(?:link\s*)?#?(\d{1,2})\b/i);
    if (linkNum && lastNavState.pageLinks.length > 0) {
      const idx = Number(linkNum[1]) - 1;
      if (idx >= 0 && idx < lastNavState.pageLinks.length) {
        return { isNav: true, url: lastNavState.pageLinks[idx].url, followTop: false, query: lastNavState.pageLinks[idx].text };
      }
    }

    // Bare domain navigation: "go to wikipedia.org" or "open docs.python.org/3/"
    const domainMatch = raw.match(/\b(?:go\s+to|open|visit|navigate\s+to|browse|read|check)\s+(?:https?:\/\/)?([a-z0-9.-]+\.[a-z]{2,}(?:\/[^\s]*)?)/i);
    if (domainMatch) {
      return { isNav: true, url: `https://${domainMatch[1]}`, followTop: false, query: raw };
    }

    // Search + read top page: "search for ...", "look up ...", "find ..."
    const searchIntent = /\b(search|look\s+up|google|browse|navigate|find\s+out|latest|news|current|today)\b/i.test(raw);
    return { isNav: searchIntent, url: '', followTop: true, query: raw };
  }

  async function runWebNavigation(userText, signal) {
    const nav = detectNavigationIntent(userText);
    const cleanedQuery = (nav.query || userText)
      .replace(/https?:\/\/[^\s]+/gi, ' ')
      .replace(/\b(search\s+(?:the\s+)?(?:web|internet|online)\s+(?:for|about)?|look\s+up|google|navigate\s+to|go\s+to|open\s+link\s*\d*)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 180);

    try {
      const resp = await fetch('/api/prismbot/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: cleanedQuery || nav.url,
          url: nav.url,
          maxResults: 5,
          followTop: nav.followTop,
        }),
        signal,
      });
      if (!resp.ok) return null;
      const data = await resp.json();

      if (data.visitedUrl) {
        lastNavState.visitedUrl = data.visitedUrl;
        lastNavState.pageTitle = data.pageTitle || data.visitedUrl;
        lastNavState.pageLinks = Array.isArray(data.pageLinks) ? data.pageLinks : [];
      }

      const sources = [];
      if (data.visitedUrl) {
        sources.push({ title: data.pageTitle || data.visitedUrl, uri: data.visitedUrl });
      }
      (data.results || []).forEach((r) => {
        if (r.url && !sources.some((s) => s.uri === r.url)) {
          sources.push({ title: r.title || r.url, uri: r.url });
        }
      });
      return { ...data, sources };
    } catch {
      return null;
    }
  }

  function formatWebNavigationAnswer(userText, webData, prefs) {
    const qTokens = tokenizeKeywords(userText);
    const out = [];

    if (webData.pageExcerpt) {
      out.push(`### 🌐 ${webData.pageTitle || webData.visitedUrl || 'Visited Page'}`);
      if (webData.metaDescription) {
        out.push(`*${webData.metaDescription}*`);
      }
      if (Array.isArray(webData.pageHeadings) && webData.pageHeadings.length > 0) {
        out.push(`**Sections:** ${webData.pageHeadings.slice(0, 6).join(' · ')}`);
      }
      const sentences = webData.pageExcerpt.split(/(?<=[.!?])\s+/).filter((s) => s.length > 25);
      const ranked = sentences
        .map((s) => ({ s, sc: scoreOverlap(qTokens, s) }))
        .sort((a, b) => b.sc - a.sc)
        .slice(0, prefs.concise ? 3 : 5)
        .map((x) => x.s);
      out.push(ranked.length ? ranked.join(' ') : webData.pageExcerpt.slice(0, 800));
    } else if (webData.wikiSummary) {
      const sentences = webData.wikiSummary.split(/(?<=[.!?])\s+/).filter(Boolean);
      out.push(sentences.slice(0, prefs.concise ? 2 : 4).join(' '));
    }

    if (Array.isArray(webData.results) && webData.results.length > 0) {
      out.push('**Search Results:**');
      out.push(
        webData.results
          .slice(0, prefs.concise ? 3 : 5)
          .map((r) => `- **[${r.title}](${r.url})**${r.snippet ? ` — ${r.snippet}` : ''}`)
          .join('\n')
      );
    }

    if (Array.isArray(webData.pageLinks) && webData.pageLinks.length > 0) {
      const navLinks = webData.pageLinks
        .slice(0, 6)
        .map((l, idx) => `${idx + 1}. [${l.text}](${l.url})`)
        .join('\n');
      out.push(`**Navigable Links** *(say "open link 1" to follow)*:\n${navLinks}`);
    }

    return out.join('\n\n');
  }

  // -------------------- Text Utilities & Built-In Knowledge --------------------
  function tryTextUtility(userText) {
    const raw = (userText || '').trim();
    const countMatch = raw.match(/^(?:count\s+(?:words|chars|characters|lines)|word\s+count)\s*[:\n]\s*([\s\S]+)$/i);
    if (countMatch) {
      const body = countMatch[1];
      const words = (body.match(/\S+/g) || []).length;
      const lines = body.split(/\r?\n/).length;
      return `**Text Stats:** \`${words}\` words · \`${body.length}\` characters · \`${lines}\` line(s)`;
    }

    const b64Enc = raw.match(/^(?:base64\s+encode|encode\s+base64)\s*[:\s]+([\s\S]+)$/i);
    if (b64Enc) {
      try {
        return `**Base64 Encoded:**\n\`\`\`\n${btoa(unescape(encodeURIComponent(b64Enc[1].trim())))}\n\`\`\``;
      } catch {
        return '';
      }
    }

    const b64Dec = raw.match(/^(?:base64\s+decode|decode\s+base64)\s*[:\s]+([A-Za-z0-9+/=]+)$/i);
    if (b64Dec) {
      try {
        return `**Base64 Decoded:**\n\`\`\`\n${decodeURIComponent(escape(atob(b64Dec[1].trim())))}\n\`\`\``;
      } catch {
        return '⚠️ Invalid Base64 input.';
      }
    }

    const jsonInline = raw.match(/^(?:format|validate|pretty)\s+json\s*[:\n]\s*([\s\S]+)$/i);
    if (jsonInline) {
      try {
        return `**Valid JSON:**\n\`\`\`json\n${JSON.stringify(JSON.parse(jsonInline[1].trim()), null, 2)}\n\`\`\``;
      } catch (err) {
        return `⚠️ **Invalid JSON:** \`${err.message}\``;
      }
    }

    return '';
  }

  const CONCEPT_KB = [
    {
      keys: ['oauth', 'oauth 2', 'oauth2'],
      title: 'OAuth 2.0',
      tldr: 'OAuth 2.0 lets an app access your data on another service without ever seeing your password.',
      analogy: 'Like a **hotel keycard**: the front desk verifies your ID once and issues a limited key that only opens your room until checkout.',
      steps: ['**Redirect** with requested scopes', '**User Consent**', '**Token Exchange**', '**Bearer API Calls** until expiry'],
    },
    {
      keys: ['rest', 'rest api', 'http'],
      title: 'REST APIs & HTTP',
      tldr: 'REST APIs exchange structured JSON data over standard HTTP verbs (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`).',
      analogy: 'Like ordering at a restaurant: you send a structured request to the waiter and receive a JSON meal back.',
      steps: ['`GET` reads data', '`POST` creates resources', '`PUT/PATCH` updates', '`DELETE` removes; status codes (`200`, `400`, `401`, `404`, `500`) report the outcome'],
    },
    {
      keys: ['async', 'await', 'promise', 'promises'],
      title: 'Async / Await & Promises',
      tldr: '`async/await` lets non-blocking operations (like network requests) read cleanly top-to-bottom without freezing the UI.',
      analogy: 'Like getting a restaurant buzzer: you stay free to do other things until your order is ready.',
      steps: ['A **Promise** is `pending`, `fulfilled`, or `rejected`', '`async` functions always return a Promise', '`await` pauses only that function until settled'],
    },
    {
      keys: ['git', 'github', 'branch', 'merge'],
      title: 'Git Version Control',
      tldr: 'Git saves snapshots (commits) of your project so you can work on isolated branches and merge safely.',
      analogy: 'Like save slots in a game—branch off to experiment, and merge back when ready.',
      steps: ['`git status` & `git diff`', '`git switch -c feature`', '`git add . && git commit -m "..."`', '`git pull --rebase` / `git merge`'],
    },
    {
      keys: ['docker', 'container', 'containers'],
      title: 'Docker & Containers',
      tldr: 'Docker packages an app with its exact runtime and dependencies into a portable container that runs identically everywhere.',
      analogy: 'Like a standardized shipping container handled the same way by every port.',
      steps: ['**Dockerfile** (recipe)', '**Image** (built snapshot)', '**Container** (running instance)'],
    },
    {
      keys: ['sql', 'nosql', 'database'],
      title: 'SQL vs. NoSQL',
      tldr: 'SQL databases store relational tables with strict schemas; NoSQL stores flexible documents or key-value pairs.',
      analogy: 'SQL is a strict relational spreadsheet; NoSQL is a folder of flexible JSON notes.',
      steps: ['Use **SQL** (PostgreSQL, SQLite) for joins & transactions', 'Use **NoSQL** (MongoDB, Redis) for flexible schemas & caching'],
    },
    {
      keys: ['big o', 'big-o', 'time complexity'],
      title: 'Big-O Complexity',
      tldr: 'Big-O measures how runtime or memory scales as input size `n` grows.',
      analogy: 'Scanning every page of a phonebook is `O(n)`; halving it each step (binary search) is `O(log n)`.',
      steps: ['`O(1)` Constant', '`O(log n)` Logarithmic', '`O(n)` Linear', '`O(n log n)` Merge/Timsort', '`O(n²)` Quadratic'],
    },
    {
      keys: ['dns', 'domain'],
      title: 'How DNS Works',
      tldr: 'DNS translates human domain names (`example.com`) into IP addresses.',
      analogy: 'It is the internet’s phonebook.',
      steps: ['Check browser/OS cache', 'Query Recursive Resolver → Root → TLD → Authoritative NS', 'Return IP so the browser connects'],
    },
    {
      keys: ['cors', 'cross-origin'],
      title: 'CORS (Cross-Origin Resource Sharing)',
      tldr: 'CORS is a browser security policy controlling which external origins can read a server’s response.',
      analogy: 'A security desk checking whether an outside visitor is on the host’s guest list.',
      steps: ['Browser sends `Origin` header', 'Fix on the **server** with `Access-Control-Allow-Origin` or a backend proxy'],
    },
    {
      keys: ['machine learning', 'neural network', 'llm'],
      title: 'Machine Learning & Neural Networks',
      tldr: 'Machine learning trains mathematical models on examples to recognize patterns and make predictions without hard-coded rules.',
      analogy: 'Like teaching a child to recognize dogs by showing thousands of labeled photos until they learn the features.',
      steps: ['Collect & clean data', 'Train weights via loss minimization (gradient descent)', 'Evaluate on unseen test data'],
    },
  ];

  function tryConceptOrComparison(userText, prefs) {
    const lower = userText.toLowerCase();
    for (const c of CONCEPT_KB) {
      if (c.keys.some((k) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(lower))) {
        const parts = [`### ${c.title}`, c.tldr];
        if (!prefs.concise || prefs.tutor) parts.push(`**Analogy:** ${c.analogy}`);
        parts.push('**Key Points:**\n' + c.steps.map((s) => `- ${s}`).join('\n'));
        return parts.join('\n\n');
      }
    }

    const vsMatch = userText.match(/\b([a-zA-Z0-9 .+#-]{2,24})\s+vs\.?\s+([a-zA-Z0-9 .+#-]{2,24})\b/i);
    if (vsMatch) {
      const a = vsMatch[1].trim();
      const b = vsMatch[2].trim();
      return (
        `### ${a} vs. ${b}\n\n` +
        `| Dimension | ${a} | ${b} |\n| --- | --- | --- |\n` +
        `| **Best For** | Structured/core ${a} workflows | Flexible/specialized ${b} workflows |\n` +
        `| **Trade-off** | Check ecosystem & learning curve | Check performance & maintenance |\n\n` +
        '*Check **🌐 Internet** for live benchmarks and up-to-date comparisons!*'
      );
    }

    return '';
  }

  function tryCodingAnswer(userText, prefs) {
    const lower = userText.toLowerCase();
    if (!/\b(code|script|function|program|write|build|implement|debug|fix|error|bug|regex|query|sql|python|javascript|typescript|html|css|bash|powershell)\b/i.test(lower)) {
      return '';
    }

    if (/\b(cannot read propert|undefined is not|typeerror|null)\b/i.test(lower)) {
      return (
        '### Fixing `TypeError` / `undefined` Access\n\n' +
        '```javascript\nconst value = obj?.nested?.field ?? "fallback";\n```\n\n' +
        '- Guard async data before reading properties (`if (!data) return;`).'
      );
    }

    const lang = prefs.preferredLang || (/\bpython\b/i.test(lower) ? 'python' : /\bsql\b/i.test(lower) ? 'sql' : /\bhtml|css\b/i.test(lower) ? 'html' : 'javascript');
    if (/\b(organize|downloads|folder|files|sort files)\b/i.test(lower)) {
      return (
        '### Python File Organizer\n\n' +
        '```python\nfrom pathlib import Path\nimport shutil\n\nCATEGORIES = {\n    "Images": {".png", ".jpg", ".jpeg", ".gif", ".webp"},\n    "Documents": {".pdf", ".docx", ".txt", ".md", ".csv"},\n    "Archives": {".zip", ".tar", ".gz", ".7z"},\n    "Code": {".py", ".js", ".ts", ".html", ".css", ".json"},\n}\n\ndef organize_folder(target: Path) -> None:\n    for item in target.iterdir():\n        if not item.is_file():\n            continue\n        folder = next((k for k, exts in CATEGORIES.items() if item.suffix.lower() in exts), "Other")\n        dest = target / folder\n        dest.mkdir(exist_ok=True)\n        shutil.move(str(item), str(dest / item.name))\n\nif __name__ == "__main__":\n    organize_folder(Path.home() / "Downloads")\n```'
      );
    }
    if (lang === 'sql') {
      return '```sql\nSELECT id, name, created_at\nFROM items\nWHERE status = \'active\'\nORDER BY created_at DESC\nLIMIT 25;\n```';
    }
    if (lang === 'python') {
      return '```python\ndef process(items: list[str]) -> list[str]:\n    return list(dict.fromkeys(s.strip() for s in items if s.strip()))\n```';
    }
    if (lang === 'typescript') {
      return '```typescript\nexport async function fetchJson<T>(url: string): Promise<T> {\n  const res = await fetch(url);\n  if (!res.ok) throw new Error(`HTTP ${res.status}`);\n  return (await res.json()) as T;\n}\n```';
    }
    return '```javascript\nexport function runTask(input) {\n  const cleaned = String(input ?? "").trim();\n  return cleaned ? { ok: true, result: cleaned } : { ok: false, error: "Empty input" };\n}\n```';
  }

  function tryWritingOrFollowUp(userText, history, prefs) {
    const lower = userText.toLowerCase();
    const lastBot = [...history].reverse().find((m) => m.role === 'assistant')?.text || '';

    if (lastBot && /\b(shorter|summarize|tldr|tl;dr|bullet|bullets)\b/i.test(lower) && userText.length < 60) {
      const sents = lastBot.replace(/[#*`>]/g, '').split(/(?<=[.!?])\s+/).filter((s) => s.length > 15);
      return '**Summary:**\n' + sents.slice(0, 3).map((s) => `- ${s.trim()}`).join('\n');
    }

    if (/\b(email|follow[- ]?up|cover letter|message|apology|thank you)\b/i.test(lower)) {
      const isInterview = /interview/i.test(lower);
      return (
        `### ${isInterview ? 'Post-Interview Follow-Up Email' : 'Email Draft'}\n\n` +
        `**Subject:** ${isInterview ? 'Thank you — [Role Title] interview' : 'Following up on [Topic]'}\n\n` +
        `Hi [Name],\n\n` +
        (isInterview
          ? `Thank you for speaking with me about the **[Role Title]** role. I enjoyed discussing **[specific topic]** and look forward to next steps.`
          : `Hope you're doing well! Reaching out about **${userText.slice(0, 70).trim()}**.\n\n- **Update:** [Key point]\n- **Next step:** [Proposed time]`) +
        `\n\nBest,\n[Your Name]`
      );
    }

    if (/\b(ideas|brainstorm|projects|plan|checklist|schedule|roadmap|steps)\b/i.test(lower)) {
      return (
        '### Actionable Plan\n\n' +
        '1. **Define the core goal** in one sentence.\n' +
        '2. **Build the smallest working slice** first.\n' +
        '3. **Test edge cases** and refine UX.\n' +
        '4. **Ship & iterate** based on real feedback.'
      );
    }

    return '';
  }

  // -------------------- Independent PrismBot Stream Runner --------------------
  async function runChatStream({ chat, assistantMsg, signal, runtime }) {
    const history = chat.messages.slice(0, -1);
    const lastUserMsg = [...history].reverse().find((m) => m.role === 'user');
    const userText = (lastUserMsg?.text || '').trim();
    const internetEnabled = Boolean(runtime.useSearchGrounding);
    const prefs = parseTrainingPreferences(runtime.settings?.prismbotTraining || '');

    const logThought = (line) => {
      if (!runtime.showThinking) return;
      runtime.appendThoughtChunk(assistantMsg, line + '\n');
      runtime.updateStreamingMessageDOM(assistantMsg);
    };

    logThought(`1. PrismBot 1.0 analyzing request${internetEnabled ? ' (Internet enabled)' : ''}...`);

    // Handle in-chat training: "remember that ..." / "learn that ..."
    const learnMatch = userText.match(/^(?:remember|learn)\s+(?:that\s+)?(.{4,260})$/i);
    if (learnMatch) {
      const fact = learnMatch[1].trim();
      saveLearnedFact(fact);
      logThought(`2. Saved new training fact: "${fact}"`);
      runtime.markThinkingDone(assistantMsg);
      const reply = `Got it — I've learned that:\n> **${fact}**\n\nI will remember and apply this in future conversations.`;
      for (const tok of reply.split(/(\s+)/)) {
        if (signal.aborted) break;
        assistantMsg.text += tok;
        runtime.updateStreamingMessageDOM(assistantMsg);
        await new Promise((r) => setTimeout(r, 10));
      }
      return;
    }

    const matchedMemory = findMatchingMemory(userText, prefs, runtime.dotMemory || []);
    if (matchedMemory.length > 0) {
      logThought(`2. Retrieved ${matchedMemory.length} matching training/memory rule(s).`);
    }

    const localTools = runLocalTools(userText);
    localTools.forEach((t) => logThought(`• Tool [${t.tool}] → ${t.result}`));

    const textUtilOut = tryTextUtility(userText);
    const attachmentReports = await inspectAttachments(history, userText);
    if (attachmentReports.length > 0) {
      logThought(`• Analyzed ${attachmentReports.length} attached file(s) locally.`);
    }

    const navIntent = detectNavigationIntent(userText);
    let webData = null;
    let navBlockedNotice = '';
    if (internetEnabled) {
      logThought(navIntent.url ? `3. Navigating to ${navIntent.url}...` : '3. Searching the live web & reading top page...');
      webData = await runWebNavigation(userText, signal);
      if (webData?.sources?.length > 0) {
        assistantMsg.sources = webData.sources;
        logThought(`   Loaded ${webData.sources.length} web source(s)${webData.pageLinks?.length ? ` and ${webData.pageLinks.length} navigable link(s)` : ''}.`);
      } else {
        logThought('   No live web content returned.');
      }
    } else if (navIntent.isNav) {
      navBlockedNotice =
        '🌐 **Internet access is currently unchecked.** Check the **🌐 Internet** box in the composer toolbar below if you want me to search the web or navigate to that page.';
    }

    const sections = [];
    updateRollingSummary(chat);
    if (navBlockedNotice) {
      sections.push(navBlockedNotice);
    } else {
      const taskTier = detectTaskTier(userText, attachmentReports);
      const groundedSystemPrompt = buildGroundedSystemPrompt(
        runtime,
        prefs,
        matchedMemory,
        localTools,
        attachmentReports,
        webData,
        chat.prismbotSummary || '',
        internetEnabled
      );

      if (runtime.settings && runtime.settings.prismbotWebGpu === true && isDesktopWebGpuEligible()) {
        const webGpuOk = await streamDesktopWebGpu({
          chat,
          assistantMsg,
          signal,
          runtime,
          systemPrompt: groundedSystemPrompt,
          logThought,
          internetEnabled,
        });
        if (webGpuOk) {
          runtime.markThinkingDone(assistantMsg);
          return;
        }
      }

      const serverOk = await streamServerOpenWeights({
        chat,
        assistantMsg,
        signal,
        runtime,
        systemPrompt: groundedSystemPrompt,
        logThought,
        taskTier,
        internetEnabled,
      });
      if (serverOk) {
        runtime.markThinkingDone(assistantMsg);
        return;
      }
    }

    if (localTools.length > 0) {
      sections.push(localTools.map((t) => `**${t.tool}:** \`${t.result}\``).join('\n\n'));
    }
    if (textUtilOut) {
      sections.push(textUtilOut);
    }
    if (attachmentReports.length > 0) {
      sections.push(attachmentReports.join('\n\n'));
    }
    if (webData && (webData.pageExcerpt || webData.wikiSummary || webData.results?.length > 0)) {
      sections.push(formatWebNavigationAnswer(userText, webData, prefs));
    } else if (navBlockedNotice) {
      sections.push(navBlockedNotice);
    }

    const domainAnswer =
      tryConceptOrComparison(userText, prefs) ||
      tryCodingAnswer(userText, prefs) ||
      tryWritingOrFollowUp(userText, history, prefs);

    if (domainAnswer && (!webData || (!webData.pageExcerpt && !webData.wikiSummary))) {
      sections.push(domainAnswer);
    }

    if (matchedMemory.length > 0 && sections.length === 0) {
      sections.push('**From your PrismBot Training & Memory:**\n' + matchedMemory.map((m) => `- ${m}`).join('\n'));
    }

    if (sections.length === 0) {
      if (/^(hi|hello|hey|yo|sup|good\s+(morning|afternoon|evening))\b/i.test(userText)) {
        sections.push(
          "Hey! I'm **PrismBot 1.0** — your independent built-in AI model (no API key needed).\n\n" +
            '- **Files**: Attach CSV, JSON, code, logs, Markdown, PDF, or images and ask me to inspect, summarize, or find bugs.\n' +
            '- **Internet Navigation**: Check **🌐 Internet** and ask me to search or `go to example.com` (then say `open link 2` to browse deeper).\n' +
            '- **Tools & Training**: Ask math/stats/unit questions, or teach me anytime with `remember that ...`.'
        );
      } else {
        sections.push(
          `### PrismBot 1.0\n\n` +
            `I processed: **“${userText.slice(0, 140)}”**\n\n` +
            '- Check **🌐 Internet** if you want me to search the web or navigate to a URL.\n' +
            '- Attach a file (code, CSV, JSON, text, image) to inspect it, or ask for code, explanations, math, or drafts.'
        );
      }
    }

    const finalReply = sections.join('\n\n');
    assistantMsg.prismbotBrain = 'builtin';
    assistantMsg.prismbotModel = 'PrismBot 1.0';
    runtime.markThinkingDone(assistantMsg);

    for (const tok of finalReply.split(/(\s+)/)) {
      if (signal.aborted) break;
      assistantMsg.text += tok;
      runtime.updateStreamingMessageDOM(assistantMsg);
      await new Promise((r) => setTimeout(r, 10));
    }
  }

  let webLlmEngine = null;
  let webLlmModelId = '';
  let webLlmStatus = {
    loading: false,
    loaded: false,
    progress: 0,
    text: '',
    modelId: '',
  };

  function emitWebGpuStatus(patch) {
    webLlmStatus = { ...webLlmStatus, ...patch };
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('prismbot:webgpu-progress', { detail: { ...webLlmStatus } }));
    }
  }

  function getDesktopWebGpuStatus() {
    return { ...webLlmStatus };
  }

  async function unloadDesktopWebGpu() {
    try {
      if (webLlmEngine && typeof webLlmEngine.unload === 'function') {
        await webLlmEngine.unload();
      }
    } catch {}
    webLlmEngine = null;
    webLlmModelId = '';
    emitWebGpuStatus({ loading: false, loaded: false, progress: 0, text: 'Unloaded', modelId: '' });
  }

  function isDesktopWebGpuEligible() {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    if (!navigator.gpu) return false;
    const ua = navigator.userAgent || '';
    if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)) return false;
    if (navigator.maxTouchPoints > 1 && /Macintosh/i.test(ua)) return false;
    if (window.matchMedia && (window.matchMedia('(max-width: 768px)').matches || window.matchMedia('(pointer: coarse)').matches)) {
      return false;
    }
    return true;
  }

  function detectTaskTier(userText, attachmentReports) {
    const text = String(userText || '');
    if (text.length > 280 || (attachmentReports && attachmentReports.length > 0)) return 'strong';
    if (/\b(code|debug|refactor|architecture|algorithm|implement|typescript|python|javascript|sql|proof|derive|compare|analyze)\b/i.test(text)) {
      return 'strong';
    }
    return 'fast';
  }

  function buildGroundedSystemPrompt(
    runtime,
    prefs,
    matchedMemory,
    localTools,
    attachmentReports,
    webData,
    rollingSummary = '',
    internetEnabled = false
  ) {
    const parts = [
      'You are PrismBot, an independent, helpful, and concise AI assistant built into PrismChat (separate from Gemini).',
    ];
    if (runtime.settings?.systemPrompt) {
      parts.push(`User System Prompt:\n${runtime.settings.systemPrompt}`);
    }
    if (runtime.settings?.prismbotTraining || prefs.customRules) {
      parts.push(`PrismBot Training Rules:\n${runtime.settings?.prismbotTraining || prefs.customRules}`);
    }
    if (rollingSummary) {
      parts.push(`Earlier Conversation Summary:\n${rollingSummary}`);
    }
    if (matchedMemory.length > 0) {
      parts.push('Relevant Memory:\n' + matchedMemory.map((m) => `- ${m}`).join('\n'));
    }
    if (localTools.length > 0) {
      parts.push('Local Tool Results:\n' + localTools.map((t) => `- ${t.tool}: ${t.result}`).join('\n'));
    }
    if (attachmentReports.length > 0) {
      parts.push('Attached File Analysis:\n' + attachmentReports.join('\n\n').slice(0, 7500));
    }
    if (webData && (webData.pageExcerpt || webData.wikiSummary || webData.results?.length > 0)) {
      const webParts = [];
      if (webData.pageTitle || webData.pageUrl) {
        webParts.push(`Visited Page: ${webData.pageTitle || ''} (${webData.pageUrl || ''})`);
      }
      if (webData.pageExcerpt) webParts.push(`Page Excerpt:\n${webData.pageExcerpt.slice(0, 3500)}`);
      if (webData.wikiSummary) webParts.push(`Reference Summary:\n${webData.wikiSummary.slice(0, 1500)}`);
      if (webData.results?.length > 0) {
        webParts.push(
          'Search Results (cite inline as [1], [2], etc.):\n' +
            webData.results.slice(0, 5).map((r, i) => `[${i + 1}] ${r.title} (${r.url}): ${r.snippet || ''}`).join('\n')
        );
      }
      parts.push('Live Web Context:\n' + webParts.join('\n\n'));
    }
    const toolLines = ['<tool name="calc">expression</tool>'];
    if (internetEnabled) {
      toolLines.unshift('<tool name="web_search">query</tool>', '<tool name="open_url">https://...</tool>');
    }
    parts.push(
      `Optional Tool Calling: Only if you need extra data you don't have yet, output a single tag by itself: ${toolLines.join(' or ')}. Otherwise answer directly.`
    );
    return parts.join('\n\n');
  }

  function mergeSources(existing, incoming) {
    const out = Array.isArray(existing) ? [...existing] : [];
    const seen = new Set(out.map((s) => s.url));
    for (const s of incoming || []) {
      if (s && s.url && !seen.has(s.url)) {
        seen.add(s.url);
        out.push(s);
      }
    }
    return out;
  }

  async function executeModelToolCall(rawOutput, internetEnabled, assistantMsg, signal, logThought) {
    const m = String(rawOutput || '').match(/<tool\s+name=["'](web_search|open_url|calc)["']\s*>([\s\S]*?)<\/tool>/i);
    if (!m) return null;
    const toolName = m[1].toLowerCase();
    const arg = m[2].trim();
    if (!arg) return null;

    if (toolName === 'calc') {
      const val = evaluateMathExpression(arg);
      logThought(`   Agent tool [calc] "${arg}" → ${val !== null ? val : 'invalid'}`);
      return val !== null ? `Tool [calc] result for "${arg}": ${val}` : `Tool [calc] could not evaluate "${arg}".`;
    }

    if ((toolName === 'web_search' || toolName === 'open_url') && internetEnabled) {
      logThought(`   Agent tool [${toolName}] → ${arg}`);
      const queryInput = toolName === 'open_url' ? `open ${arg}` : `search for ${arg}`;
      const navData = await runWebNavigation(queryInput, signal);
      if (navData?.sources?.length > 0) {
        assistantMsg.sources = mergeSources(assistantMsg.sources, navData.sources);
      }
      const parts = [];
      if (navData?.pageTitle || navData?.pageUrl) {
        parts.push(`Page: ${navData.pageTitle || ''} (${navData.pageUrl || ''})`);
      }
      if (navData?.pageExcerpt) {
        parts.push(`Excerpt:\n${navData.pageExcerpt.slice(0, 2200)}`);
      }
      if (navData?.results?.length > 0) {
        parts.push(
          'Results:\n' +
            navData.results.slice(0, 4).map((r, i) => `[${i + 1}] ${r.title} (${r.url}): ${r.snippet || ''}`).join('\n')
        );
      }
      return parts.join('\n\n') || `Tool [${toolName}] returned no results for "${arg}".`;
    }
    return null;
  }

  async function streamDesktopWebGpu({ chat, assistantMsg, signal, runtime, systemPrompt, logThought, internetEnabled = false }) {
    if (!isDesktopWebGpuEligible()) return false;
    const targetModel = runtime.settings?.prismbotWebGpuModel || 'Llama-3.2-1B-Instruct-q4f16_1-MLC';
    try {
      logThought(`4. Starting desktop WebGPU model (${targetModel})...`);
      emitWebGpuStatus({ loading: true, loaded: false, progress: 0, text: `Loading ${targetModel}...`, modelId: targetModel });
      const webllm = await import('https://esm.run/@mlc-ai/web-llm');
      if (signal.aborted) return true;

      if (!webLlmEngine || webLlmModelId !== targetModel) {
        let lastPct = -1;
        webLlmEngine = await webllm.CreateMLCEngine(targetModel, {
          initProgressCallback: (report) => {
            const pct = Math.round((report.progress || 0) * 100);
            emitWebGpuStatus({
              loading: pct < 100,
              loaded: pct >= 100,
              progress: pct,
              text: report.text || `${pct}%`,
              modelId: targetModel,
            });
            if (pct !== lastPct && (pct % 10 === 0 || pct === 100)) {
              lastPct = pct;
              logThought(`   WebGPU model: ${report.text || `${pct}%`}`);
            }
          },
        });
        webLlmModelId = targetModel;
      }
      emitWebGpuStatus({ loading: false, loaded: true, progress: 100, text: `Ready (${targetModel})`, modelId: targetModel });

      if (signal.aborted) return true;
      const turnMessages = [{ role: 'system', content: systemPrompt }];
      for (const m of (chat.messages || []).slice(-12)) {
        if (!m || m.id === assistantMsg.id) continue;
        const text = (m.text || '').trim();
        if (!text) continue;
        turnMessages.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: text });
      }

      assistantMsg.prismbotBrain = 'webgpu';
      assistantMsg.prismbotModel = targetModel;

      for (let turn = 0; turn < 2; turn++) {
        let turnText = '';
        const chunks = await webLlmEngine.chat.completions.create({
          messages: turnMessages,
          temperature: runtime.settings?.temperature ?? 0.6,
          stream: true,
        });

        runtime.markThinkingDone(assistantMsg);
        for await (const chunk of chunks) {
          if (signal.aborted) break;
          const delta = chunk.choices?.[0]?.delta?.content || '';
          if (delta) {
            turnText += delta;
            if (!turnText.trimStart().startsWith('<tool')) {
              assistantMsg.text = turnText;
              runtime.updateStreamingMessageDOM(assistantMsg);
            }
          }
        }
        if (signal.aborted) return true;

        const obs = turn === 0 ? await executeModelToolCall(turnText, internetEnabled, assistantMsg, signal, logThought) : null;
        if (obs) {
          assistantMsg.text = '';
          runtime.updateStreamingMessageDOM(assistantMsg);
          turnMessages.push({ role: 'assistant', content: turnText });
          turnMessages.push({ role: 'user', content: `Tool observation:\n${obs}\n\nNow write your final answer.` });
          continue;
        }
        assistantMsg.text = turnText;
        runtime.updateStreamingMessageDOM(assistantMsg);
        break;
      }
      return Boolean(assistantMsg.text.trim()) || signal.aborted;
    } catch (err) {
      emitWebGpuStatus({ loading: false, loaded: Boolean(webLlmEngine), progress: webLlmEngine ? 100 : 0, text: err?.message || 'WebGPU error', modelId: webLlmModelId });
      logThought(`   Desktop WebGPU unavailable (${err?.message || err}), falling back...`);
      return false;
    }
  }

  async function streamServerOpenWeights({
    chat,
    assistantMsg,
    signal,
    runtime,
    systemPrompt,
    logThought,
    taskTier = 'fast',
    internetEnabled = false,
  }) {
    try {
      const payloadMessages = (chat.messages || [])
        .filter((m) => m && m.id !== assistantMsg.id)
        .slice(-16)
        .map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          text: m.text || '',
          attachments: m.role === 'user' ? m.attachments || [] : [],
        }));

      for (let turn = 0; turn < 3; turn++) {
        const resp = await fetch('/api/prismbot/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({
            systemPrompt,
            temperature: runtime.settings?.temperature ?? 0.6,
            showThinking: Boolean(runtime.showThinking),
            taskTier,
            messages: payloadMessages,
          }),
        });

        if (!resp.ok) return false;
        const ct = (resp.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('application/json')) {
          await resp.json().catch(() => ({}));
          return false;
        }

        if (turn === 0) logThought('4. Streaming from PrismBot server open-weights model...');
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let streamError = '';
        let turnText = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === '[DONE]') continue;
            try {
              const parsed = JSON.parse(payload);
              if (parsed.meta) {
                assistantMsg.prismbotBrain = parsed.meta.brain || 'server';
                assistantMsg.prismbotModel = parsed.meta.model || '';
              }
              if (parsed.thought) {
                runtime.appendThoughtChunk(assistantMsg, parsed.thought);
              }
              if (parsed.text) {
                turnText += parsed.text;
                if (!turnText.trimStart().startsWith('<tool')) {
                  if (!assistantMsg.text) runtime.markThinkingDone(assistantMsg);
                  assistantMsg.text = turnText;
                  runtime.updateStreamingMessageDOM(assistantMsg);
                }
              }
              if (parsed.error) {
                streamError = parsed.error;
              }
            } catch {}
          }
        }

        if (signal.aborted) return true;
        const obs = turn < 2 ? await executeModelToolCall(turnText, internetEnabled, assistantMsg, signal, logThought) : null;
        if (obs) {
          assistantMsg.text = '';
          runtime.updateStreamingMessageDOM(assistantMsg);
          payloadMessages.push({ role: 'assistant', text: turnText, attachments: [] });
          payloadMessages.push({ role: 'user', text: `Tool observation:\n${obs}\n\nNow write your final answer with citations where appropriate.`, attachments: [] });
          continue;
        }

        if (turnText.trim()) {
          assistantMsg.text = turnText;
          runtime.updateStreamingMessageDOM(assistantMsg);
          return true;
        }
        if (streamError) {
          logThought(`   Server model error (${streamError}), using built-in fallback...`);
        }
        return false;
      }
      return Boolean(assistantMsg.text.trim());
    } catch (err) {
      if (signal.aborted) return true;
      logThought(`   Server open-weights unavailable (${err?.message || err}), using built-in fallback...`);
      return false;
    }
  }

  window.PrismBot = {
    runChatStream,
    runLocalTools,
    runWebNavigation,
    evaluateMathExpression,
    isDesktopWebGpuEligible,
    getLearnedFacts: loadLearnedFacts,
    addLearnedFact: saveLearnedFact,
    deleteLearnedFact,
    clearLearnedFacts,
    unloadDesktopWebGpu,
    getDesktopWebGpuStatus,
  };
})();
