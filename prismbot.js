/* ==========================================================================
   PrismBot 2.0 — Independent Built-In AI Model
   Semantic NLP + Multi-Turn Memory + Algebra/Units/Date/Finance Engine +
   Deep File Intelligence + Live Web Navigator + Code Synthesis & Knowledge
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
    'give', 'show', 'explain', 'help', 'want', 'need', 'make', 'get', 'use', 'using',
  ]);

  // -------------------- Semantic NLP & Stemming --------------------
  function normalizeToken(word) {
    let w = String(word || '').toLowerCase().trim();
    if (w.length <= 3) return w;
    if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
    if (w.endsWith('tion') && w.length > 6) return w.slice(0, -4);
    if (w.endsWith('ment') && w.length > 6) return w.slice(0, -4);
    if (w.endsWith('ing') && w.length > 5) return w.slice(0, -3);
    if (w.endsWith('ed') && w.length > 4) return w.slice(0, -2);
    if (w.endsWith('ly') && w.length > 4) return w.slice(0, -2);
    if (w.endsWith('es') && w.length > 4 && !w.endsWith('ses')) return w.slice(0, -2);
    if (w.endsWith('s') && !w.endsWith('ss') && w.length > 3) return w.slice(0, -1);
    return w;
  }

  function tokenizeRaw(text) {
    return (String(text || '').toLowerCase().match(/[a-z0-9_+#.-]{2,}/g) || []).filter(
      (w) => !STOPWORDS.has(w)
    );
  }

  function tokenizeKeywords(text) {
    const raw = tokenizeRaw(text);
    const out = [];
    for (const w of raw) {
      out.push(normalizeToken(w));
    }
    return out;
  }

  function getBigrams(tokens) {
    const out = [];
    for (let i = 0; i < tokens.length - 1; i++) {
      out.push(`${tokens[i]} ${tokens[i + 1]}`);
    }
    return out;
  }

  function scoreOverlap(queryTokens, candidateText) {
    if (!queryTokens.length || !candidateText) return 0;
    const candRaw = tokenizeRaw(candidateText);
    const candStem = candRaw.map(normalizeToken);
    if (!candStem.length) return 0;

    const candSet = new Set(candStem);
    const qStem = queryTokens.map(normalizeToken);
    let hits = 0;
    for (const qt of qStem) {
      if (candSet.has(qt)) hits++;
    }
    const base = hits / Math.sqrt(qStem.length * Math.max(1, candSet.size));

    // Bigram phrase boost
    let bigramBonus = 0;
    if (qStem.length >= 2 && candStem.length >= 2) {
      const candBigrams = new Set(getBigrams(candStem));
      for (const bg of getBigrams(qStem)) {
        if (candBigrams.has(bg)) bigramBonus += 0.25;
      }
    }
    return base + Math.min(0.5, bigramBonus);
  }

  // -------------------- Scientific Math & Stats Evaluator --------------------
  const MATH_CONSTANTS = {
    pi: Math.PI,
    e: Math.E,
    tau: Math.PI * 2,
    phi: (1 + Math.sqrt(5)) / 2,
  };

  const MATH_FUNCS = {
    sqrt: { fn: Math.sqrt, arity: 1 },
    cbrt: { fn: Math.cbrt, arity: 1 },
    sin: { fn: Math.sin, arity: 1 },
    cos: { fn: Math.cos, arity: 1 },
    tan: { fn: Math.tan, arity: 1 },
    asin: { fn: Math.asin, arity: 1 },
    acos: { fn: Math.acos, arity: 1 },
    atan: { fn: Math.atan, arity: 1 },
    abs: { fn: Math.abs, arity: 1 },
    round: { fn: Math.round, arity: 1 },
    floor: { fn: Math.floor, arity: 1 },
    ceil: { fn: Math.ceil, arity: 1 },
    log: { fn: Math.log10, arity: 1 },
    log2: { fn: Math.log2, arity: 1 },
    ln: { fn: Math.log, arity: 1 },
    exp: { fn: Math.exp, arity: 1 },
    pow: { fn: Math.pow, arity: 2 },
    min: { fn: (...args) => Math.min(...args), arity: -1 },
    max: { fn: (...args) => Math.max(...args), arity: -1 },
  };

  function factorial(n) {
    if (!Number.isInteger(n) || n < 0 || n > 170) throw new Error('Invalid factorial');
    let res = 1;
    for (let i = 2; i <= n; i++) res *= i;
    return res;
  }

  function evaluateMathExpression(expr) {
    const cleaned = String(expr || '').replace(/,/g, (m, offset, str) => {
      // Preserve commas used as function argument separators; strip thousands separators like 1,000
      const prev = str[offset - 1];
      const next = str.slice(offset + 1, offset + 4);
      if (/\d/.test(prev) && /^\d{3}(?!\d)/.test(next)) return '';
      return ',';
    }).trim();
    if (!cleaned || cleaned.length > 220) return null;
    if (!/^[a-zA-Z0-9+\-*/%^!(),.\s]+$/.test(cleaned)) return null;

    const rawTokens = [];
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
        rawTokens.push({ type: 'num', value: val });
        continue;
      }
      if (/[a-zA-Z]/.test(ch)) {
        let ident = '';
        while (i < cleaned.length && /[a-zA-Z0-9]/.test(cleaned[i])) ident += cleaned[i++];
        const lower = ident.toLowerCase();
        if (Object.hasOwn(MATH_CONSTANTS, lower)) {
          rawTokens.push({ type: 'num', value: MATH_CONSTANTS[lower] });
        } else if (Object.hasOwn(MATH_FUNCS, lower)) {
          rawTokens.push({ type: 'fn', value: lower });
        } else {
          return null;
        }
        continue;
      }
      if ('+-*/%^!(),'.includes(ch)) {
        rawTokens.push({ type: 'op', value: ch });
        i++;
        continue;
      }
      return null;
    }
    if (!rawTokens.length) return null;

    // Insert implicit multiplication: 2(3+4), (2)(3), 3pi, 2sqrt(9), 3!(2)
    const tokens = [];
    for (let k = 0; k < rawTokens.length; k++) {
      const prev = rawTokens[k - 1];
      const cur = rawTokens[k];
      if (prev) {
        const prevCanEnd =
          prev.type === 'num' ||
          (prev.type === 'op' && (prev.value === ')' || prev.value === '!'));
        const curCanStart =
          cur.type === 'num' ||
          cur.type === 'fn' ||
          (cur.type === 'op' && cur.value === '(');
        if (prevCanEnd && curCanStart) {
          tokens.push({ type: 'op', value: '*' });
        }
      }
      tokens.push(cur);
    }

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
      return parsePostfix();
    }

    function parsePostfix() {
      let val = parsePrimary();
      while (peek()?.type === 'op' && peek().value === '!') {
        consume();
        val = factorial(val);
      }
      return val;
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
        const spec = MATH_FUNCS[fnName];
        if (peek()?.type !== 'op' || peek().value !== '(') throw new Error('Expected (');
        consume();
        const args = [];
        if (peek()?.type !== 'op' || peek().value !== ')') {
          args.push(parseExpr());
          while (peek()?.type === 'op' && peek().value === ',') {
            consume();
            args.push(parseExpr());
          }
        }
        if (peek()?.type !== 'op' || peek().value !== ')') throw new Error('Expected )');
        consume();
        if (spec.arity === -1 && args.length < 1) throw new Error('Expected at least 1 arg');
        if (spec.arity >= 0 && args.length !== spec.arity) throw new Error('Wrong arg count');
        return spec.fn(...args);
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

  function maskNonMathTokens(text) {
    return String(text || '')
      .replace(/\b\d{4}-\d{2}-\d{2}\b/g, (m) => ' '.repeat(m.length))
      .replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, (m) => ' '.repeat(m.length))
      .replace(/\bv?\d+\.\d+\.\d+(?:-[a-zA-Z0-9.]+)?\b/g, (m) => ' '.repeat(m.length))
      .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, (m) => ' '.repeat(m.length));
  }

  function extractMathExpressions(text) {
    const masked = maskNonMathTokens(text);
    const fnPattern = '(?:sqrt|cbrt|asin|acos|atan|sin|cos|tan|abs|round|floor|ceil|log2|log|ln|exp|pow|min|max|pi|tau|phi|e)';
    const exprRegex = new RegExp(
      `(?:${fnPattern}\\s*\\([^()]+(?:\\([^()]*\\)[^()]*)*\\)|[0-9(+-])(?:[0-9a-zA-Z+\\-*/%^!(),.\\s])*`,
      'gi'
    );
    const matches = masked.match(exprRegex) || [];
    const results = [];
    for (const rawCand of matches) {
      const cand = rawCand.replace(/[+\-*/%^,.\s]+$/, '').trim();
      if (!cand || cand.length < 2) continue;
      const hasOpOrFn = /[+\-*/%^!]/.test(cand) || new RegExp(`\\b${fnPattern}\\s*\\(`, 'i').test(cand);
      if (!hasOpOrFn) continue;
      // Avoid plain hyphenated words or single negative numbers without operators
      if (/^-\d+(?:\.\d+)?$/.test(cand)) continue;
      const val = evaluateMathExpression(cand);
      if (val !== null) {
        results.push({ expr: cand, value: val });
      }
    }
    return results;
  }

  // -------------------- Algebra & Equation Solver --------------------
  function parseLinearSide(sideStr) {
    // Parse an expression in x like "2x + 5 - x + 3" -> { coef, constant }
    const s = sideStr.replace(/\s+/g, '').replace(/-/g, '+-');
    const terms = s.split('+').filter(Boolean);
    let coef = 0;
    let constant = 0;
    for (const term of terms) {
      if (term.toLowerCase().includes('x')) {
        const m = term.match(/^([+-]?\d*(?:\.\d+)?)\*?x$/i);
        if (!m) return null;
        const cStr = m[1];
        const c = cStr === '' || cStr === '+' ? 1 : cStr === '-' ? -1 : Number(cStr);
        if (!Number.isFinite(c)) return null;
        coef += c;
      } else {
        const n = Number(term);
        if (!Number.isFinite(n)) return null;
        constant += n;
      }
    }
    return { coef, constant };
  }

  function parseQuadraticSide(sideStr) {
    const s = sideStr.replace(/\s+/g, '').replace(/-/g, '+-');
    const terms = s.split('+').filter(Boolean);
    let a = 0;
    let b = 0;
    let c = 0;
    for (const term of terms) {
      if (/x\^2/i.test(term)) {
        const m = term.match(/^([+-]?\d*(?:\.\d+)?)\*?x\^2$/i);
        if (!m) return null;
        const v = m[1] === '' || m[1] === '+' ? 1 : m[1] === '-' ? -1 : Number(m[1]);
        if (!Number.isFinite(v)) return null;
        a += v;
      } else if (/x/i.test(term)) {
        const m = term.match(/^([+-]?\d*(?:\.\d+)?)\*?x$/i);
        if (!m) return null;
        const v = m[1] === '' || m[1] === '+' ? 1 : m[1] === '-' ? -1 : Number(m[1]);
        if (!Number.isFinite(v)) return null;
        b += v;
      } else {
        const n = Number(term);
        if (!Number.isFinite(n)) return null;
        c += n;
      }
    }
    return { a, b, c };
  }

  function solveEquation(text) {
    const eqMatch = String(text || '').match(/(?:solve\s+)?([0-9xX+\-*/^().\s]+=[0-9xX+\-*/^().\s]+)/);
    if (!eqMatch) return null;
    const rawEq = eqMatch[1].trim();
    const parts = rawEq.split('=');
    if (parts.length !== 2) return null;
    const [lhsStr, rhsStr] = parts;
    if (!/x/i.test(rawEq)) return null;

    const round4 = (n) => Math.round(n * 10000) / 10000;

    if (/x\^2/i.test(rawEq)) {
      const L = parseQuadraticSide(lhsStr);
      const R = parseQuadraticSide(rhsStr);
      if (!L || !R) return null;
      const a = L.a - R.a;
      const b = L.b - R.b;
      const c = L.c - R.c;
      if (a === 0) {
        if (b === 0) return null;
        const x = round4(-c / b);
        return {
          equation: rawEq,
          solution: `x = ${x}`,
          steps: `Rearranging gives \`${b}x + ${c} = 0\`, so \`x = ${x}\`.`,
        };
      }
      const disc = b * b - 4 * a * c;
      if (disc > 0) {
        const x1 = round4((-b + Math.sqrt(disc)) / (2 * a));
        const x2 = round4((-b - Math.sqrt(disc)) / (2 * a));
        return {
          equation: rawEq,
          solution: `x = ${x1} or x = ${x2}`,
          steps: `Standard form: \`${a}x² + ${b}x + ${c} = 0\`, discriminant Δ = \`${round4(disc)}\` > 0 → two real roots: \`x₁ = ${x1}\`, \`x₂ = ${x2}\`.`,
        };
      } else if (disc === 0) {
        const x = round4(-b / (2 * a));
        return {
          equation: rawEq,
          solution: `x = ${x} (double root)`,
          steps: `Standard form: \`${a}x² + ${b}x + ${c} = 0\`, discriminant Δ = \`0\` → \`x = ${x}\`.`,
        };
      } else {
        const real = round4(-b / (2 * a));
        const imag = round4(Math.sqrt(-disc) / (2 * a));
        return {
          equation: rawEq,
          solution: `x = ${real} ± ${imag}i`,
          steps: `Standard form: \`${a}x² + ${b}x + ${c} = 0\`, discriminant Δ = \`${round4(disc)}\` < 0 → complex roots: \`${real} ± ${imag}i\`.`,
        };
      }
    }

    const L = parseLinearSide(lhsStr);
    const R = parseLinearSide(rhsStr);
    if (!L || !R) return null;
    const coef = L.coef - R.coef;
    const rhsVal = R.constant - L.constant;
    if (coef === 0) {
      return {
        equation: rawEq,
        solution: rhsVal === 0 ? 'Infinite solutions (identity)' : 'No solution',
        steps: rhsVal === 0 ? 'Both sides simplify identically.' : `Simplifies to \`0 = ${rhsVal}\`, which is impossible.`,
      };
    }
    const x = round4(rhsVal / coef);
    return {
      equation: rawEq,
      solution: `x = ${x}`,
      steps: `Collect x terms and constants: \`${coef}x = ${rhsVal}\` → \`x = ${rhsVal} / ${coef} = ${x}\`.`,
    };
  }

  // -------------------- Universal Dimensional Unit Converter --------------------
  const UNIT_REGISTRY = {
    // Length (base: meter)
    mm: { dim: 'length', factor: 0.001, label: 'mm' },
    millimeter: { dim: 'length', factor: 0.001, label: 'mm' },
    millimeters: { dim: 'length', factor: 0.001, label: 'mm' },
    cm: { dim: 'length', factor: 0.01, label: 'cm' },
    centimeter: { dim: 'length', factor: 0.01, label: 'cm' },
    centimeters: { dim: 'length', factor: 0.01, label: 'cm' },
    m: { dim: 'length', factor: 1, label: 'm' },
    meter: { dim: 'length', factor: 1, label: 'm' },
    meters: { dim: 'length', factor: 1, label: 'm' },
    metre: { dim: 'length', factor: 1, label: 'm' },
    metres: { dim: 'length', factor: 1, label: 'm' },
    km: { dim: 'length', factor: 1000, label: 'km' },
    kilometer: { dim: 'length', factor: 1000, label: 'km' },
    kilometers: { dim: 'length', factor: 1000, label: 'km' },
    in: { dim: 'length', factor: 0.0254, label: 'in' },
    inch: { dim: 'length', factor: 0.0254, label: 'in' },
    inches: { dim: 'length', factor: 0.0254, label: 'in' },
    ft: { dim: 'length', factor: 0.3048, label: 'ft' },
    foot: { dim: 'length', factor: 0.3048, label: 'ft' },
    feet: { dim: 'length', factor: 0.3048, label: 'ft' },
    yd: { dim: 'length', factor: 0.9144, label: 'yd' },
    yard: { dim: 'length', factor: 0.9144, label: 'yd' },
    yards: { dim: 'length', factor: 0.9144, label: 'yd' },
    mi: { dim: 'length', factor: 1609.344, label: 'mi' },
    mile: { dim: 'length', factor: 1609.344, label: 'mi' },
    miles: { dim: 'length', factor: 1609.344, label: 'mi' },

    // Mass (base: gram)
    mg: { dim: 'mass', factor: 0.001, label: 'mg' },
    g: { dim: 'mass', factor: 1, label: 'g' },
    gram: { dim: 'mass', factor: 1, label: 'g' },
    grams: { dim: 'mass', factor: 1, label: 'g' },
    kg: { dim: 'mass', factor: 1000, label: 'kg' },
    kilogram: { dim: 'mass', factor: 1000, label: 'kg' },
    kilograms: { dim: 'mass', factor: 1000, label: 'kg' },
    oz: { dim: 'mass', factor: 28.349523125, label: 'oz' },
    ounce: { dim: 'mass', factor: 28.349523125, label: 'oz' },
    ounces: { dim: 'mass', factor: 28.349523125, label: 'oz' },
    lb: { dim: 'mass', factor: 453.59237, label: 'lbs' },
    lbs: { dim: 'mass', factor: 453.59237, label: 'lbs' },
    pound: { dim: 'mass', factor: 453.59237, label: 'lbs' },
    pounds: { dim: 'mass', factor: 453.59237, label: 'lbs' },

    // Volume (base: liter)
    ml: { dim: 'volume', factor: 0.001, label: 'mL' },
    l: { dim: 'volume', factor: 1, label: 'L' },
    liter: { dim: 'volume', factor: 1, label: 'L' },
    liters: { dim: 'volume', factor: 1, label: 'L' },
    litre: { dim: 'volume', factor: 1, label: 'L' },
    litres: { dim: 'volume', factor: 1, label: 'L' },
    cup: { dim: 'volume', factor: 0.236588, label: 'cups' },
    cups: { dim: 'volume', factor: 0.236588, label: 'cups' },
    gal: { dim: 'volume', factor: 3.785411784, label: 'gal' },
    gallon: { dim: 'volume', factor: 3.785411784, label: 'gal' },
    gallons: { dim: 'volume', factor: 3.785411784, label: 'gal' },

    // Speed (base: m/s)
    'm/s': { dim: 'speed', factor: 1, label: 'm/s' },
    mps: { dim: 'speed', factor: 1, label: 'm/s' },
    kph: { dim: 'speed', factor: 1 / 3.6, label: 'km/h' },
    kmh: { dim: 'speed', factor: 1 / 3.6, label: 'km/h' },
    'km/h': { dim: 'speed', factor: 1 / 3.6, label: 'km/h' },
    mph: { dim: 'speed', factor: 0.44704, label: 'mph' },
    knot: { dim: 'speed', factor: 0.514444, label: 'knots' },
    knots: { dim: 'speed', factor: 0.514444, label: 'knots' },

    // Data (base: bytes)
    b: { dim: 'data', factor: 1, label: 'B' },
    byte: { dim: 'data', factor: 1, label: 'B' },
    bytes: { dim: 'data', factor: 1, label: 'B' },
    kb: { dim: 'data', factor: 1024, label: 'KB' },
    mb: { dim: 'data', factor: 1024 ** 2, label: 'MB' },
    megabyte: { dim: 'data', factor: 1024 ** 2, label: 'MB' },
    megabytes: { dim: 'data', factor: 1024 ** 2, label: 'MB' },
    gb: { dim: 'data', factor: 1024 ** 3, label: 'GB' },
    gigabyte: { dim: 'data', factor: 1024 ** 3, label: 'GB' },
    gigabytes: { dim: 'data', factor: 1024 ** 3, label: 'GB' },
    tb: { dim: 'data', factor: 1024 ** 4, label: 'TB' },
    terabyte: { dim: 'data', factor: 1024 ** 4, label: 'TB' },
    terabytes: { dim: 'data', factor: 1024 ** 4, label: 'TB' },

    // Time (base: second)
    s: { dim: 'time', factor: 1, label: 's' },
    sec: { dim: 'time', factor: 1, label: 's' },
    second: { dim: 'time', factor: 1, label: 's' },
    seconds: { dim: 'time', factor: 1, label: 's' },
    min: { dim: 'time', factor: 60, label: 'min' },
    minute: { dim: 'time', factor: 60, label: 'min' },
    minutes: { dim: 'time', factor: 60, label: 'min' },
    hr: { dim: 'time', factor: 3600, label: 'hr' },
    hrs: { dim: 'time', factor: 3600, label: 'hr' },
    hour: { dim: 'time', factor: 3600, label: 'hr' },
    hours: { dim: 'time', factor: 3600, label: 'hr' },
    day: { dim: 'time', factor: 86400, label: 'days' },
    days: { dim: 'time', factor: 86400, label: 'days' },
    week: { dim: 'time', factor: 604800, label: 'weeks' },
    weeks: { dim: 'time', factor: 604800, label: 'weeks' },

    // Energy (base: joule)
    j: { dim: 'energy', factor: 1, label: 'J' },
    kj: { dim: 'energy', factor: 1000, label: 'kJ' },
    cal: { dim: 'energy', factor: 4.184, label: 'cal' },
    kcal: { dim: 'energy', factor: 4184, label: 'kcal' },
    kwh: { dim: 'energy', factor: 3600000, label: 'kWh' },
  };

  function normalizeTempUnit(u) {
    const l = u.toLowerCase();
    if (l === 'c' || l === 'celsius' || l === 'centigrade') return 'c';
    if (l === 'f' || l === 'fahrenheit') return 'f';
    if (l === 'k' || l === 'kelvin') return 'k';
    return '';
  }

  function convertSingleUnit(val, fromRaw, toRaw) {
    const fTemp = normalizeTempUnit(fromRaw);
    const tTemp = normalizeTempUnit(toRaw);
    if (fTemp && tTemp) {
      let cVal = val;
      if (fTemp === 'f') cVal = ((val - 32) * 5) / 9;
      else if (fTemp === 'k') cVal = val - 273.15;
      let out = cVal;
      if (tTemp === 'f') out = (cVal * 9) / 5 + 32;
      else if (tTemp === 'k') out = cVal + 273.15;
      const lbl = { c: '°C', f: '°F', k: 'K' };
      return `${val} ${lbl[fTemp]} = ${Math.round(out * 10000) / 10000} ${lbl[tTemp]}`;
    }
    const fSpec = UNIT_REGISTRY[fromRaw.toLowerCase()];
    const tSpec = UNIT_REGISTRY[toRaw.toLowerCase()];
    if (fSpec && tSpec && fSpec.dim === tSpec.dim) {
      const out = (val * fSpec.factor) / tSpec.factor;
      return `${val} ${fSpec.label} = ${Math.round(out * 10000) / 10000} ${tSpec.label}`;
    }
    return null;
  }

  // -------------------- Number Theory & Base Conversions --------------------
  function isPrime(n) {
    if (!Number.isInteger(n) || n < 2) return false;
    if (n === 2 || n === 3) return true;
    if (n % 2 === 0 || n % 3 === 0) return false;
    for (let i = 5; i * i <= n; i += 6) {
      if (n % i === 0 || n % (i + 2) === 0) return false;
    }
    return true;
  }

  function primeFactors(n) {
    const factors = [];
    let d = 2;
    let rem = n;
    while (d * d <= rem) {
      while (rem % d === 0) {
        factors.push(d);
        rem /= d;
      }
      d++;
    }
    if (rem > 1) factors.push(rem);
    return factors;
  }

  function gcd(a, b) {
    a = Math.abs(a);
    b = Math.abs(b);
    while (b) [a, b] = [b, a % b];
    return a;
  }

  // -------------------- Date & Timestamp Calculator --------------------
  function parseFlexibleDate(str) {
    const s = String(str || '').trim();
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) {
      const d = new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
      return Number.isNaN(d.getTime()) ? null : d;
    }
    const parsed = new Date(s);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  function formatDateNice(d) {
    return d.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'UTC',
    });
  }

  // -------------------- Symbolic Logic & Cognitive Reasoning Solvers --------------------
  const ROMAN_VALUES = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
    [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];

  function toRomanNumeral(num) {
    if (!Number.isInteger(num) || num < 1 || num > 3999) return null;
    let rem = num;
    let out = '';
    for (const [val, sym] of ROMAN_VALUES) {
      while (rem >= val) {
        out += sym;
        rem -= val;
      }
    }
    return out;
  }

  function fromRomanNumeral(str) {
    const s = String(str || '').toUpperCase().trim();
    if (!/^[IVXLCDM]+$/.test(s)) return null;
    const map = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
    let total = 0;
    for (let i = 0; i < s.length; i++) {
      const cur = map[s[i]];
      const nxt = map[s[i + 1]] || 0;
      total += cur < nxt ? -cur : cur;
    }
    return toRomanNumeral(total) === s ? total : null;
  }

  function runLogicAndReasoningTools(userText) {
    const text = String(userText || '').trim();
    const notes = [];

    // 1. Exact Character / Substring Counter ("How many r's are in strawberry?")
    const charCountM =
      text.match(/\bhow\s+many\s+['"]?([a-z0-9])['"]?(?:'s|s)?\s+(?:are\s+)?in\s+(?:the\s+word\s+)?['"]?([a-z0-9_-]+)['"]?/i) ||
      text.match(/\bcount\s+(?:the\s+)?(?:letter|character|occurrences\s+of)\s+['"]?([a-z0-9])['"]?\s+in\s+['"]?([a-z0-9_-]+)['"]?/i);
    if (charCountM) {
      const target = charCountM[1].toLowerCase();
      const word = charCountM[2];
      let count = 0;
      const highlighted = [...word]
        .map((ch) => {
          if (ch.toLowerCase() === target) {
            count++;
            return `[${ch}]`;
          }
          return ch;
        })
        .join('');
      notes.push({
        tool: 'Character Counter',
        result: `There ${count === 1 ? 'is' : 'are'} ${count} "${target}"${count === 1 ? '' : 's'} in "${word}" → ${highlighted}`,
      });
    }

    // 2. Exact Numeric / Decimal Comparison ("Which is bigger: 9.11 or 9.9?")
    const cmpNumM =
      text.match(/\bwhich\s+is\s+(bigger|larger|greater|higher|smaller|less)\s*[:?]?\s*(-?\d+(?:\.\d+)?)\s+(?:or|vs\.?|and)\s+(-?\d+(?:\.\d+)?)/i) ||
      text.match(/\bis\s+(-?\d+(?:\.\d+)?)\s+(bigger|larger|greater|higher|smaller|less)\s+than\s+(-?\d+(?:\.\d+)?)/i);
    if (cmpNumM) {
      const isDirect = /^is\b/i.test(cmpNumM[0]);
      const dirWord = (isDirect ? cmpNumM[2] : cmpNumM[1]).toLowerCase();
      const aStr = isDirect ? cmpNumM[1] : cmpNumM[2];
      const bStr = cmpNumM[3];
      const a = Number(aStr);
      const b = Number(bStr);
      if (Number.isFinite(a) && Number.isFinite(b)) {
        const wantSmaller = dirWord === 'smaller' || dirWord === 'less';
        const diff = Math.round(Math.abs(a - b) * 1e6) / 1e6;
        if (a === b) {
          notes.push({ tool: 'Numeric Comparison', result: `${aStr} and ${bStr} are equal.` });
        } else {
          const winner = wantSmaller ? (a < b ? aStr : bStr) : (a > b ? aStr : bStr);
          const loser = winner === aStr ? bStr : aStr;
          const cmpOp = wantSmaller ? '<' : '>';
          notes.push({
            tool: 'Numeric Comparison',
            result: `${winner} is ${dirWord} (${winner} ${cmpOp} ${loser}, difference = ${diff}).`,
          });
        }
      }
    }

    // 3. Transitive Ordering / Syllogism Solver ("Alice is taller than Bob, and Bob is taller than Charlie. Who is the shortest?")
    const relPairs = [
      ['taller', 'shorter', 'tallest', 'shortest'],
      ['older', 'younger', 'oldest', 'youngest'],
      ['faster', 'slower', 'fastest', 'slowest'],
      ['bigger', 'smaller', 'biggest', 'smallest'],
      ['larger', 'smaller', 'largest', 'smallest'],
      ['heavier', 'lighter', 'heaviest', 'lightest'],
      ['richer', 'poorer', 'richest', 'poorest'],
      ['higher', 'lower', 'highest', 'lowest'],
    ];
    for (const [hiAdj, loAdj, hiSup, loSup] of relPairs) {
      const edgeRx = new RegExp(`\\b([A-Z][a-zA-Z0-9_-]{1,20})\\s+is\\s+(${hiAdj}|${loAdj})\\s+than\\s+([A-Z][a-zA-Z0-9_-]{1,20})\\b`, 'g');
      const edges = [...text.matchAll(edgeRx)];
      if (edges.length >= 2) {
        const nodes = new Set();
        const adj = new Map();
        const indeg = new Map();
        for (const e of edges) {
          const left = e[1];
          const rel = e[2].toLowerCase();
          const right = e[3];
          const hi = rel === hiAdj ? left : right;
          const lo = rel === hiAdj ? right : left;
          nodes.add(hi);
          nodes.add(lo);
          if (!adj.has(hi)) adj.set(hi, []);
          adj.get(hi).push(lo);
          indeg.set(lo, (indeg.get(lo) || 0) + 1);
          if (!indeg.has(hi)) indeg.set(hi, 0);
        }
        const queue = [...nodes].filter((n) => (indeg.get(n) || 0) === 0);
        const order = [];
        while (queue.length) {
          const cur = queue.shift();
          order.push(cur);
          for (const nxt of adj.get(cur) || []) {
            indeg.set(nxt, indeg.get(nxt) - 1);
            if (indeg.get(nxt) === 0) queue.push(nxt);
          }
        }
        if (order.length === nodes.size && order.length >= 2) {
          const asksLowest = new RegExp(`\\b(${loSup}|${loAdj})\\b`, 'i').test(text);
          const asksHighest = new RegExp(`\\b(${hiSup}|${hiAdj})\\b`, 'i').test(text);
          const answer = asksLowest ? order[order.length - 1] : order[0];
          const label = asksLowest ? loSup : asksHighest ? hiSup : hiSup;
          notes.push({
            tool: 'Logic Reasoning',
            result: `${answer} is the ${label} (order: ${order.join(' > ')}).`,
          });
        }
        break;
      }
    }

    // 4. Cognitive Reflection & Classic Word-Problem Solvers
    // Bat & Ball (Sum + Difference): "total $1.10 ... $1.00 more than"
    const batM = text.match(/\$?(\d+(?:\.\d+)?)\s+in\s+total[\s\S]{0,80}?\$?(\d+(?:\.\d+)?)\s+more\s+than/i);
    if (batM) {
      const total = Number(batM[1]);
      const diff = Number(batM[2]);
      if (Number.isFinite(total) && Number.isFinite(diff) && total >= diff) {
        const smaller = Math.round(((total - diff) / 2) * 10000) / 10000;
        const larger = Math.round((smaller + diff) * 10000) / 10000;
        const fmt = (v) => (text.includes('$') ? `$${v.toFixed(2)}` : String(v));
        notes.push({
          tool: 'Word-Problem Solver',
          result: `Smaller item = ${fmt(smaller)}, larger item = ${fmt(larger)} (check: ${fmt(smaller)} + ${fmt(larger)} = ${fmt(total)}, difference = ${fmt(diff)}).`,
        });
      }
    }

    // Doubling backwards (Lily Pad): "doubles ... 48 days ... half"
    const lilyM = text.match(/\bdoubles\b[\s\S]{0,80}?\b(\d+)\s+days\b[\s\S]{0,80}?\bhalf\b/i);
    if (lilyM) {
      const days = Number(lilyM[1]);
      if (days >= 2) {
        notes.push({
          tool: 'Logic Reasoning',
          result: `${days - 1} days — since it doubles every day, it was half full one day before day ${days}.`,
        });
      }
    }

    // Parallel Rate (Machines & Widgets): "5 machines 5 minutes to make 5 widgets ... 100 machines ... 100 widgets"
    const rateM = text.match(/\b(\d+)\s+machines?\s+(\d+)\s+(minutes?|hours?|seconds?)\s+(?:to\s+make\s+)?(\d+)\s+\w+[\s\S]{0,80}?\b(\d+)\s+machines?\s+(?:to\s+make\s+)?(\d+)\s+\w+/i);
    if (rateM) {
      const m1 = Number(rateM[1]);
      const t1 = Number(rateM[2]);
      const unit = rateM[3];
      const w1 = Number(rateM[4]);
      const m2 = Number(rateM[5]);
      const w2 = Number(rateM[6]);
      if (m1 > 0 && t1 > 0 && w1 > 0 && m2 > 0) {
        const timeNeeded = Math.round(((w2 / m2) * (m1 * t1 / w1)) * 10000) / 10000;
        notes.push({
          tool: 'Rate Reasoning',
          result: `${timeNeeded} ${unit} (each machine makes 1 item in ${(m1 * t1) / w1} ${unit}, working in parallel).`,
        });
      }
    }

    // Race overtaking: "overtake the person in 2nd place"
    const raceM = text.match(/\b(?:overtake|pass)\s+(?:the\s+person\s+in\s+)?(\d+)(?:st|nd|rd|th)\s+place\b/i);
    if (raceM) {
      const pos = Number(raceM[1]);
      const suf = pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th';
      notes.push({
        tool: 'Logic Reasoning',
        result: `You are in ${pos}${suf} place — you took the spot of the person you passed (you did not pass 1st place).`,
      });
    }

    // Equal weight trick: "pound of feathers or a pound of bricks"
    const weightM = text.match(/\b(?:heavier|weighs?\s+more)\b[\s\S]{0,40}?\b(?:a|1|one)\s+(pound|lb|kilogram|kg|ton|ounce|oz)\s+of\s+([a-z]+)\s+or\s+(?:a|1|one)\s+\1\s+of\s+([a-z]+)/i);
    if (weightM) {
      notes.push({
        tool: 'Logic Reasoning',
        result: `They weigh the exact same (1 ${weightM[1]} = 1 ${weightM[1]}). ${weightM[2]} just takes up more volume because it is less dense than ${weightM[3]}.`,
      });
    }

    // Parallel drying: "dry 3 shirts ... 3 hours ... 6 shirts"
    const dryM = text.match(/\bdry\s+(\d+)\s+\w+[\s\S]{0,40}?\b(\d+)\s+(hours?|minutes?)[\s\S]{0,60}?\b(\d+)\s+\w+/i);
    if (dryM) {
      notes.push({
        tool: 'Logic Reasoning',
        result: `${dryM[2]} ${dryM[3]} — drying happens simultaneously in parallel, not sequentially.`,
      });
    }

    // Monty Hall
    if (/\bmonty\s+hall\b/i.test(text)) {
      notes.push({
        tool: 'Probability',
        result: 'Always switch — switching wins 2/3 (66.7%) of the time, while staying wins only 1/3 (33.3%).',
      });
    }

    return notes;
  }

  // -------------------- Local Tools Engine --------------------
  function runLocalTools(userText, history = []) {
    const text = (userText || '').trim();
    const notes = runLogicAndReasoningTools(text);

    // 0. Follow-up arithmetic on previous numeric result ("now multiply by 2", "add 15 to that", "double it")
    if (Array.isArray(history) && history.length > 0 && text.length < 70) {
      const lastBot = [...history].reverse().find((m) => m.role === 'assistant')?.text || '';
      const lastNumMatch = lastBot.match(/(?:=|is|→)\s*\$?(-?\d+(?:,\d{3})*(?:\.\d+)?)/);
      if (lastNumMatch) {
        const prevVal = Number(lastNumMatch[1].replace(/,/g, ''));
        if (Number.isFinite(prevVal)) {
          let nextVal = null;
          let desc = '';
          const mulM = text.match(/\b(?:multiply|times)\s+(?:that|it|result)?\s*(?:by\s+)?(-?\d+(?:\.\d+)?)/i);
          const divM = text.match(/\b(?:divide)\s+(?:that|it|result)?\s*(?:by\s+)?(-?\d+(?:\.\d+)?)/i);
          const addM = text.match(/\b(?:add|plus)\s+(-?\d+(?:\.\d+)?)(?:\s+to\s+(?:that|it))?/i);
          const subM = text.match(/\b(?:subtract|minus)\s+(-?\d+(?:\.\d+)?)(?:\s+from\s+(?:that|it))?/i);
          if (mulM) {
            const k = Number(mulM[1]);
            nextVal = prevVal * k;
            desc = `${prevVal} × ${k}`;
          } else if (divM && Number(divM[1]) !== 0) {
            const k = Number(divM[1]);
            nextVal = prevVal / k;
            desc = `${prevVal} ÷ ${k}`;
          } else if (addM) {
            const k = Number(addM[1]);
            nextVal = prevVal + k;
            desc = `${prevVal} + ${k}`;
          } else if (subM) {
            const k = Number(subM[1]);
            nextVal = prevVal - k;
            desc = `${prevVal} - ${k}`;
          } else if (/\bdouble\s+(?:it|that)\b/i.test(text)) {
            nextVal = prevVal * 2;
            desc = `${prevVal} × 2`;
          } else if (/\bhalf\s+(?:of\s+)?(?:it|that)\b|\bhalve\s+(?:it|that)\b/i.test(text)) {
            nextVal = prevVal / 2;
            desc = `${prevVal} ÷ 2`;
          } else if (/\bsquare\s+(?:it|that)\b/i.test(text)) {
            nextVal = prevVal * prevVal;
            desc = `${prevVal}²`;
          }
          if (nextVal !== null) {
            notes.push({
              tool: 'Calculator (Follow-up)',
              result: `${desc} = ${Math.round(nextVal * 1e10) / 1e10}`,
            });
            return notes;
          }
        }
      }
    }

    // 1. Date & Timestamp tools
    const betweenM = text.match(/\bdays?\s+between\s+([A-Za-z0-9,\-\/ ]{4,24}?)\s+and\s+([A-Za-z0-9,\-\/ ]{4,24}?)(?:\?|$)/i);
    if (betweenM) {
      const d1 = parseFlexibleDate(betweenM[1]);
      const d2 = parseFlexibleDate(betweenM[2]);
      if (d1 && d2) {
        const diffDays = Math.round(Math.abs(d2.getTime() - d1.getTime()) / 86400000);
        notes.push({ tool: 'Date Calculator', result: `${diffDays} day(s) between ${formatDateNice(d1)} and ${formatDateNice(d2)}` });
      }
    }

    const untilM = text.match(/\b(?:days?|time)\s+(until|to|since|from)\s+([A-Za-z0-9,\-\/ ]{4,24}?)(?:\?|$)/i);
    if (untilM && !betweenM) {
      const target = parseFlexibleDate(untilM[2]);
      if (target) {
        const now = new Date();
        const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
        const targetUtc = Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate());
        const diffDays = Math.round((targetUtc - todayUtc) / 86400000);
        const absDays = Math.abs(diffDays);
        const rel = diffDays === 0 ? 'That is today!' : diffDays > 0 ? `${absDays} day(s) from today` : `${absDays} day(s) ago`;
        notes.push({ tool: 'Date Calculator', result: `${formatDateNice(target)} → ${rel}` });
      }
    }

    const dowM = text.match(/\bwhat\s+day\s+(?:of\s+the\s+week\s+)?(?:was|is|will\s+be)\s+([A-Za-z0-9,\-\/ ]{4,24}?)(?:\?|$)/i);
    if (dowM) {
      const d = parseFlexibleDate(dowM[1]);
      if (d) {
        notes.push({ tool: 'Date Calculator', result: `${formatDateNice(d)}` });
      }
    }

    const offsetFuture = text.match(/\bin\s+(\d{1,4})\s+(days?|weeks?|months?)\b/i);
    const offsetPast = text.match(/\b(\d{1,4})\s+(days?|weeks?|months?)\s+ago\b/i);
    if (offsetFuture || offsetPast) {
      const n = Number((offsetFuture || offsetPast)[1]);
      const unit = (offsetFuture || offsetPast)[2].toLowerCase();
      const sign = offsetFuture ? 1 : -1;
      const d = new Date();
      if (unit.startsWith('week')) d.setDate(d.getDate() + sign * n * 7);
      else if (unit.startsWith('month')) d.setMonth(d.getMonth() + sign * n);
      else d.setDate(d.getDate() + sign * n);
      notes.push({
        tool: 'Date Calculator',
        result: d.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
      });
    } else if (/\b(what\s+(?:day|date|time)|today'?s\s+date|current\s+(?:date|time)|day\s+of\s+(?:the\s+)?week)\b/i.test(text) && !dowM) {
      const now = new Date();
      notes.push({
        tool: 'Date & Time',
        result: `${now.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })} at ${now.toLocaleTimeString()}`,
      });
    }

    const unixM = text.match(/\b(?:unix|epoch)\s*(?:timestamp|time)?\s*[:=]?\s*(\d{10,13})\b/i);
    if (unixM) {
      const rawTs = Number(unixM[1]);
      const ms = unixM[1].length >= 13 ? rawTs : rawTs * 1000;
      const d = new Date(ms);
      if (!Number.isNaN(d.getTime())) {
        notes.push({ tool: 'Timestamp Converter', result: `${unixM[1]} → ${d.toISOString()}` });
      }
    } else if (/\b(?:current|now)\s+(?:unix|epoch)\s*(?:timestamp|time)\b/i.test(text)) {
      notes.push({ tool: 'Timestamp Converter', result: `Current Unix timestamp: ${Math.floor(Date.now() / 1000)}` });
    }

    // 2. Algebra & Equation Solver
    const eqRes = solveEquation(text);
    if (eqRes) {
      notes.push({ tool: 'Algebra Solver', result: `${eqRes.solution} (${eqRes.steps})` });
    }

    // 3. Universal Unit Converter (supports multiple conversions in one prompt)
    const convMatches = text.matchAll(/(-?\d+(?:\.\d+)?)\s*°?\s*([a-zA-Z/]+)\s+(?:to|in|into|as)\s+°?\s*([a-zA-Z/]+)/gi);
    const seenConv = new Set();
    for (const cm of convMatches) {
      const val = Number(cm[1]);
      if (!Number.isFinite(val)) continue;
      const converted = convertSingleUnit(val, cm[2], cm[3]);
      if (converted && !seenConv.has(converted)) {
        seenConv.add(converted);
        notes.push({ tool: 'Unit Converter', result: converted });
      }
    }

    // 4. Percentages & Finance
    const discountM = text.match(/(\d+(?:\.\d+)?)\s*%\s+off\s+\$?([\d,]+(?:\.\d+)?)/i);
    if (discountM) {
      const pct = Number(discountM[1]);
      const price = Number(discountM[2].replace(/,/g, ''));
      const saved = Math.round(((pct / 100) * price) * 100) / 100;
      const finalPrice = Math.round((price - saved) * 100) / 100;
      notes.push({
        tool: 'Discount Calculator',
        result: `${pct}% off $${price} = $${finalPrice} (you save $${saved})`,
      });
    }

    const tipM = text.match(/(\d+(?:\.\d+)?)\s*%\s+tip\s+(?:on|for)\s+\$?([\d,]+(?:\.\d+)?)/i);
    if (tipM) {
      const pct = Number(tipM[1]);
      const bill = Number(tipM[2].replace(/,/g, ''));
      const tip = Math.round(((pct / 100) * bill) * 100) / 100;
      const total = Math.round((bill + tip) * 100) / 100;
      notes.push({
        tool: 'Tip Calculator',
        result: `${pct}% tip on $${bill} = $${tip} (total $${total})`,
      });
    }

    const incDecM = text.match(/\b(increase|decrease)\s+\$?([\d,]+(?:\.\d+)?)\s+by\s+(\d+(?:\.\d+)?)\s*%/i);
    if (incDecM) {
      const dir = incDecM[1].toLowerCase() === 'increase' ? 1 : -1;
      const base = Number(incDecM[2].replace(/,/g, ''));
      const pct = Number(incDecM[3]);
      const out = Math.round(base * (1 + dir * (pct / 100)) * 10000) / 10000;
      notes.push({ tool: 'Percentage Calculator', result: `${base} ${dir > 0 ? '+' : '-'} ${pct}% = ${out}` });
    }

    const whatPctM = text.match(/([\d,]+(?:\.\d+)?)\s+is\s+what\s+(?:%|percent(?:age)?)\s+of\s+([\d,]+(?:\.\d+)?)/i);
    if (whatPctM) {
      const part = Number(whatPctM[1].replace(/,/g, ''));
      const whole = Number(whatPctM[2].replace(/,/g, ''));
      if (whole !== 0) {
        const pct = Math.round(((part / whole) * 100) * 10000) / 10000;
        notes.push({ tool: 'Percentage Calculator', result: `${part} is ${pct}% of ${whole}` });
      }
    }

    const pctChangeM = text.match(/percent(?:age)?\s+change\s+from\s+([\d,]+(?:\.\d+)?)\s+to\s+([\d,]+(?:\.\d+)?)/i);
    if (pctChangeM) {
      const fromV = Number(pctChangeM[1].replace(/,/g, ''));
      const toV = Number(pctChangeM[2].replace(/,/g, ''));
      if (fromV !== 0) {
        const ch = Math.round((((toV - fromV) / Math.abs(fromV)) * 100) * 10000) / 10000;
        notes.push({ tool: 'Percentage Change', result: `${fromV} → ${toV}: ${ch >= 0 ? '+' : ''}${ch}%` });
      }
    }

    const pctMatch = text.match(/(\d+(?:\.\d+)?)\s*%\s+of\s+\$?([\d,]+(?:\.\d+)?)/i);
    if (pctMatch && !whatPctM) {
      const pct = Number(pctMatch[1]);
      const base = Number(pctMatch[2].replace(/,/g, ''));
      if (Number.isFinite(pct) && Number.isFinite(base)) {
        notes.push({
          tool: 'Calculator',
          result: `${pct}% of ${base} = ${Math.round(((pct / 100) * base) * 100000) / 100000}`,
        });
      }
    }

    // 5. Everyday Finance, Travel, Calendar & Roman Numerals
    const splitM = text.match(/\bsplit\b[\s\S]{0,30}?\$?([\d,]+(?:\.\d+)?)\s*(?:bill)?[\s\S]{0,30}?(\d+(?:\.\d+)?)\s*%\s*tip[\s\S]{0,30}?(?:between|among|by)\s*(\d+)/i);
    if (splitM) {
      const bill = Number(splitM[1].replace(/,/g, ''));
      const tipPct = Number(splitM[2]);
      const people = Number(splitM[3]);
      if (bill > 0 && people > 0) {
        const tip = bill * (tipPct / 100);
        const total = bill + tip;
        const each = total / people;
        notes.push({
          tool: 'Bill Splitter',
          result: `Total with ${tipPct}% tip = $${total.toFixed(2)} (tip $${tip.toFixed(2)}) → $${each.toFixed(2)} per person (${people} people)`,
        });
      }
    }

    const interestM = text.match(/\$?([\d,]+(?:\.\d+)?)\s*(?:invested\s+)?(?:at|@)\s*(\d+(?:\.\d+)?)\s*%[\s\S]{0,40}?(?:for|over)\s*(\d+(?:\.\d+)?)\s*years?/i);
    if (interestM) {
      const principal = Number(interestM[1].replace(/,/g, ''));
      const rate = Number(interestM[2]) / 100;
      const years = Number(interestM[3]);
      if (principal > 0 && years > 0) {
        const amount = principal * Math.pow(1 + rate, years);
        const gain = amount - principal;
        notes.push({
          tool: 'Compound Interest',
          result: `$${principal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} at ${(rate * 100).toFixed(2)}% for ${years} yrs = $${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (interest earned: $${gain.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`,
        });
      }
    }

    const driveM = text.match(/\b(?:drive|travel|go|fly|run)\s+(\d+(?:\.\d+)?)\s*(miles?|mi|km|kilometers?)\s+at\s+(\d+(?:\.\d+)?)\s*(mph|km\/h|kph|kmh)\b/i);
    if (driveM) {
      const dist = Number(driveM[1]);
      const speed = Number(driveM[3]);
      if (dist > 0 && speed > 0) {
        const hrsFloat = dist / speed;
        const hrs = Math.floor(hrsFloat);
        const mins = Math.round((hrsFloat - hrs) * 60);
        const formatted = mins === 0 ? `${hrs} hour(s)` : hrs === 0 ? `${mins} minute(s)` : `${hrs} hour(s) ${mins} minute(s)`;
        notes.push({ tool: 'Travel Time', result: `${dist} ${driveM[2]} at ${speed} ${driveM[4]} = ${formatted}` });
      }
    }

    const leapM = text.match(/\bis\s+(\d{4})\s+(?:a\s+)?leap\s+year\b/i);
    if (leapM) {
      const y = Number(leapM[1]);
      const isLeap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
      notes.push({
        tool: 'Calendar',
        result: isLeap ? `Yes, ${y} is a leap year (366 days).` : `No, ${y} is not a leap year (365 days).`,
      });
    }

    const toRomanM = text.match(/\b(\d{1,4})\s+(?:to|in|as)\s+roman(?:\s+numerals?)?\b/i);
    if (toRomanM) {
      const rom = toRomanNumeral(Number(toRomanM[1]));
      if (rom) notes.push({ tool: 'Roman Numerals', result: `${toRomanM[1]} = ${rom}` });
    }

    const fromRomanM = text.match(/\b([IVXLCDM]{1,15})\s+(?:to|in)\s+(?:decimal|number|arabic)\b/i);
    if (fromRomanM) {
      const val = fromRomanNumeral(fromRomanM[1]);
      if (val !== null) notes.push({ tool: 'Roman Numerals', result: `${fromRomanM[1].toUpperCase()} = ${val}` });
    }

    // 6. Number Theory & Base Conversions
    const factM = text.match(/\bfactorial\s+(?:of\s+)?(\d{1,3})\b/i);
    if (factM) {
      const n = Number(factM[1]);
      if (n >= 0 && n <= 170) {
        notes.push({ tool: 'Calculator', result: `${n}! = ${factorial(n)}` });
      }
    }

    const primeM = text.match(/\bis\s+(\d{1,12})\s+(?:a\s+)?prime\b/i);
    if (primeM) {
      const n = Number(primeM[1]);
      const p = isPrime(n);
      notes.push({
        tool: 'Number Theory',
        result: p ? `${n} is prime.` : `${n} is not prime (factors: ${primeFactors(n).join(' × ')}).`,
      });
    }

    const factorM = text.match(/\bprime\s+factors?\s+(?:of\s+)?(\d{1,12})\b/i);
    if (factorM) {
      const n = Number(factorM[1]);
      if (n >= 2) {
        notes.push({ tool: 'Number Theory', result: `Prime factorization of ${n}: ${primeFactors(n).join(' × ')}` });
      }
    }

    const gcdLcmM = text.match(/\b(gcd|lcm)\s+(?:of\s+)?(\d+)\s+(?:and|,)\s+(\d+)\b/i);
    if (gcdLcmM) {
      const kind = gcdLcmM[1].toUpperCase();
      const a = Number(gcdLcmM[2]);
      const b = Number(gcdLcmM[3]);
      if (a > 0 && b > 0) {
        const g = gcd(a, b);
        const val = kind === 'GCD' ? g : (a * b) / g;
        notes.push({ tool: 'Number Theory', result: `${kind}(${a}, ${b}) = ${val}` });
      }
    }

    const baseToM = text.match(/\b(\d+)\s+(?:to|in)\s+(binary|hex|hexadecimal|octal)\b/i);
    if (baseToM) {
      const n = Number(baseToM[1]);
      const base = baseToM[2].toLowerCase().startsWith('bin') ? 2 : baseToM[2].toLowerCase().startsWith('oct') ? 8 : 16;
      const prefix = base === 2 ? '0b' : base === 8 ? '0o' : '0x';
      notes.push({ tool: 'Base Converter', result: `${n} (dec) = ${prefix}${n.toString(base).toUpperCase()}` });
    }

    const hexToDecM = text.match(/\b0x([0-9a-f]+)\s+(?:to|in)\s+dec(?:imal)?\b/i);
    if (hexToDecM) {
      notes.push({ tool: 'Base Converter', result: `0x${hexToDecM[1].toUpperCase()} = ${parseInt(hexToDecM[1], 16)}` });
    }

    const binToDecM = text.match(/\b([01]{2,64})\s+(?:in\s+)?binary\s+(?:to|in)\s+dec(?:imal)?\b/i);
    if (binToDecM) {
      notes.push({ tool: 'Base Converter', result: `${binToDecM[1]}₂ = ${parseInt(binToDecM[1], 2)}` });
    }

    // 6. Statistics
    if (/\b(average|mean|median|sum|min|max|stats|statistics|std|standard deviation)\b/i.test(text)) {
      const nums = (maskNonMathTokens(text).match(/-?\d+(?:\.\d+)?/g) || []).map(Number).filter(Number.isFinite);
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

    // 7. Full Math Expression Evaluator (only if not already solved as an equation)
    if (!eqRes) {
      const mathHits = extractMathExpressions(text);
      for (const mh of mathHits.slice(0, 2)) {
        notes.push({ tool: 'Calculator', result: `${mh.expr} = ${mh.value}` });
      }
    }

    return notes;
  }

  // -------------------- In-Chat Learning, Session Memory & Rolling Summary --------------------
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

  function extractSessionFacts(history = []) {
    const facts = [];
    const seen = new Set();
    const pushFact = (f) => {
      const clean = f.trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        facts.push(clean);
      }
    };

    for (const m of history) {
      if (!m || m.role !== 'user') continue;
      const t = String(m.text || '').trim();
      if (!t || t.length > 260) continue;

      const nameM = t.match(/\b(?:my name is|i'm called|call me)\s+([A-Z][a-zA-Z'-]{1,28}(?:\s+[A-Z][a-zA-Z'-]{1,28})?)/i);
      if (nameM && !/^(what|who|how|why|when)\b/i.test(nameM[1])) {
        pushFact(`User's name is ${nameM[1].trim()}`);
      }

      const roleM = t.match(/\bi(?:'m|\s+am)\s+(?:a|an)\s+([a-zA-Z0-9 /+#-]{3,45}?)(?:[.,;!?]|$)/i);
      if (roleM && !/\b(fan|bit|little|lot|trying|looking|having|getting)\b/i.test(roleM[1])) {
        pushFact(`User is a ${roleM[1].trim()}`);
      }

      const prefM = t.match(/\bi\s+(?:prefer|like|love|use|always use|work with)\s+([^.!?\n]{3,65})/i);
      if (prefM && !/\?$/.test(t)) {
        pushFact(`User preference: ${prefM[0].trim()}`);
      }

      const projM = t.match(/\bi(?:'m|\s+am)\s+(?:working on|building)\s+([^.!?\n]{3,75})/i);
      if (projM) {
        pushFact(`Current project: ${projM[1].trim()}`);
      }
    }
    return facts;
  }

  function updateRollingSummary(chat) {
    const msgs = Array.isArray(chat?.messages) ? chat.messages : [];
    if (msgs.length <= 12) return chat?.prismbotSummary || '';
    const older = msgs.slice(0, -8);
    const items = [];
    const seen = new Set();
    for (const m of older) {
      if (!m) continue;
      const txt = (m.text || '').replace(/\s+/g, ' ').trim();
      if (m.role === 'user') {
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
      } else if (m.role === 'assistant' && txt) {
        const clean = txt.replace(/^#+\s*/g, '').replace(/```[\s\S]*?```/g, '[code]').slice(0, 100);
        const line = `- Assistant: ${clean}`;
        if (!seen.has(line)) {
          seen.add(line);
          items.push(line);
        }
      }
    }
    const summary = items.slice(-10).join('\n').slice(0, 1100);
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

  function findMatchingMemory(userText, prefs, dotMemory = [], sessionFacts = []) {
    const qTokens = tokenizeKeywords(userText);
    const learned = loadLearnedFacts();
    const candidates = [
      ...sessionFacts,
      ...learned,
      ...prefs.rawRules,
      ...(Array.isArray(dotMemory) ? dotMemory.map((m) => m.text) : []),
    ];
    return candidates
      .map((line) => ({ line, score: scoreOverlap(qTokens, line) }))
      .filter((item) => item.score >= 0.2)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((item) => item.line);
  }

  // -------------------- Deep Multi-Format File Intelligence --------------------
  function decodeBase64Utf8(b64) {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  }

  function chunkAndRetrieveText(text, query, maxChars = 4200, chunkSize = 750, overlap = 120) {
    const clean = String(text || '').trim();
    if (!clean) return '';
    if (clean.length <= maxChars) return clean;

    const paragraphs = clean.split(/\n{2,}/);
    const chunks = [];
    let buf = '';
    for (const para of paragraphs) {
      if ((buf + '\n\n' + para).length <= chunkSize) {
        buf = buf ? `${buf}\n\n${para}` : para;
      } else {
        if (buf) chunks.push({ idx: chunks.length, text: buf });
        if (para.length > chunkSize) {
          const step = Math.max(200, chunkSize - overlap);
          for (let pos = 0; pos < para.length; pos += step) {
            chunks.push({ idx: chunks.length, text: para.slice(pos, pos + chunkSize) });
            if (pos + chunkSize >= para.length) break;
          }
          buf = '';
        } else {
          buf = para;
        }
      }
    }
    if (buf) chunks.push({ idx: chunks.length, text: buf });

    const qTokens = tokenizeKeywords(query);
    if (!qTokens.length) return clean.slice(0, maxChars);

    // Compute IDF across chunks
    const docFreq = new Map();
    for (const qt of qTokens) {
      let count = 0;
      for (const c of chunks) {
        if (c.text.toLowerCase().includes(qt)) count++;
      }
      docFreq.set(qt, Math.log((chunks.length + 1) / (count + 1)) + 1);
    }

    const scored = chunks
      .map((c) => {
        const overlapScore = scoreOverlap(qTokens, c.text);
        let idfScore = 0;
        const lower = c.text.toLowerCase();
        for (const qt of qTokens) {
          if (lower.includes(qt)) idfScore += (docFreq.get(qt) || 1) * 0.15;
        }
        return { ...c, score: overlapScore + idfScore };
      })
      .sort((a, b) => b.score - a.score);

    const picked = [];
    let used = 0;
    for (const item of scored) {
      if (used + item.text.length + 14 > maxChars && picked.length > 0) continue;
      picked.push(item);
      used += item.text.length + 14;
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
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      return Promise.resolve(`🖼️ **${att.name || 'image'}** (${att.mimeType || 'image'})`);
    }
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

  // -------------------- Intent & Task Decomposition Engine --------------------
  function analyzeUserIntent(userText, hasAttachments = false) {
    const raw = String(userText || '').trim();
    const lower = raw.toLowerCase();

    const isChart = /\b(chart|charts|graph|graphs|plot|plots|visuali[sz]e|visuali[sz]ation|diagram|histogram|scatter|bar\s*chart|line\s*chart|pie\s*chart|heatmap|box\s*plot|dashboard|best\s+suit)\b/i.test(lower);
    const isInsights = /\b(insight|insights|trend|trends|pattern|patterns|outlier|outliers|anomal|correlat|stand\s*out|finding|findings|key\s+takeaway|deep\s+dive|what\s+does\s+(?:this|the)\s+(?:data|csv|file)\s+show)\b/i.test(lower);
    const isTransform = /\b(to\s+json|convert.*json|as\s+json|group\s*by|aggregate|pivot|clean\s+data|pandas|sql\s+query)\b/i.test(lower);
    const isDataQA = hasAttachments && /\b(which|what\s+is|how\s+many|how\s+much|highest|lowest|top\s+\d+|bottom\s+\d+|average|mean|median|sum|total|min|max|missing|null|blank|duplicate|unique|correlation\s+between|most\s+common)\b/i.test(lower);
    const isCodeTests = /\b(unit\s+tests?|write\s+tests?|test\s+suite|test\s+cases?|jest|pytest|assert)\b/i.test(lower);
    const isCodeReview = /\b(bug|bugs|review|check|issue|issues|error|errors|fix|audit|security|vulnerab|optimi[sz]e|refactor)\b/i.test(lower);
    const isDocSummarize = /\b(summar|tldr|tl;dr|key\s+points|takeaways)\b/i.test(lower);

    let primary = 'general';
    if (isChart) primary = 'chart_recommend';
    else if (isTransform) primary = 'data_transform';
    else if (isInsights) primary = 'data_insights';
    else if (isDataQA) primary = 'data_qa';
    else if (isCodeTests) primary = 'code_tests';
    else if (isCodeReview) primary = 'code_review';
    else if (isDocSummarize) primary = 'doc_summarize';

    return {
      primary,
      isChart,
      isInsights,
      isTransform,
      isDataQA,
      isCodeTests,
      isCodeReview,
      isDocSummarize,
      wantsPython: /\b(python|matplotlib|seaborn|plotly|pandas)\b/i.test(lower),
      wantsJs: /\b(javascript|js|chart\.?js|d3|recharts)\b/i.test(lower),
      wantsSql: /\bsql\b/i.test(lower),
      wantsConcise: /\b(concise|brief|short|tldr)\b/i.test(lower),
      wantsDetailed: /\b(detail|thorough|deep|explain|why)\b/i.test(lower),
    };
  }

  // -------------------- Deep Tabular Data Profiler --------------------
  function parseNumericValue(raw) {
    const s = String(raw ?? '').trim();
    if (!s) return null;
    if (/^\d{4}-\d{2}-\d{2}/.test(s) || /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(s)) return null;
    const cleaned = s.replace(/[$€£¥,\s]/g, '').replace(/%$/, '');
    if (!cleaned || !/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }

  function parseSortDate(raw) {
    const s = String(raw ?? '').trim();
    if (!s) return null;
    if (/^\d{4}-\d{2}-\d{2}/.test(s) || /^\d{4}-\d{2}$/.test(s)) {
      const t = Date.parse(s.length === 7 ? `${s}-01` : s);
      return Number.isNaN(t) ? null : t;
    }
    if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(s) || /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,-]+\d{2,4}/i.test(s)) {
      const t = Date.parse(s);
      return Number.isNaN(t) ? null : t;
    }
    if (/^(19|20)\d{2}$/.test(s)) {
      return Date.UTC(Number(s), 0, 1);
    }
    return null;
  }

  function isDateValue(raw, header = '') {
    const s = String(raw ?? '').trim();
    if (!s) return false;
    if (/^\d{4}-\d{2}(?:-\d{2})?(?:[T ]\d{2}:\d{2})?/.test(s)) return true;
    if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(s)) return true;
    if (/^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,-]+\d{2,4}/i.test(s)) return true;
    if (/^\d{4}-Q[1-4]$/i.test(s)) return true;
    if (/^(19|20)\d{2}$/.test(s) && /\b(year|date|time|period)\b/i.test(header)) return true;
    return false;
  }

  function formatCompactNumber(n) {
    if (!Number.isFinite(n)) return '0';
    const abs = Math.abs(n);
    if (abs >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
    if (abs >= 1e3 && !Number.isInteger(n)) return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
    return Number.isInteger(n) ? n.toLocaleString('en-US') : String(Math.round(n * 100) / 100);
  }

  function profileTabularData(headers, rows) {
    const rowCount = rows.length;
    const colCount = headers.length;
    const sampleRows = rowCount > 2000 ? rows.slice(0, 2000) : rows;
    const columns = [];

    for (let colIdx = 0; colIdx < colCount; colIdx++) {
      const name = headers[colIdx] || `col_${colIdx + 1}`;
      const rawVals = sampleRows.map((r) => String(r[colIdx] ?? '').trim());
      const nonEmpty = rawVals.filter((v) => v !== '');
      const missing = sampleRows.length - nonEmpty.length;
      const freq = new Map();
      for (const v of nonEmpty) freq.set(v, (freq.get(v) || 0) + 1);
      const uniqueCount = freq.size;
      const topValues = [...freq.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([value, count]) => ({ value, count }));

      const dateHits = nonEmpty.filter((v) => isDateValue(v, name)).length;
      const numPairs = [];
      for (let rIdx = 0; rIdx < sampleRows.length; rIdx++) {
        const parsed = parseNumericValue(rawVals[rIdx]);
        if (parsed !== null) numPairs.push({ rowIdx: rIdx, value: parsed, raw: rawVals[rIdx] });
      }
      const boolHits = nonEmpty.filter((v) => /^(true|false|yes|no|0|1)$/i.test(v)).length;
      const hasCurrencySymbol = nonEmpty.some((v) => /^[$€£¥]/.test(v));
      const hasPctSymbol = nonEmpty.some((v) => /%$/.test(v));

      let type = 'text';
      if (nonEmpty.length > 0 && dateHits >= Math.max(2, nonEmpty.length * 0.7)) {
        type = 'date';
      } else if (nonEmpty.length > 0 && boolHits === nonEmpty.length && uniqueCount <= 2) {
        type = 'boolean';
      } else if (nonEmpty.length > 0 && numPairs.length >= Math.max(2, nonEmpty.length * 0.7)) {
        if (hasCurrencySymbol || /\b(price|revenue|cost|sales|salary|budget|profit|amount|income|spend|fee)\b/i.test(name)) {
          type = 'currency';
        } else if (hasPctSymbol || /\b(pct|percent|percentage|rate|ratio|share|margin|ctr|roi)\b/i.test(name)) {
          type = 'percentage';
        } else if (/\b(id|uuid|key|code|zip|postal)\b/i.test(name) && uniqueCount > nonEmpty.length * 0.9) {
          type = 'id';
        } else {
          type = 'numeric';
        }
      } else if (/\b(country|state|city|region|province|continent|territory)\b/i.test(name) && uniqueCount <= Math.max(50, nonEmpty.length * 0.6)) {
        type = 'geo';
      } else if (/\b(id|uuid|guid|email|phone|url|slug|hash|token)\b/i.test(name) && uniqueCount > nonEmpty.length * 0.85) {
        type = 'id';
      } else if (uniqueCount >= 2 && (uniqueCount <= 30 || uniqueCount <= Math.floor(nonEmpty.length * 0.45))) {
        type = 'categorical';
      } else if (uniqueCount > nonEmpty.length * 0.92 && nonEmpty.length > 35) {
        type = 'id';
      }

      const colProfile = {
        idx: colIdx,
        name,
        type,
        nonEmpty: nonEmpty.length,
        missing,
        uniqueCount,
        topValues,
        isNumeric: type === 'numeric' || type === 'currency' || type === 'percentage',
        stats: null,
        outliers: [],
      };

      if (colProfile.isNumeric && numPairs.length >= 2) {
        const vals = numPairs.map((p) => p.value);
        const sorted = [...vals].sort((a, b) => a - b);
        const sum = vals.reduce((a, b) => a + b, 0);
        const mean = sum / vals.length;
        const mid = Math.floor(sorted.length / 2);
        const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
        const q1 = sorted[Math.floor((sorted.length - 1) * 0.25)];
        const q3 = sorted[Math.floor((sorted.length - 1) * 0.75)];
        const iqr = q3 - q1;
        const std = Math.sqrt(vals.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / vals.length);
        const skew = std > 0 ? (mean - median) / std : 0;

        const loFence = q1 - 1.5 * iqr;
        const hiFence = q3 + 1.5 * iqr;
        const outliers = iqr > 0
          ? numPairs
              .filter((p) => p.value < loFence || p.value > hiFence)
              .slice(0, 5)
              .map((p) => ({
                rowNum: p.rowIdx + 1,
                value: p.value,
                label: String(sampleRows[p.rowIdx]?.[0] ?? `Row ${p.rowIdx + 1}`),
              }))
          : [];

        colProfile.stats = {
          count: vals.length,
          sum: Math.round(sum * 100) / 100,
          mean: Math.round(mean * 100) / 100,
          median: Math.round(median * 100) / 100,
          q1: Math.round(q1 * 100) / 100,
          q3: Math.round(q3 * 100) / 100,
          min: sorted[0],
          max: sorted[sorted.length - 1],
          std: Math.round(std * 100) / 100,
          skewLabel: skew > 0.4 ? 'right-skewed' : skew < -0.4 ? 'left-skewed' : 'roughly symmetric',
          hasNegative: sorted[0] < 0,
        };
        colProfile.outliers = outliers;
      }

      columns.push(colProfile);
    }

    const numericCols = columns.filter((c) => c.isNumeric && c.stats);
    const dateCols = columns.filter((c) => c.type === 'date');
    const catCols = columns.filter((c) => c.type === 'categorical' || c.type === 'geo' || c.type === 'boolean');

    // Pairwise Pearson Correlations (cap at first 8 numeric columns)
    const correlations = [];
    const numSubset = numericCols.slice(0, 8);
    for (let i = 0; i < numSubset.length; i++) {
      for (let j = i + 1; j < numSubset.length; j++) {
        const cA = numSubset[i];
        const cB = numSubset[j];
        const xs = [];
        const ys = [];
        for (const r of sampleRows) {
          const vx = parseNumericValue(r[cA.idx]);
          const vy = parseNumericValue(r[cB.idx]);
          if (vx !== null && vy !== null) {
            xs.push(vx);
            ys.push(vy);
          }
        }
        if (xs.length < 3) continue;
        const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
        const my = ys.reduce((a, b) => a + b, 0) / ys.length;
        let num = 0;
        let dx2 = 0;
        let dy2 = 0;
        for (let k = 0; k < xs.length; k++) {
          const dx = xs[k] - mx;
          const dy = ys[k] - my;
          num += dx * dy;
          dx2 += dx * dx;
          dy2 += dy * dy;
        }
        const denom = Math.sqrt(dx2 * dy2);
        if (denom > 0) {
          const r = Math.round((num / denom) * 1000) / 1000;
          correlations.push({
            colA: cA.name,
            colB: cB.name,
            r,
            absR: Math.abs(r),
            strength: Math.abs(r) >= 0.75 ? 'strong' : Math.abs(r) >= 0.45 ? 'moderate' : 'weak',
            direction: r >= 0 ? 'positive' : 'negative',
          });
        }
      }
    }
    correlations.sort((a, b) => b.absR - a.absR);

    // Time-Series Trend
    const trends = [];
    if (dateCols.length > 0 && numericCols.length > 0) {
      const dCol = dateCols[0];
      const datedRows = sampleRows
        .map((r) => ({ ts: parseSortDate(r[dCol.idx]), rawDate: String(r[dCol.idx] ?? '').trim(), r }))
        .filter((x) => x.ts !== null)
        .sort((a, b) => a.ts - b.ts);

      if (datedRows.length >= 3) {
        for (const nCol of numericCols.slice(0, 3)) {
          const series = datedRows
            .map((x) => ({ rawDate: x.rawDate, val: parseNumericValue(x.r[nCol.idx]) }))
            .filter((x) => x.val !== null);
          if (series.length < 3) continue;
          const first = series[0];
          const last = series[series.length - 1];
          const pctChange = first.val !== 0 ? Math.round(((last.val - first.val) / Math.abs(first.val)) * 1000) / 10 : null;
          let peak = series[0];
          let trough = series[0];
          for (const pt of series) {
            if (pt.val > peak.val) peak = pt;
            if (pt.val < trough.val) trough = pt;
          }
          trends.push({
            dateCol: dCol.name,
            metricCol: nCol.name,
            startDate: first.rawDate,
            endDate: last.rawDate,
            startVal: first.val,
            endVal: last.val,
            pctChange,
            direction: pctChange === null ? 'changed' : pctChange > 5 ? 'upward' : pctChange < -5 ? 'downward' : 'steady',
            peak,
            trough,
          });
        }
      }
    }

    // Category Group-By Breakdown
    const groupBys = [];
    if (catCols.length > 0 && numericCols.length > 0) {
      const sortedCats = [...catCols].sort((a, b) => a.uniqueCount - b.uniqueCount);
      const bestCat = sortedCats[0];
      const bestNum = numericCols[0];
      const groups = new Map();
      let grandTotal = 0;
      for (const r of sampleRows) {
        const key = String(r[bestCat.idx] ?? '').trim() || '(Blank)';
        const val = parseNumericValue(r[bestNum.idx]);
        if (val === null) continue;
        if (!groups.has(key)) groups.set(key, { key, count: 0, sum: 0 });
        const g = groups.get(key);
        g.count++;
        g.sum += val;
        grandTotal += val;
      }
      const items = [...groups.values()]
        .map((g) => ({
          key: g.key,
          count: g.count,
          sum: Math.round(g.sum * 100) / 100,
          mean: Math.round((g.sum / g.count) * 100) / 100,
          sharePct: grandTotal > 0 ? Math.round((g.sum / grandTotal) * 1000) / 10 : 0,
        }))
        .sort((a, b) => b.sum - a.sum);
      if (items.length >= 2) {
        groupBys.push({ catCol: bestCat.name, metricCol: bestNum.name, items });
      }
    }

    // Duplicate check
    const seenRows = new Set();
    let duplicateRows = 0;
    for (const r of sampleRows) {
      const sig = r.join('\u0001');
      if (seenRows.has(sig)) duplicateRows++;
      else seenRows.add(sig);
    }

    return {
      rowCount,
      colCount,
      sampled: rowCount > 2000,
      columns,
      numericCols,
      dateCols,
      catCols,
      correlations,
      trends,
      groupBys,
      duplicateRows,
      missingCols: columns.filter((c) => c.missing > 0),
    };
  }

  // -------------------- Chart Recommendation & Visualization Reasoner --------------------
  function buildAsciiBarChart(items, maxBars = 6) {
    const top = items.slice(0, maxBars);
    const maxVal = Math.max(...top.map((i) => Math.abs(i.sum)), 1);
    return top
      .map((i) => {
        const width = Math.max(1, Math.round((Math.abs(i.sum) / maxVal) * 18));
        const bar = '█'.repeat(width);
        const label = i.key.slice(0, 14).padEnd(14, ' ');
        return `${label} │ ${bar} ${formatCompactNumber(i.sum)} (${i.sharePct}%)`;
      })
      .join('\n');
  }

  function recommendChartsForDataset(name, profile, userText, intent, logThought) {
    const { rowCount, columns, numericCols, dateCols, catCols, correlations, trends, groupBys, missingCols } = profile;
    const candidates = [];

    const primaryNum = numericCols[0] || null;
    const secondaryNum = numericCols[1] || null;
    const primaryDate = dateCols[0] || null;
    const primaryCat = [...catCols].sort((a, b) => a.uniqueCount - b.uniqueCount)[0] || null;
    const secondaryCat = [...catCols].sort((a, b) => a.uniqueCount - b.uniqueCount)[1] || null;
    const topCorr = correlations[0] || null;

    if (typeof logThought === 'function') {
      logThought(
        `• Profiled ${name}: ${rowCount} rows, ${columns.length} cols (` +
          `dates=${dateCols.map((c) => c.name).join(',') || 'none'}, ` +
          `cats=${catCols.map((c) => `${c.name}[${c.uniqueCount}]`).join(',') || 'none'}, ` +
          `nums=${numericCols.map((c) => c.name).join(',') || 'none'})`
      );
    }

    // 1. Line / Area Chart
    if (primaryDate && primaryNum) {
      const isMultiSeries = Boolean(primaryCat && primaryCat.uniqueCount <= 6);
      const trend = trends[0];
      const trendNote = trend
        ? ` Shows a **${trend.direction}** trajectory (${trend.pctChange !== null ? `${trend.pctChange >= 0 ? '+' : ''}${trend.pctChange}%` : ''} from \`${trend.startDate}\` to \`${trend.endDate}\`).`
        : '';
      candidates.push({
        type: isMultiSeries ? 'Multi-Series Line Chart' : 'Line Chart',
        score: 96,
        xAxis: primaryDate.name,
        yAxis: numericCols.slice(0, 2).map((c) => c.name).join(' / '),
        series: isMultiSeries ? primaryCat.name : 'None (single series)',
        why: `You have a time column (\`${primaryDate.name}\`) paired with numeric metric(s) (\`${primaryNum.name}\`). A line chart makes temporal trends, seasonality, and inflection points immediately readable.${trendNote}`,
        chartJsType: 'line',
        xCol: primaryDate.name,
        yCol: primaryNum.name,
      });
    }

    // 2. Scatter Plot (with trendline)
    if (numericCols.length >= 2) {
      const colA = topCorr ? topCorr.colA : primaryNum.name;
      const colB = topCorr ? topCorr.colB : secondaryNum.name;
      const corrBoost = topCorr && topCorr.absR >= 0.55 ? 95 : 78;
      const corrText = topCorr
        ? ` Detected a **${topCorr.strength} ${topCorr.direction} correlation** (\`r = ${topCorr.r}\`) between \`${colA}\` and \`${colB}\`.`
        : '';
      candidates.push({
        type: 'Scatter Plot (with Trendline)',
        score: corrBoost,
        xAxis: colA,
        yAxis: colB,
        series: primaryCat && primaryCat.uniqueCount <= 8 ? `${primaryCat.name} (color)` : 'None',
        why: `Ideal for revealing relationships, clusters, and outliers between two continuous variables (\`${colA}\` vs. \`${colB}\`).${corrText}`,
        chartJsType: 'scatter',
        xCol: colA,
        yCol: colB,
      });
    }

    // 3. Sorted Bar / Horizontal Bar Chart
    if (primaryCat && primaryNum) {
      const highCard = primaryCat.uniqueCount > 7 || primaryCat.topValues.some((t) => t.value.length > 12);
      candidates.push({
        type: highCard ? 'Sorted Horizontal Bar Chart' : 'Sorted Vertical Bar Chart',
        score: primaryDate ? 82 : 94,
        xAxis: highCard ? `${primaryNum.name} (sum/avg)` : primaryCat.name,
        yAxis: highCard ? primaryCat.name : `${primaryNum.name} (sum/avg)`,
        series: secondaryCat && secondaryCat.uniqueCount <= 5 ? `${secondaryCat.name} (stacked/grouped)` : 'None',
        why: `\`${primaryCat.name}\` has **${primaryCat.uniqueCount}** distinct categories compared against \`${primaryNum.name}\`. ${highCard ? 'Horizontal bars prevent label crowding and make ranking effortless.' : 'Vertical bars give an instant side-by-side comparison.'}`,
        chartJsType: 'bar',
        xCol: primaryCat.name,
        yCol: primaryNum.name,
      });
    }

    // 4. Grouped / Stacked Bar Chart
    if (primaryCat && secondaryCat && primaryNum) {
      candidates.push({
        type: 'Grouped / Stacked Bar Chart',
        score: 84,
        xAxis: primaryCat.name,
        yAxis: primaryNum.name,
        series: secondaryCat.name,
        why: `Compares \`${primaryNum.name}\` across \`${primaryCat.name}\` broken down by \`${secondaryCat.name}\` (${secondaryCat.uniqueCount} sub-groups).`,
        chartJsType: 'bar',
        xCol: primaryCat.name,
        yCol: primaryNum.name,
      });
    }

    // 5. Bubble Chart
    if (numericCols.length >= 3) {
      candidates.push({
        type: 'Bubble Chart',
        score: 74,
        xAxis: numericCols[0].name,
        yAxis: numericCols[1].name,
        series: `${numericCols[2].name} (bubble size)`,
        why: `Encodes three numeric dimensions (\`${numericCols[0].name}\`, \`${numericCols[1].name}\`, \`${numericCols[2].name}\`) simultaneously.`,
        chartJsType: 'bubble',
        xCol: numericCols[0].name,
        yCol: numericCols[1].name,
      });
    }

    // 6. Histogram / Box Plot
    if (primaryNum) {
      const hasOutliers = primaryNum.outliers.length > 0;
      const skewed = primaryNum.stats.skewLabel !== 'roughly symmetric';
      candidates.push({
        type: hasOutliers ? 'Box Plot + Histogram' : 'Histogram',
        score: numericCols.length === 1 && !primaryCat && !primaryDate ? 92 : hasOutliers || skewed ? 72 : 58,
        xAxis: `${primaryNum.name} (bins)`,
        yAxis: 'Frequency / Count',
        series: primaryCat && primaryCat.uniqueCount <= 6 ? `${primaryCat.name} (side-by-side box plots)` : 'None',
        why: `Reveals the distribution of \`${primaryNum.name}\` (${primaryNum.stats.skewLabel}, range \`${primaryNum.stats.min}\`–\`${primaryNum.stats.max}\`${hasOutliers ? `, ${primaryNum.outliers.length} outlier(s) detected` : ''}).`,
        chartJsType: 'bar',
        xCol: primaryNum.name,
        yCol: 'count',
      });
    }

    // 7. Correlation Heatmap
    if (numericCols.length >= 4) {
      candidates.push({
        type: 'Correlation Heatmap',
        score: 77,
        xAxis: 'Numeric Columns',
        yAxis: 'Numeric Columns',
        series: 'Pearson r (-1 to +1)',
        why: `With **${numericCols.length}** numeric columns, a heatmap summarizes all pairwise relationships at a glance.`,
        chartJsType: 'matrix',
        xCol: numericCols[0].name,
        yCol: numericCols[1].name,
      });
    }

    // 8. Donut / Pie Chart (strictly when appropriate)
    if (primaryCat && primaryNum && primaryCat.uniqueCount >= 2 && primaryCat.uniqueCount <= 5 && !primaryNum.stats.hasNegative) {
      candidates.push({
        type: 'Donut Chart',
        score: 68,
        xAxis: 'Part-to-whole share',
        yAxis: primaryNum.name,
        series: primaryCat.name,
        why: `\`${primaryCat.name}\` has only **${primaryCat.uniqueCount}** positive categories, making part-to-whole shares easy to read (though a sorted bar chart is still more precise).`,
        chartJsType: 'doughnut',
        xCol: primaryCat.name,
        yCol: primaryNum.name,
      });
    }

    // Pure categorical frequency bar chart if no numeric columns
    if (candidates.length === 0 && primaryCat) {
      candidates.push({
        type: 'Category Frequency Bar Chart',
        score: 90,
        xAxis: primaryCat.name,
        yAxis: 'Row Count',
        series: 'None',
        why: `No continuous numeric metric was detected, so counting occurrences of \`${primaryCat.name}\` (${primaryCat.uniqueCount} unique values) is the clearest visual.`,
        chartJsType: 'bar',
        xCol: primaryCat.name,
        yCol: 'count',
      });
    }

    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];
    if (!best) {
      return `### 📊 Chart Recommendation for ${name}\n\nThis file does not have enough structured numeric, date, or categorical columns to plot directly. Consider extracting or aggregating fields into numeric metrics first.`;
    }

    if (typeof logThought === 'function') {
      logThought(`• Scored ${candidates.length} chart types → Winner: ${best.type} (score ${best.score})`);
    }

    const parts = [];
    parts.push(`### 🏆 Best Chart for \`${name}\`: **${best.type}**`);
    parts.push(
      `**Recommended Mapping:**\n` +
      `- **X-Axis:** \`${best.xAxis}\`\n` +
      `- **Y-Axis:** \`${best.yAxis}\`\n` +
      `- **Series / Color:** ${best.series}\n` +
      `- **Why it fits:** ${best.why}`
    );

    if (candidates.length > 1) {
      const alts = candidates.slice(1, 3).map((c, idx) => `${idx + 2}. **${c.type}** (\`${c.xAxis}\` × \`${c.yAxis}\`) — ${c.why}`);
      parts.push(`**Strong Alternatives:**\n${alts.join('\n')}`);
    }

    // Pitfalls & Data Prep Warnings
    const pitfalls = [];
    if (primaryCat && primaryCat.uniqueCount > 5) {
      pitfalls.push(`**Avoid a Pie/Donut Chart:** \`${primaryCat.name}\` has ${primaryCat.uniqueCount} categories — slices become unreadable; use a sorted bar chart instead.`);
    }
    if (primaryNum?.stats?.hasNegative) {
      pitfalls.push(`**Avoid Stacked/Pie Charts for \`${primaryNum.name}\`:** Negative values (\`min = ${primaryNum.stats.min}\`) distort part-to-whole visuals.`);
    }
    if (missingCols.length > 0) {
      pitfalls.push(`**Handle Missing Values:** ${missingCols.map((c) => `\`${c.name}\` (${c.missing} missing)`).join(', ')} before plotting.`);
    }
    if (primaryNum && primaryNum.outliers.length > 0) {
      pitfalls.push(`**Outliers Detected in \`${primaryNum.name}\`:** ${primaryNum.outliers.length} extreme value(s) (e.g., \`${primaryNum.outliers[0].value}\` at ${primaryNum.outliers[0].label}) may compress the scale — consider annotations or a log axis.`);
    }
    if (pitfalls.length > 0) {
      parts.push(`**⚠️ Pitfalls & Data Prep:**\n${pitfalls.map((p) => `- ${p}`).join('\n')}`);
    }

    // Quick visual preview if group-by exists
    if (groupBys.length > 0 && !intent.wantsConcise) {
      const gb = groupBys[0];
      parts.push(`**Preview (${gb.metricCol} by ${gb.catCol}):**\n\`\`\`text\n${buildAsciiBarChart(gb.items)}\n\`\`\``);
    }

    // Tailored Visualization Code
    if (!intent.wantsConcise) {
      if (intent.wantsPython) {
        const pyPlot =
          best.chartJsType === 'line'
            ? `df['${best.xCol}'] = pd.to_datetime(df['${best.xCol}'])\ndf.sort_values('${best.xCol}').plot(x='${best.xCol}', y='${best.yCol}', kind='line', marker='o', title='${best.yCol} over ${best.xCol}')`
            : best.chartJsType === 'scatter'
              ? `df.plot.scatter(x='${best.xCol}', y='${best.yCol}', alpha=0.75, title='${best.yCol} vs ${best.xCol}')`
              : `df.groupby('${best.xCol}')['${best.yCol === 'count' ? best.xCol : best.yCol}'].${best.yCol === 'count' ? 'count' : 'sum'}().sort_values().plot(kind='barh', title='${best.yCol} by ${best.xCol}')`;
        parts.push(`**Python (pandas + matplotlib) Starter:**\n\`\`\`python\nimport pandas as pd\nimport matplotlib.pyplot as plt\n\ndf = pd.read_csv("${name}")\n${pyPlot}\nplt.tight_layout()\nplt.show()\n\`\`\``);
      } else {
        parts.push(
          `**Chart.js Starter:**\n\`\`\`javascript\nnew Chart(ctx, {\n  type: '${best.chartJsType === 'matrix' ? 'bar' : best.chartJsType}',\n  data: {\n    labels: rows.map(r => r['${best.xCol}']),\n    datasets: [{\n      label: '${best.yCol}',\n      data: rows.map(r => Number(r['${best.yCol === 'count' ? best.xCol : best.yCol}'])),\n    }]\n  },\n  options: { responsive: true, plugins: { title: { display: true, text: '${best.type}: ${best.yCol} vs ${best.xCol}' } } }\n});\n\`\`\``
        );
      }
    }

    return parts.join('\n\n');
  }

  function buildTabularInsightsReport(name, profile, logThought) {
    const { rowCount, colCount, columns, numericCols, correlations, trends, groupBys, duplicateRows, missingCols } = profile;
    if (typeof logThought === 'function') {
      logThought(`• Synthesizing statistical insights across ${rowCount} rows × ${colCount} columns...`);
    }
    const parts = [`### 🔍 Deep Insights for \`${name}\` (${rowCount} rows × ${colCount} columns)`];

    const findings = [];
    if (trends.length > 0) {
      const t = trends[0];
      findings.push(
        `**Trend (${t.metricCol}):** ${t.direction} (${t.pctChange !== null ? `${t.pctChange >= 0 ? '+' : ''}${t.pctChange}%` : ''} from \`${t.startDate}\` to \`${t.endDate}\`). Peak: \`${formatCompactNumber(t.peak.val)}\` (${t.peak.rawDate}); Trough: \`${formatCompactNumber(t.trough.val)}\` (${t.trough.rawDate}).`
      );
    }
    if (correlations.length > 0) {
      const top = correlations[0];
      findings.push(
        `**Strongest Correlation:** \`${top.colA}\` & \`${top.colB}\` have a **${top.strength} ${top.direction}** relationship (\`r = ${top.r}\`).`
      );
    }
    if (groupBys.length > 0) {
      const gb = groupBys[0];
      const leader = gb.items[0];
      const trailer = gb.items[gb.items.length - 1];
      findings.push(
        `**Category Leaders (${gb.metricCol} by ${gb.catCol}):** Highest is **${leader.key}** (\`${formatCompactNumber(leader.sum)}\`, ${leader.sharePct}% share); lowest is **${trailer.key}** (\`${formatCompactNumber(trailer.sum)}\`, ${trailer.sharePct}% share).`
      );
    }
    const allOutliers = numericCols.flatMap((c) => c.outliers.map((o) => ({ col: c.name, ...o })));
    if (allOutliers.length > 0) {
      findings.push(
        `**Outliers Detected (${allOutliers.length}):** ` +
          allOutliers.slice(0, 4).map((o) => `\`${o.col}=${o.value}\` (${o.label}, row ${o.rowNum})`).join(', ')
      );
    }
    if (missingCols.length > 0 || duplicateRows > 0) {
      const qIssues = [];
      if (duplicateRows > 0) qIssues.push(`${duplicateRows} duplicate row(s)`);
      if (missingCols.length > 0) qIssues.push(`missing values in ${missingCols.map((c) => `\`${c.name}\` (${c.missing})`).join(', ')}`);
      findings.push(`**Data Quality:** ${qIssues.join('; ')}.`);
    }

    if (findings.length > 0) {
      parts.push(`**Key Findings:**\n${findings.map((f) => `- ${f}`).join('\n')}`);
    }

    if (numericCols.length > 0) {
      const statLines = numericCols.slice(0, 6).map(
        (c) => `- **${c.name}** (*${c.type}*): mean=${c.stats.mean}, median=${c.stats.median}, min=${c.stats.min}, max=${c.stats.max}, std=${c.stats.std} (*${c.stats.skewLabel}*)`
      );
      parts.push(`**Numeric Distributions:**\n${statLines.join('\n')}`);
    }

    const schemaLine = columns.map((c) => `\`${c.name}\` (${c.type})`).join(' · ');
    parts.push(`**Inferred Schema:** ${schemaLine}`);
    return parts.join('\n\n');
  }

  function answerTabularQuestion(name, profile, headers, rows, userText) {
    const lower = userText.toLowerCase();
    const { correlations, groupBys, numericCols, missingCols, duplicateRows } = profile;

    // 1. Missing values / data quality
    if (/\b(missing|null|blank|empty|duplicate|clean)\b/i.test(lower)) {
      const lines = [];
      if (missingCols.length > 0) {
        lines.push(`**Missing Values:** ${missingCols.map((c) => `\`${c.name}\` (${c.missing} blank)`).join(', ')}`);
      } else {
        lines.push('**Missing Values:** None — every cell is populated.');
      }
      lines.push(`**Duplicate Rows:** ${duplicateRows}`);
      return `### 🧹 Data Quality Check for \`${name}\`\n\n${lines.join('\n\n')}`;
    }

    // 2. Correlation question
    if (/\bcorrelat/i.test(lower) && correlations.length > 0) {
      const topLines = correlations.slice(0, 5).map(
        (c) => `- \`${c.colA}\` ↔ \`${c.colB}\`: **r = ${c.r}** (${c.strength} ${c.direction})`
      );
      return `### 📈 Correlations in \`${name}\`\n\n${topLines.join('\n')}`;
    }

    // 3. Highest / lowest / group-by question
    if (/\b(highest|largest|most|biggest|lowest|smallest|least|by|group)\b/i.test(lower)) {
      const mentionedCat = profile.catCols.find((c) => lower.includes(c.name.toLowerCase()));
      const mentionedNum = numericCols.find((c) => lower.includes(c.name.toLowerCase()));
      const catCol = mentionedCat || profile.catCols[0];
      const numCol = mentionedNum || numericCols[0];

      if (catCol && numCol) {
        const groups = new Map();
        for (const r of rows) {
          const k = String(r[catCol.idx] ?? '').trim() || '(Blank)';
          const v = parseNumericValue(r[numCol.idx]);
          if (v === null) continue;
          if (!groups.has(k)) groups.set(k, { key: k, sum: 0, count: 0 });
          const g = groups.get(k);
          g.sum += v;
          g.count++;
        }
        const sorted = [...groups.values()].sort((a, b) => b.sum - a.sum);
        if (sorted.length > 0) {
          const wantLowest = /\b(lowest|smallest|least|bottom)\b/i.test(lower);
          const winner = wantLowest ? sorted[sorted.length - 1] : sorted[0];
          const tableRows = sorted.slice(0, 8).map(
            (g) => `| ${g.key} | ${formatCompactNumber(g.sum)} | ${formatCompactNumber(g.sum / g.count)} | ${g.count} |`
          );
          return (
            `### 📊 ${numCol.name} by ${catCol.name} in \`${name}\`\n\n` +
            `**${wantLowest ? 'Lowest' : 'Highest'}:** **${winner.key}** with total \`${formatCompactNumber(winner.sum)}\` (avg \`${formatCompactNumber(winner.sum / winner.count)}\` across ${winner.count} rows).\n\n` +
            `| ${catCol.name} | Total ${numCol.name} | Average | Count |\n| --- | --- | --- | --- |\n${tableRows.join('\n')}`
          );
        }
      }
    }

    // 4. Specific column stats (average/mean/median/sum/min/max)
    const targetNum = numericCols.find((c) => lower.includes(c.name.toLowerCase()));
    if (targetNum) {
      const s = targetNum.stats;
      return (
        `### 📊 \`${targetNum.name}\` in \`${name}\`\n\n` +
        `- **Mean:** \`${s.mean}\` · **Median:** \`${s.median}\`\n` +
        `- **Sum:** \`${s.sum}\` · **Range:** \`${s.min}\` to \`${s.max}\` · **Std Dev:** \`${s.std}\``
      );
    }

    return '';
  }

  function analyzeCsvFile(name, text, userText, logThought) {
    const delim = name.endsWith('.tsv') ? '\t' : ',';
    const rawLines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (rawLines.length === 0) return `📊 **${name}** is empty.`;
    const headers = parseDelimitedRow(rawLines[0], delim);
    const rows = rawLines.slice(1).map((l) => parseDelimitedRow(l, delim));
    const intent = analyzeUserIntent(userText, true);

    if (/\b(to json|convert.*json|as json)\b/i.test(userText)) {
      const objects = rows.slice(0, 15).map((r) => {
        const obj = {};
        headers.forEach((h, idx) => {
          obj[h || `col_${idx + 1}`] = r[idx] ?? '';
        });
        return obj;
      });
      return `### 📊 ${name} → JSON (first ${objects.length} rows)\n\n\`\`\`json\n${JSON.stringify(objects, null, 2)}\n\`\`\``;
    }

    const profile = profileTabularData(headers, rows);

    if (intent.isChart) {
      return recommendChartsForDataset(name, profile, userText, intent, logThought);
    }

    if (intent.isInsights) {
      return buildTabularInsightsReport(name, profile, logThought);
    }

    if (intent.isDataQA) {
      const qaAnswer = answerTabularQuestion(name, profile, headers, rows, userText);
      if (qaAnswer) return qaAnswer;
    }

    const qTokens = tokenizeKeywords(userText);
    const matchedRows = qTokens.length
      ? rows.filter((r) => scoreOverlap(qTokens, r.join(' ')) > 0).slice(0, 6)
      : [];

    // Check for targeted top-N query
    let targetedInsight = '';
    const topM = userText.toLowerCase().match(/\btop\s+(\d{1,2})\s+(?:by\s+)?([a-z0-9_ -]+)/i);
    if (topM) {
      const n = Math.min(10, Number(topM[1]));
      const targetCol = headers.findIndex((h) => h.toLowerCase().includes(topM[2].trim()));
      if (targetCol >= 0) {
        const sortedRows = [...rows]
          .filter((r) => parseNumericValue(r[targetCol]) !== null)
          .sort((a, b) => parseNumericValue(b[targetCol]) - parseNumericValue(a[targetCol]))
          .slice(0, n);
        if (sortedRows.length > 0) {
          targetedInsight =
            `**Top ${sortedRows.length} by ${headers[targetCol]}:**\n` +
            sortedRows.map((r, i) => `${i + 1}. ${headers.map((h, idx) => `${h}: \`${r[idx]}\``).join(' · ')}`).join('\n');
        }
      }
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
      `**Schema:** ${profile.columns.map((c) => `\`${c.name}\` (*${c.type}*)`).join(' · ')}`,
    ];
    if (targetedInsight) parts.push(targetedInsight);
    parts.push(matchedRows.length ? `**Matching Rows (${matchedRows.length}):**\n${table}` : `**Preview:**\n${table}`);
    if (profile.numericCols.length > 0) {
      parts.push(
        `**Numeric Column Stats:**\n` +
          profile.numericCols.slice(0, 6).map((c) => `- **${c.name}**: sum=${c.stats.sum}, avg=${c.stats.mean}, median=${c.stats.median}, min=${c.stats.min}, max=${c.stats.max}`).join('\n')
      );
    }
    return parts.join('\n\n');
  }

  function searchJsonDeep(node, qTokens, path = '$', hits = []) {
    if (hits.length >= 12) return hits;
    if (node && typeof node === 'object') {
      const entries = Array.isArray(node) ? node.map((v, i) => [`[${i}]`, v]) : Object.entries(node);
      for (const [k, v] of entries) {
        const nextPath = Array.isArray(node) ? `${path}${k}` : `${path}.${k}`;
        const keyStr = String(k);
        const valPreview = typeof v === 'object' ? '' : String(v);
        if (scoreOverlap(qTokens, `${keyStr} ${valPreview}`) > 0) {
          hits.push({ path: nextPath, value: v });
          if (hits.length >= 12) break;
        }
        if (v && typeof v === 'object') {
          searchJsonDeep(v, qTokens, nextPath, hits);
        }
      }
    }
    return hits;
  }

  function analyzeJsonFile(name, text, userText, logThought) {
    try {
      const parsed = JSON.parse(text);
      const lower = userText.toLowerCase();
      if (/\b(pretty|format|beautify)\b/i.test(lower)) {
        return `### 🧩 Formatted ${name}\n\n\`\`\`json\n${JSON.stringify(parsed, null, 2).slice(0, 3500)}\n\`\`\``;
      }
      const intent = analyzeUserIntent(userText, true);
      if (Array.isArray(parsed) && parsed.length >= 2 && parsed[0] && typeof parsed[0] === 'object' && !Array.isArray(parsed[0])) {
        if (intent.isChart || intent.isInsights || intent.isDataQA) {
          const headers = [...new Set(parsed.slice(0, 50).flatMap((item) => (item && typeof item === 'object' ? Object.keys(item) : [])))];
          const rows = parsed.map((item) => headers.map((h) => String(item?.[h] ?? '')));
          const profile = profileTabularData(headers, rows);
          if (intent.isChart) return recommendChartsForDataset(name, profile, userText, intent, logThought);
          if (intent.isInsights) return buildTabularInsightsReport(name, profile, logThought);
          if (intent.isDataQA) {
            const qaAnswer = answerTabularQuestion(name, profile, headers, rows, userText);
            if (qaAnswer) return qaAnswer;
          }
        }
      }

      const qTokens = tokenizeKeywords(userText);
      const deepHits = qTokens.length ? searchJsonDeep(parsed, qTokens) : [];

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
        if (deepHits.length > 0) {
          out += `\n\n**Matched Paths:**\n` + deepHits.slice(0, 6).map((h) => `- \`${h.path}\`: \`${JSON.stringify(h.value).slice(0, 120)}\``).join('\n');
        }
        return out;
      }

      const keys = Object.keys(parsed);
      let out = `### 🧩 ${name} — Valid JSON Object (${keys.length} top-level keys)\n\n**Keys:** \`${keys.slice(0, 15).join('`, `')}\``;
      if (deepHits.length > 0) {
        out += `\n\n**Matched Fields:**\n` + deepHits.slice(0, 8).map((h) => `- \`${h.path}\`: \`${JSON.stringify(h.value).slice(0, 160)}\``).join('\n');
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
        if (funcs.length >= 25) break;
      }
    }

    const imports = [];
    for (const l of lines) {
      const imp = l.match(/^\s*(?:import|from)\s+['"]?([a-zA-Z0-9_@./-]+)/);
      if (imp && !imports.includes(imp[1])) imports.push(imp[1]);
      if (imports.length >= 12) break;
    }

    const todos = lines
      .map((l, idx) => ({ line: idx + 1, text: l.trim() }))
      .filter((x) => /\b(TODO|FIXME|HACK|BUG)\b/.test(x.text))
      .slice(0, 5);

    const issues = [];
    if (/\beval\s*\(/.test(text)) issues.push('Uses `eval(...)` which is a security/performance risk.');
    if (/\b(?:innerHTML|outerHTML|dangerouslySetInnerHTML)\b/.test(text)) {
      issues.push('Direct HTML injection (`innerHTML` / `dangerouslySetInnerHTML`) — verify input sanitization to prevent XSS.');
    }
    if (/except\s*:/.test(text)) issues.push('Contains bare `except:` clauses (prefer specific exception types).');
    if (/(?:api[_-]?key|secret|token)\s*[:=]\s*['"][A-Za-z0-9_\-]{16,}['"]/i.test(text)) {
      issues.push('Possible hardcoded secret/API key detected.');
    }
    if (/\basync\s+(?:function|def)\b/.test(text) && !/\bawait\b/.test(text)) {
      issues.push('Declares `async` function(s) without any `await` expression.');
    }
    const consoleLogs = (text.match(/\bconsole\.log\s*\(/g) || []).length;
    if (consoleLogs >= 3) {
      issues.push(`Contains ${consoleLogs} \`console.log()\` calls (consider structured logging or cleanup).`);
    }
    const opens = (text.match(/\{/g) || []).length;
    const closes = (text.match(/\}/g) || []).length;
    if (ext !== 'py' && opens !== closes) {
      issues.push(`Unbalanced curly braces detected (${opens} \`{\` vs ${closes} \`}\`).`);
    }

    const intent = analyzeUserIntent(userText, true);
    if (intent.isCodeTests && funcs.length > 0) {
      const isPy = ext === 'py';
      const testBlock = isPy
        ? `\`\`\`python\nimport pytest\nfrom ${name.replace(/\.py$/, '')} import ${funcs.slice(0, 4).join(', ')}\n\n` +
          funcs.slice(0, 4).map((fn) => `def test_${fn}_basic():\n    # TODO: arrange inputs and assert expected output\n    assert ${fn} is not None\n`).join('\n') +
          '```'
        : `\`\`\`javascript\nimport assert from 'node:assert/strict';\n// import { ${funcs.slice(0, 4).join(', ')} } from './${name}';\n\n` +
          funcs.slice(0, 4).map((fn) => `// Test ${fn}\nassert.equal(typeof ${fn}, 'function');\n`).join('\n') +
          '```';
      return `### 🧪 Unit Test Starter for \`${name}\`\n\n**Detected Targets:** \`${funcs.join('`, `')}\`\n\n${testBlock}`;
    }

    const out = [
      `### 💻 ${name} (${lines.length} lines, ${ext.toUpperCase() || 'CODE'})`,
    ];
    if (imports.length > 0) {
      out.push(`**Imports:** \`${imports.join('`, `')}\``);
    }
    if (funcs.length > 0) {
      out.push(`**Functions / Classes (${funcs.length}):** \`${funcs.join('`, `')}\``);
    }
    if (issues.length > 0 && /\b(bug|review|check|issue|error|fix|audit|security)\b/i.test(lower)) {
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
        .slice(0, 5);
      if (hitLines.length > 0) {
        const snippetLines = [];
        const added = new Set();
        for (const h of hitLines) {
          for (let ln = Math.max(1, h.num - 1); ln <= Math.min(lines.length, h.num + 1); ln++) {
            if (!added.has(ln)) {
              added.add(ln);
              snippetLines.push(`${ln}: ${lines[ln - 1]}`);
            }
          }
        }
        out.push('**Relevant Lines (with context):**\n```' + ext + '\n' + snippetLines.join('\n') + '\n```');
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
    const isLog = name.endsWith('.log') || /\b(error|exception|traceback|warn|cluster)\b/i.test(userText);

    if (isLog) {
      const errLines = lines
        .map((l, idx) => ({ num: idx + 1, text: l.trim() }))
        .filter((x) => /\b(error|exception|fatal|fail|warn|traceback)\b/i.test(x.text));
      if (errLines.length > 0) {
        const clusters = new Map();
        for (const e of errLines) {
          const sig = e.text
            .replace(/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\s*/i, '')
            .replace(/\b\d+\b/g, '<N>')
            .slice(0, 110);
          if (!clusters.has(sig)) {
            clusters.set(sig, { sample: e.text.slice(0, 130), count: 0, firstLine: e.num, lastLine: e.num });
          }
          const c = clusters.get(sig);
          c.count++;
          c.lastLine = e.num;
        }
        const sortedClusters = [...clusters.values()].sort((a, b) => b.count - a.count).slice(0, 8);
        return (
          `### 📋 ${name} (${lines.length} lines · ${errLines.length} error/warning lines)\n\n` +
          '**Clustered Error Patterns:**\n' +
          sortedClusters
            .map((c) => `- **${c.count}×** (L${c.firstLine}${c.lastLine !== c.firstLine ? `–L${c.lastLine}` : ''}): \`${c.sample}\``)
            .join('\n')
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

  async function inspectAttachments(history, userText, logThought) {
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
        reports.push(analyzeCsvFile(name, decoded, userText, logThought));
      } else if (lowerName.endsWith('.json') || att.mimeType === 'application/json') {
        reports.push(analyzeJsonFile(name, decoded, userText, logThought));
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
      return { isNav: true, explicitNav: true, url: urlMatch[0], followTop: false, query: raw.replace(urlMatch[0], '').trim() };
    }

    // Follow-up link click: "open link 2" / "click 3" / "visit link 1"
    const linkNum = raw.match(/\b(?:open|click|visit|follow|go\s+to)\s+(?:link\s*)?#?(\d{1,2})\b/i);
    if (linkNum && lastNavState.pageLinks.length > 0) {
      const idx = Number(linkNum[1]) - 1;
      if (idx >= 0 && idx < lastNavState.pageLinks.length) {
        return { isNav: true, explicitNav: true, url: lastNavState.pageLinks[idx].url, followTop: false, query: lastNavState.pageLinks[idx].text };
      }
    }

    // Bare domain navigation: "go to wikipedia.org" or "open docs.python.org/3/"
    const domainMatch = raw.match(/\b(?:go\s+to|open|visit|navigate\s+to|browse|read|check)\s+(?:https?:\/\/)?([a-z0-9.-]+\.[a-z]{2,}(?:\/[^\s]*)?)/i);
    if (domainMatch && !/\.(json|csv|tsv|py|js|ts|md|txt|html|css)$/i.test(domainMatch[1])) {
      return { isNav: true, explicitNav: true, url: `https://${domainMatch[1]}`, followTop: false, query: raw };
    }

    // Explicit web search intent
    const explicitSearch = /\b(search\s+(?:the\s+)?(?:web|internet|online|for)|look\s+up|google|browse|navigate\s+to)\b/i.test(raw);
    const softSearch = /\b(latest|news|current|today)\b/i.test(raw);
    return { isNav: explicitSearch || softSearch, explicitNav: explicitSearch, url: '', followTop: true, query: raw };
  }

  function buildContextualSearchQuery(userText, history = []) {
    const raw = String(userText || '').trim();
    const cleaned = raw
      .replace(/https?:\/\/[^\s]+/gi, ' ')
      .replace(/^(?:can\s+you\s+(?:please\s+)?|could\s+you\s+(?:please\s+)?|please\s+|i\s+want\s+to\s+know\s+|tell\s+me\s+(?:about\s+)?|explain\s+(?:to\s+me\s+)?)/i, '')
      .replace(/\b(search\s+(?:the\s+)?(?:web|internet|online)\s+(?:for|about)?|look\s+up|google|navigate\s+to|go\s+to|open\s+link\s*\d*)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const hasPronoun = /\b(it|its|they|them|their|this|that|he|she|his|her|there|one)\b/i.test(cleaned);
    const curTokens = tokenizeRaw(cleaned);

    if ((hasPronoun || curTokens.length <= 2) && Array.isArray(history) && history.length > 0) {
      const prevUsers = history
        .filter((m) => m && m.role === 'user' && m.text && m.text.trim() !== raw)
        .slice(-2);
      const contextKeywords = [];
      for (const pm of prevUsers) {
        for (const tok of tokenizeRaw(pm.text)) {
          if (!curTokens.includes(tok) && !contextKeywords.includes(tok)) {
            contextKeywords.push(tok);
          }
          if (contextKeywords.length >= 4) break;
        }
      }
      if (contextKeywords.length > 0) {
        return `${contextKeywords.join(' ')} ${cleaned}`.trim().slice(0, 180);
      }
    }
    return cleaned.slice(0, 180);
  }

  async function runWebNavigation(userText, signal, history = []) {
    const nav = detectNavigationIntent(userText);
    const contextualQuery = nav.url ? (nav.query || userText) : buildContextualSearchQuery(nav.query || userText, history);

    try {
      const resp = await fetch('/api/prismbot/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: contextualQuery || nav.url,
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
      return { ...data, sources, contextualQuery };
    } catch {
      return null;
    }
  }

  function formatWebNavigationAnswer(userText, webData, prefs) {
    const queryForRank = webData?.contextualQuery || userText;
    const qTokens = tokenizeKeywords(queryForRank);
    const out = [];

    const wikiRelevant = webData.wikiSummary && scoreOverlap(qTokens, `${webData.pageTitle || ''} ${webData.wikiSummary}`) >= 0.15;
    if (wikiRelevant) {
      const sentences = webData.wikiSummary.split(/(?<=[.!?])\s+/).filter(Boolean);
      out.push(`### 🌐 ${webData.pageTitle || 'Summary'}\n\n${sentences.slice(0, prefs.concise ? 2 : 4).join(' ')}`);
    } else if (webData.pageExcerpt) {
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
    }

    const sortedResults = Array.isArray(webData.results)
      ? [...webData.results]
          .map((r) => ({ ...r, _sc: scoreOverlap(qTokens, `${r.title || ''} ${r.snippet || ''}`) }))
          .sort((a, b) => b._sc - a._sc)
      : [];

    if (!wikiRelevant && !webData.pageExcerpt && sortedResults.length > 0) {
      const snippets = sortedResults.map((r) => r.snippet).filter(Boolean).slice(0, 3);
      if (snippets.length > 0) {
        out.push(`**Summary from live sources:** ${snippets.join(' ')}`);
      }
    }

    if (sortedResults.length > 0) {
      out.push('**Search Results:**');
      out.push(
        sortedResults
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

  // -------------------- Natural Developer & Text Utilities --------------------
  function getRandomInt(max) {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const arr = new Uint32Array(1);
      crypto.getRandomValues(arr);
      return arr[0] % max;
    }
    return Math.floor(Math.random() * max);
  }

  function generateStrongPassword(len = 16) {
    const clamped = Math.max(8, Math.min(64, len));
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghijkmnopqrstuvwxyz';
    const digits = '23456789';
    const symbols = '!@#$%^&*()-_=+[]{}';
    const all = upper + lower + digits + symbols;
    const chars = [
      upper[getRandomInt(upper.length)],
      lower[getRandomInt(lower.length)],
      digits[getRandomInt(digits.length)],
      symbols[getRandomInt(symbols.length)],
    ];
    while (chars.length < clamped) {
      chars.push(all[getRandomInt(all.length)]);
    }
    for (let i = chars.length - 1; i > 0; i--) {
      const j = getRandomInt(i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
  }

  function generateUuidV4() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = getRandomInt(16);
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  const HTTP_STATUS_MAP = {
    200: '200 OK — Request succeeded.',
    201: '201 Created — New resource created successfully.',
    204: '204 No Content — Succeeded with no response body.',
    301: '301 Moved Permanently — Resource permanently redirected.',
    302: '302 Found — Temporary redirect.',
    304: '304 Not Modified — Cached version is still valid.',
    400: '400 Bad Request — Malformed syntax or invalid parameters.',
    401: '401 Unauthorized — Authentication is missing or invalid.',
    403: '403 Forbidden — Authenticated, but lacks permission.',
    404: '404 Not Found — Requested resource does not exist.',
    409: '409 Conflict — Request conflicts with current server state.',
    422: '422 Unprocessable Entity — Semantic validation error.',
    429: '429 Too Many Requests — Rate limit exceeded; back off and retry.',
    500: '500 Internal Server Error — Unexpected server failure.',
    502: '502 Bad Gateway — Upstream server returned an invalid response.',
    503: '503 Service Unavailable — Server overloaded or in maintenance.',
    504: '504 Gateway Timeout — Upstream server timed out.',
  };

  function explainCron(expr) {
    const parts = expr.trim().split(/\s+/);
    if (parts.length !== 5) return '';
    const [min, hr, dom, mon, dow] = parts;
    const desc = [
      `Minute: \`${min}\``,
      `Hour: \`${hr}\``,
      `Day of Month: \`${dom}\``,
      `Month: \`${mon}\``,
      `Day of Week: \`${dow}\``,
    ];
    let summary = 'Runs on schedule';
    if (min.startsWith('*/') && hr === '*' && dom === '*' && mon === '*' && dow === '*') {
      summary = `Runs every **${min.slice(2)} minute(s)**`;
    } else if (min === '0' && hr.startsWith('*/') && dom === '*' && mon === '*' && dow === '*') {
      summary = `Runs every **${hr.slice(2)} hour(s)**`;
    } else if (/^\d+$/.test(min) && /^\d+$/.test(hr) && dom === '*' && mon === '*' && dow === '*') {
      summary = `Runs daily at **${hr.padStart(2, '0')}:${min.padStart(2, '0')}**`;
    }
    return `### Cron Schedule: \`${expr}\`\n\n${summary}\n\n- ${desc.join('\n- ')}`;
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
  }

  function tryTextUtility(userText) {
    const raw = (userText || '').trim();

    // 1. Word / Char / Line count
    const countMatch = raw.match(/^(?:count\s+(?:words|chars|characters|lines)|word\s+count)\s*[:\n]\s*([\s\S]+)$/i);
    if (countMatch) {
      const body = countMatch[1];
      const words = (body.match(/\S+/g) || []).length;
      const lines = body.split(/\r?\n/).length;
      const readSec = Math.max(1, Math.round((words / 200) * 60));
      return `**Text Stats:** \`${words}\` words · \`${body.length}\` characters · \`${lines}\` line(s) · ~${readSec}s read`;
    }

    // 2. Base64 encode/decode & URL encode/decode
    const b64Enc = raw.match(/^(?:base64\s+encode|encode\s+base64)\s*[:\s]+([\s\S]+)$/i);
    if (b64Enc) {
      try {
        return `**Base64 Encoded:**\n\`\`\`\n${btoa(unescape(encodeURIComponent(b64Enc[1].trim())))}\n\`\`\``;
      } catch {
        return '';
      }
    }
    const b64Dec = raw.match(/^(?:base64\s+decode|decode\s+base64)\s*[:\s]+([A-Za-z0-9+/=_-]+)$/i);
    if (b64Dec) {
      try {
        const normalized = b64Dec[1].trim().replace(/-/g, '+').replace(/_/g, '/');
        return `**Base64 Decoded:**\n\`\`\`\n${decodeURIComponent(escape(atob(normalized)))}\n\`\`\``;
      } catch {
        return '⚠️ Invalid Base64 input.';
      }
    }
    const urlEnc = raw.match(/^url\s+encode\s*[:\s]+([\s\S]+)$/i);
    if (urlEnc) return `**URL Encoded:**\n\`\`\`\n${encodeURIComponent(urlEnc[1].trim())}\n\`\`\``;
    const urlDec = raw.match(/^url\s+decode\s*[:\s]+([\s\S]+)$/i);
    if (urlDec) {
      try {
        return `**URL Decoded:**\n\`\`\`\n${decodeURIComponent(urlDec[1].trim())}\n\`\`\``;
      } catch {
        return '⚠️ Invalid URL-encoded string.';
      }
    }

    // 3. JWT Decoder
    const jwtMatch = raw.match(/\b(eyJ[A-Za-z0-9_-]{5,}\.eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*)\b/);
    if (jwtMatch) {
      try {
        const [, hdr, pay] = jwtMatch[1].split('.');
        const decPart = (s) => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))));
        const header = decPart(hdr);
        const payload = decPart(pay);
        const expNote = payload.exp ? `\n- **Expires:** \`${new Date(payload.exp * 1000).toISOString()}\`` : '';
        return (
          `### 🔑 Decoded JWT *(signature not verified)*\n\n` +
          `**Header:**\n\`\`\`json\n${JSON.stringify(header, null, 2)}\n\`\`\`\n\n` +
          `**Payload:**\n\`\`\`json\n${JSON.stringify(payload, null, 2)}\n\`\`\`${expNote}`
        );
      } catch {
        return '⚠️ Could not decode JWT payload.';
      }
    }

    // 4. Natural Inline JSON Validator & Formatter
    const jsonBlock = raw.match(/```(?:json)?\s*([\s\S]+?)```/i);
    const jsonCandidate =
      jsonBlock?.[1]?.trim() ||
      raw.match(/^(?:format|validate|pretty|check)\s+json\s*[:\n]\s*([\s\S]+)$/i)?.[1]?.trim() ||
      (/\bjson\b/i.test(raw) ? raw.match(/(\{[\s\S]*\}|\[[\s\S]*\])/)?.[1]?.trim() : '');
    if (jsonCandidate && (jsonCandidate.startsWith('{') || jsonCandidate.startsWith('['))) {
      try {
        const parsed = JSON.parse(jsonCandidate);
        const kind = Array.isArray(parsed) ? `Array (${parsed.length} items)` : `Object (${Object.keys(parsed).length} keys)`;
        return `**Valid JSON (${kind}):**\n\`\`\`json\n${JSON.stringify(parsed, null, 2)}\n\`\`\``;
      } catch (err) {
        return `⚠️ **Invalid JSON:** \`${err.message}\``;
      }
    }

    // 5. Password / UUID / Random / Dice / Coin
    const passM = raw.match(/\b(?:generate|create|make)\s+(?:a\s+)?(?:strong\s+|random\s+|secure\s+)?password(?:\s+(?:of\s+)?(\d{1,2})\s*(?:char(?:acter)?s?)?)?/i);
    if (passM) {
      const len = passM[1] ? Number(passM[1]) : 16;
      return `**Generated Password (${Math.max(8, Math.min(64, len))} chars):**\n\`\`\`\n${generateStrongPassword(len)}\n\`\`\``;
    }

    if (/\b(?:generate|create|new)\s+(?:a\s+)?uuid\b/i.test(raw)) {
      return `**Generated UUID v4:** \`${generateUuidV4()}\``;
    }

    if (/\bflip\s+(?:a\s+)?coin\b/i.test(raw)) {
      return `🪙 **Coin Flip:** **${getRandomInt(2) === 0 ? 'Heads' : 'Tails'}**`;
    }

    const diceM = raw.match(/\broll\s+(\d{1,2})d(\d{1,3})\b/i);
    if (diceM) {
      const count = Math.max(1, Math.min(20, Number(diceM[1])));
      const sides = Math.max(2, Math.min(1000, Number(diceM[2])));
      const rolls = Array.from({ length: count }, () => getRandomInt(sides) + 1);
      const total = rolls.reduce((a, b) => a + b, 0);
      return `🎲 **Rolled ${count}d${sides}:** \`[${rolls.join(', ')}]\` (Total: **${total}**)`;
    }

    const randM = raw.match(/\brandom\s+number\s+between\s+(-?\d+)\s+and\s+(-?\d+)\b/i);
    if (randM) {
      const lo = Math.min(Number(randM[1]), Number(randM[2]));
      const hi = Math.max(Number(randM[1]), Number(randM[2]));
      const val = lo + getRandomInt(hi - lo + 1);
      return `🎲 **Random Number (${lo}–${hi}):** **${val}**`;
    }

    // 6. Color Converter (#hex <-> rgb <-> hsl)
    const hexColorM = raw.match(/#([0-9a-fA-F]{6})\b/);
    if (hexColorM && /\b(color|rgb|hsl|hex|convert)\b/i.test(raw)) {
      const h = hexColorM[1];
      const r = parseInt(h.slice(0, 2), 16);
      const g = parseInt(h.slice(2, 4), 16);
      const b = parseInt(h.slice(4, 6), 16);
      return `🎨 **Color \`#${h.toUpperCase()}\`:**\n- **RGB:** \`rgb(${r}, ${g}, ${b})\`\n- **HSL:** \`${rgbToHsl(r, g, b)}\``;
    }

    // 7. HTTP Status Code & Cron Explainer
    const httpM = raw.match(/\b(?:http|status(?:\s+code)?)\s+(\d{3})\b/i);
    if (httpM && HTTP_STATUS_MAP[httpM[1]]) {
      return `**HTTP ${HTTP_STATUS_MAP[httpM[1]]}**`;
    }

    const cronM = raw.match(/\bcron\b[^*\d]*((?:[\d*,/-]+\s+){4}[\d*,/-]+)/i);
    if (cronM) {
      const explained = explainCron(cronM[1]);
      if (explained) return explained;
    }

    // 8. Reverse String, Sort Numbers/Words, Case Conversion, Text-to-Binary
    const revM = raw.match(/^(?:reverse|spell\s+backwards)\s+(?:the\s+)?(?:word|string|text)?\s*['"]?(.+?)['"]?$/i) ||
      raw.match(/^spell\s+['"]?(.+?)['"]?\s+backwards$/i);
    if (revM) {
      const orig = revM[1].trim();
      const rev = [...orig].reverse().join('');
      const isPal = orig.toLowerCase().replace(/[^a-z0-9]/g, '') === rev.toLowerCase().replace(/[^a-z0-9]/g, '');
      return `**Reversed:** \`${rev}\`${isPal && orig.length > 2 ? ' *(palindrome!)*' : ''}`;
    }

    const sortNumM = raw.match(/^sort\s+(?:these\s+)?numbers(?:\s+(asc|ascending|desc|descending))?\s*[:\-]?\s*([-\d.,\s]+)$/i);
    if (sortNumM) {
      const nums = (sortNumM[2].match(/-?\d+(?:\.\d+)?/g) || []).map(Number).filter(Number.isFinite);
      if (nums.length >= 2) {
        const desc = sortNumM[1] && /^desc/i.test(sortNumM[1]);
        const sorted = [...nums].sort((a, b) => (desc ? b - a : a - b));
        return `**Sorted (${desc ? 'descending' : 'ascending'}):** \`${sorted.join(', ')}\``;
      }
    }

    const sortWordsM = raw.match(/^sort\s+(?:alphabetically|these\s+words|words|list)\s*[:\-]\s*(.+)$/i);
    if (sortWordsM) {
      const items = sortWordsM[1].split(/[,\n]+/).map((s) => s.trim()).filter(Boolean);
      if (items.length >= 2) {
        return `**Sorted:** \`${[...items].sort((a, b) => a.localeCompare(b)).join(', ')}\``;
      }
    }

    const caseM = raw.match(/^convert\s+['"]?(.+?)['"]?\s+to\s+(snake_case|camelcase|kebab-case|uppercase|lowercase|title\s*case|binary)$/i);
    if (caseM) {
      const input = caseM[1].trim();
      const target = caseM[2].toLowerCase().replace(/\s+/g, '');
      if (target === 'binary') {
        const bin = [...input].map((c) => c.charCodeAt(0).toString(2).padStart(8, '0')).join(' ');
        return `**Binary (UTF-8/ASCII):**\n\`\`\`\n${bin}\n\`\`\``;
      }
      const words = input.replace(/([a-z])([A-Z])/g, '$1 $2').split(/[^a-zA-Z0-9]+/).filter(Boolean);
      if (target === 'snake_case') return `**snake_case:** \`${words.map((w) => w.toLowerCase()).join('_')}\``;
      if (target === 'kebab-case') return `**kebab-case:** \`${words.map((w) => w.toLowerCase()).join('-')}\``;
      if (target === 'camelcase') return `**camelCase:** \`${words.map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join('')}\``;
      if (target === 'uppercase') return `**UPPERCASE:** \`${input.toUpperCase()}\``;
      if (target === 'lowercase') return `**lowercase:** \`${input.toLowerCase()}\``;
      if (target === 'titlecase') return `**Title Case:** \`${words.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(' ')}\``;
    }

    return '';
  }

  // -------------------- Built-In Knowledge Engine & Structured Comparisons --------------------
  const CONCEPT_KB = [
    {
      keys: ['oauth', 'oauth 2', 'oauth2'],
      title: 'OAuth 2.0',
      tldr: 'OAuth 2.0 lets an app access your data on another service without ever seeing your password.',
      analogy: 'Like a **hotel keycard**: the front desk verifies your ID once and issues a limited key that only opens your room until checkout.',
      steps: ['**Redirect** with requested scopes', '**User Consent**', '**Token Exchange**', '**Bearer API Calls** until expiry'],
    },
    {
      keys: ['rest', 'rest api', 'restful'],
      title: 'REST APIs & HTTP',
      tldr: 'REST APIs exchange structured JSON data over standard HTTP verbs (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`).',
      analogy: 'Like ordering at a restaurant: you send a structured request to the waiter and receive a JSON meal back.',
      steps: ['`GET` reads data', '`POST` creates resources', '`PUT/PATCH` updates', '`DELETE` removes; status codes (`200`, `400`, `401`, `404`, `500`) report the outcome'],
    },
    {
      keys: ['graphql'],
      title: 'GraphQL',
      tldr: 'GraphQL is a strongly typed API query language where clients request the exact fields they need in a single request.',
      analogy: 'Like a custom buffet order form instead of fixed restaurant combo meals.',
      steps: ['Single `/graphql` endpoint with a typed **Schema**', '**Queries** read, **Mutations** write, **Subscriptions** stream', 'Prevents over-fetching and under-fetching'],
    },
    {
      keys: ['react hooks', 'usestate', 'useeffect', 'hooks'],
      title: 'React Hooks',
      tldr: 'React Hooks (`useState`, `useEffect`, `useMemo`, `useRef`) let function components manage state, side effects, and lifecycle logic without classes.',
      analogy: 'Like plug-in utility belts for function components—each hook attaches a specific capability (memory, sync, refs).',
      steps: ['`useState` stores reactive component state', '`useEffect` syncs with external systems (APIs, timers, DOM)', 'Rules: only call hooks at the **top level** of React functions'],
      code: '```jsx\nconst [count, setCount] = useState(0);\nuseEffect(() => { document.title = `Count: ${count}`; }, [count]);\n```',
    },
    {
      keys: ['virtual dom', 'reconciliation'],
      title: 'Virtual DOM',
      tldr: 'The Virtual DOM is a lightweight in-memory tree representation of the UI that React diffs before applying minimal updates to the real browser DOM.',
      analogy: 'Like editing a blueprint on paper and only repainting the changed walls in the actual house.',
      steps: ['State changes trigger a new Virtual DOM tree', 'Diffing algorithm compares old vs. new tree', 'Only changed real DOM nodes are updated'],
    },
    {
      keys: ['flexbox', 'css grid', 'css layout'],
      title: 'CSS Flexbox & Grid',
      tldr: 'Flexbox arranges items along a single axis (row or column), while CSS Grid controls two-dimensional rows and columns simultaneously.',
      analogy: 'Flexbox is a bookshelf (1D line); Grid is a chessboard (2D rows + columns).',
      steps: ['Use `display: flex` for navbars, toolbars, and centering', 'Use `display: grid` for page layouts and card matrices'],
    },
    {
      keys: ['websocket', 'websockets', 'ws'],
      title: 'WebSockets',
      tldr: 'WebSockets provide a persistent, full-duplex TCP connection between client and server for real-time two-way messaging.',
      analogy: 'HTTP is sending letters; WebSockets is an open phone call where either side can talk anytime.',
      steps: ['Starts with an HTTP `Upgrade: websocket` handshake', 'Low-latency bidirectional frames without polling overhead'],
    },
    {
      keys: ['jwt', 'json web token'],
      title: 'JWT (JSON Web Tokens)',
      tldr: 'A JWT is a compact, URL-safe, digitally signed token (`header.payload.signature`) used for stateless authentication and claims.',
      analogy: 'Like a tamper-evident wristband at a concert: anyone can read your tier, but only the issuer can sign a valid one.',
      steps: ['Base64Url-encoded **Header** + **Payload** + cryptographic **Signature**', 'Payload is readable by anyone—never store secrets inside it'],
    },
    {
      keys: ['async', 'await', 'promise', 'promises', 'event loop'],
      title: 'Async / Await & Event Loop',
      tldr: '`async/await` lets non-blocking operations (like network requests) read cleanly top-to-bottom without freezing the UI thread.',
      analogy: 'Like getting a restaurant buzzer: you stay free to do other things until your order is ready.',
      steps: ['A **Promise** is `pending`, `fulfilled`, or `rejected`', '`async` functions return a Promise; `await` yields to the event loop until settled'],
    },
    {
      keys: ['closure', 'closures', 'lexical scope'],
      title: 'Closures',
      tldr: 'A closure is a function bundled together with its surrounding lexical environment, remembering outer variables even after the outer function returns.',
      analogy: 'Like a backpack a function carries with it containing the variables from where it was born.',
      steps: ['Enables private state, factories, memoization, and callbacks', 'Be mindful of unintended memory retention in long-lived listeners'],
    },
    {
      keys: ['typescript', 'type safety'],
      title: 'TypeScript',
      tldr: 'TypeScript adds static types on top of JavaScript so bugs, typos, and contract mismatches are caught at compile time before code runs.',
      analogy: 'Like spellcheck and guardrails for JavaScript.',
      steps: ['Compiles away to plain JavaScript', 'Provides `interface`, `type`, generics, and union narrowing'],
    },
    {
      keys: ['git', 'github', 'branch', 'rebase'],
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
      keys: ['kubernetes', 'k8s'],
      title: 'Kubernetes (K8s)',
      tldr: 'Kubernetes automates deploying, scaling, self-healing, and load-balancing containerized applications across clusters.',
      analogy: 'If Docker is a shipping container, Kubernetes is the automated port crane and logistics captain.',
      steps: ['**Pods** run containers; **Deployments** manage replicas; **Services** expose stable networking'],
    },
    {
      keys: ['sql', 'nosql', 'database', 'acid'],
      title: 'SQL, NoSQL & ACID',
      tldr: 'SQL databases store relational tables with ACID transactions; NoSQL stores flexible documents or key-value pairs for horizontal scale.',
      analogy: 'SQL is a strict relational spreadsheet; NoSQL is a folder of flexible JSON notes.',
      steps: ['**ACID**: Atomicity, Consistency, Isolation, Durability', 'Use **SQL** (PostgreSQL) for joins & transactions; **NoSQL** (MongoDB, Redis) for flexible schemas & caching'],
    },
    {
      keys: ['index', 'database indexing', 'b-tree'],
      title: 'Database Indexing',
      tldr: 'An index is an auxiliary data structure (usually a B-Tree) that lets a database find rows in `O(log n)` instead of scanning the entire table.',
      analogy: 'Like the index at the back of a textbook—jump straight to page 240 instead of reading every page.',
      steps: ['Speeds up `WHERE`, `JOIN`, and `ORDER BY` queries', 'Adds slight write overhead and storage cost'],
    },
    {
      keys: ['redis', 'caching', 'cache'],
      title: 'Caching & Redis',
      tldr: 'Caching stores frequently accessed data in fast memory (like Redis) to cut database load and reduce latency from milliseconds to microseconds.',
      analogy: 'Keeping your daily tools on your desk instead of walking to the warehouse every time.',
      steps: ['Common patterns: **Cache-Aside**, **Write-Through**, **TTL expiration**', 'Invalidate or expire stale keys carefully'],
    },
    {
      keys: ['big o', 'big-o', 'time complexity'],
      title: 'Big-O Complexity',
      tldr: 'Big-O measures how runtime or memory scales as input size `n` grows.',
      analogy: 'Scanning every page of a phonebook is `O(n)`; halving it each step (binary search) is `O(log n)`.',
      steps: ['`O(1)` Constant', '`O(log n)` Logarithmic', '`O(n)` Linear', '`O(n log n)` Merge/Timsort', '`O(n²)` Quadratic'],
    },
    {
      keys: ['binary search'],
      title: 'Binary Search',
      tldr: 'Binary search finds a target in a **sorted** array in `O(log n)` time by repeatedly halving the search interval.',
      analogy: 'Guessing a number between 1 and 100 by always guessing the midpoint.',
      steps: ['Check `mid = Math.floor((lo + hi) / 2)`', 'Eliminate the half that cannot contain the target'],
    },
    {
      keys: ['hash map', 'hashmap', 'hash table', 'dictionary'],
      title: 'Hash Tables / Hash Maps',
      tldr: 'Hash maps store key-value pairs with average `O(1)` lookup, insertion, and deletion using a hash function.',
      analogy: 'Like coat check tickets: your ticket number maps directly to your hook.',
      steps: ['Hash function maps key → bucket index', 'Collisions handled via chaining or open addressing'],
    },
    {
      keys: ['recursion', 'dynamic programming', 'memoization'],
      title: 'Recursion & Dynamic Programming',
      tldr: 'Recursion solves a problem via smaller subproblems; Dynamic Programming (DP) caches overlapping subproblems to avoid redundant work.',
      analogy: 'DP is writing down answers on a sticky note so you never solve the same sub-puzzle twice.',
      steps: ['Top-down (**Memoization**) vs. Bottom-up (**Tabulation**)', 'Requires base case + recurrence relation'],
    },
    {
      keys: ['dns', 'domain name'],
      title: 'How DNS Works',
      tldr: 'DNS translates human domain names (`example.com`) into IP addresses.',
      analogy: 'It is the internet’s phonebook.',
      steps: ['Check browser/OS cache', 'Query Recursive Resolver → Root → TLD → Authoritative NS', 'Return IP so the browser connects'],
    },
    {
      keys: ['https', 'tls', 'ssl', 'encryption'],
      title: 'HTTPS & TLS',
      tldr: 'HTTPS wraps HTTP in TLS encryption, guaranteeing confidentiality, integrity, and server identity via certificates.',
      analogy: 'Putting your postcard inside a locked, tamper-proof briefcase verified by a passport.',
      steps: ['TLS handshake verifies certificate and negotiates symmetric session keys', 'All subsequent HTTP traffic is encrypted'],
    },
    {
      keys: ['cors', 'cross-origin'],
      title: 'CORS (Cross-Origin Resource Sharing)',
      tldr: 'CORS is a browser security policy controlling which external origins can read a server’s response.',
      analogy: 'A security desk checking whether an outside visitor is on the host’s guest list.',
      steps: ['Browser sends `Origin` header (and `OPTIONS` preflight for non-simple requests)', 'Fix on the **server** with `Access-Control-Allow-Origin` or a backend proxy'],
    },
    {
      keys: ['ci/cd', 'cicd', 'continuous integration'],
      title: 'CI/CD',
      tldr: 'Continuous Integration (CI) automatically builds and tests every commit; Continuous Delivery/Deployment (CD) ships verified changes safely.',
      analogy: 'An automated factory assembly line with quality checks at every station.',
      steps: ['Lint → Unit/Integration Tests → Build Artifact → Deploy to Staging/Prod'],
    },
    {
      keys: ['machine learning', 'neural network', 'deep learning'],
      title: 'Machine Learning & Neural Networks',
      tldr: 'Machine learning trains mathematical models on examples to recognize patterns and make predictions without hard-coded rules.',
      analogy: 'Like teaching a child to recognize dogs by showing thousands of labeled photos until they learn the features.',
      steps: ['Collect & clean data', 'Train weights via loss minimization (gradient descent)', 'Evaluate on unseen test data'],
    },
    {
      keys: ['transformer', 'llm', 'attention', 'large language model'],
      title: 'Transformers & LLMs',
      tldr: 'Transformers process sequences in parallel using **self-attention**, allowing LLMs to weigh relationships between all tokens in context.',
      analogy: 'Reading a whole sentence at once and drawing spotlight beams between related words (e.g., pronouns and their nouns).',
      steps: ['Tokenization → Embeddings + Positional Encoding', 'Multi-Head Self-Attention + Feed-Forward layers', 'Next-token probability prediction'],
    },
    {
      keys: ['rag', 'retrieval augmented', 'embeddings', 'vector database'],
      title: 'RAG & Vector Embeddings',
      tldr: 'Retrieval-Augmented Generation (RAG) searches your documents using vector embeddings and injects relevant passages into the prompt before generating an answer.',
      analogy: 'Taking an open-book exam where you look up the exact textbook page before writing your answer.',
      steps: ['Chunk documents → Compute embeddings → Store in vector index', 'Retrieve top-k chunks for the query → Ground the response'],
    },
    {
      keys: ['overfitting', 'bias variance', 'underfitting'],
      title: 'Overfitting vs. Underfitting',
      tldr: 'Overfitting happens when a model memorizes training noise and fails on new data; underfitting means the model is too simple to capture the pattern.',
      analogy: 'Memorizing exact practice-test answers (overfitting) vs. not studying enough (underfitting).',
      steps: ['Prevent overfitting with **validation splits**, **regularization**, **dropout**, and **more data**'],
    },
    {
      keys: ['sky blue', 'rayleigh'],
      title: 'Why Is the Sky Blue?',
      tldr: 'Sunlight contains all colors, and Earth’s atmosphere scatters shorter **blue** wavelengths much more strongly than longer red wavelengths (**Rayleigh scattering**).',
      analogy: 'Small ocean waves bounce off tiny pebbles while long swells pass right over them.',
      steps: ['Blue light (~450nm) scatters ~10× more than red light (~700nm)', 'At sunset, light travels through more atmosphere, leaving reds and oranges'],
    },
    {
      keys: ['photosynthesis'],
      title: 'Photosynthesis',
      tldr: 'Plants convert sunlight, water (`H₂O`), and carbon dioxide (`CO₂`) into glucose (energy) and oxygen (`O₂`).',
      analogy: 'Solar-powered sugar factories inside plant leaves.',
      steps: ['**Light-dependent reactions** (in thylakoids) split water and make ATP/NADPH', '**Calvin cycle** fixes `CO₂` into glucose'],
    },
    {
      keys: ['pomodoro', 'time management', 'productivity'],
      title: 'Pomodoro Technique',
      tldr: 'Work with full focus for **25 minutes**, then take a **5-minute break**; after 4 cycles, take a 15–30 minute rest.',
      analogy: 'Sprinting in manageable intervals instead of burning out in a marathon.',
      steps: ['Pick 1 clear task → 25m timer → 5m break → Repeat'],
    },
  ];

  const TECH_PROFILES = {
    python: { label: 'Python', typing: 'Dynamic, strongly typed', perf: 'Moderate (interpreted, fast C extensions)', learning: 'Very gentle', best: 'AI/ML, data science, scripting, rapid backend APIs', tradeoff: 'Slower raw CPU loops; GIL in standard CPython' },
    javascript: { label: 'JavaScript', typing: 'Dynamic, weakly typed', perf: 'Fast (JIT V8)', learning: 'Gentle', best: 'Web frontends, Node.js APIs, full-stack', tradeoff: 'Runtime type surprises without TypeScript' },
    typescript: { label: 'TypeScript', typing: 'Static structural types', perf: 'Fast (compiles to JS)', learning: 'Moderate', best: 'Large web apps, maintainable APIs, shared teams', tradeoff: 'Build/compile step and type-system complexity' },
    rust: { label: 'Rust', typing: 'Static, ownership & lifetimes', perf: 'C/C++-level native speed', learning: 'Steep (borrow checker)', best: 'Systems programming, high-throughput backends, WebAssembly', tradeoff: 'Longer initial compile & learning curve' },
    go: { label: 'Go', typing: 'Static, simple', perf: 'Fast compiled native', learning: 'Gentle', best: 'Microservices, cloud CLIs, concurrent network servers', tradeoff: 'Verbose error handling; fewer abstractions' },
    java: { label: 'Java', typing: 'Static, OOP', perf: 'Fast (JVM JIT)', learning: 'Moderate', best: 'Enterprise backends, Android, large distributed systems', tradeoff: 'Higher memory footprint and boilerplate' },
    'c++': { label: 'C++', typing: 'Static, manual/RAII', perf: 'Maximum native control', learning: 'Steep', best: 'Game engines, embedded, HFT, compilers', tradeoff: 'Memory-safety pitfalls if misused' },
    sql: { label: 'SQL', typing: 'Strict relational schema', perf: 'Fast indexed joins & ACID', learning: 'Gentle to moderate', best: 'Transactional data, complex relationships, reporting', tradeoff: 'Schema migrations; harder horizontal sharding' },
    nosql: { label: 'NoSQL', typing: 'Flexible / schema-less', perf: 'High write/read scale', learning: 'Gentle', best: 'Unstructured documents, caching, massive scale', tradeoff: 'Limited cross-collection joins & eventual consistency' },
    postgresql: { label: 'PostgreSQL', typing: 'Relational + JSONB', perf: 'Strong ACID & indexing', learning: 'Moderate', best: 'General-purpose production apps, analytics, geospatial', tradeoff: 'Vertical-first scaling compared to distributed NoSQL' },
    mongodb: { label: 'MongoDB', typing: 'JSON-like BSON documents', perf: 'Fast document reads/writes', learning: 'Gentle', best: 'Rapidly evolving schemas, content catalogs', tradeoff: 'Denormalization needed for relational queries' },
    redis: { label: 'Redis', typing: 'In-memory key-value / structures', perf: 'Sub-millisecond latency', learning: 'Gentle', best: 'Caching, rate limiting, sessions, pub/sub queues', tradeoff: 'RAM-bound dataset size' },
    react: { label: 'React', typing: 'UI Library (JSX + hooks)', perf: 'Virtual DOM', learning: 'Moderate', best: 'Ecosystem depth, SPAs, React Native', tradeoff: 'Requires choosing router/state libraries' },
    vue: { label: 'Vue', typing: 'Progressive Framework (SFCs)', perf: 'Fine-grained reactivity', learning: 'Gentle', best: 'Fast onboarding, clean templates + reactivity', tradeoff: 'Smaller job market than React' },
    svelte: { label: 'Svelte', typing: 'Compiler-based UI', perf: 'No Virtual DOM overhead', learning: 'Gentle', best: 'Lightweight, ultra-fast interactive web apps', tradeoff: 'Smaller third-party ecosystem' },
    rest: { label: 'REST', typing: 'HTTP verbs + resource URLs', perf: 'Cacheable via HTTP', learning: 'Gentle', best: 'Public APIs, CRUD services, simple caching', tradeoff: 'Over-fetching or multiple round-trips' },
    graphql: { label: 'GraphQL', typing: 'Strongly typed schema', perf: 'Single-query exact fields', learning: 'Moderate', best: 'Complex nested UIs, mobile clients', tradeoff: 'HTTP caching & N+1 resolver complexity' },
    grpc: { label: 'gRPC', typing: 'Protobuf binary contracts', perf: 'Ultra-fast HTTP/2', learning: 'Moderate', best: 'Internal microservice-to-microservice calls', tradeoff: 'Less human-readable; requires browser proxy' },
    docker: { label: 'Docker', typing: 'Container runtime/packaging', perf: 'Near-native OS isolation', learning: 'Gentle', best: 'Packaging & running apps identically everywhere', tradeoff: 'Single-host focus without an orchestrator' },
    kubernetes: { label: 'Kubernetes', typing: 'Cluster orchestrator', perf: 'Auto-scaling & self-healing', learning: 'Steep', best: 'Multi-node production fleets', tradeoff: 'Significant operational complexity for small apps' },
    tcp: { label: 'TCP', typing: 'Connection-oriented', perf: 'Reliable, ordered delivery', learning: '—', best: 'Web, APIs, databases, file transfers', tradeoff: 'Handshake & retransmission latency' },
    udp: { label: 'UDP', typing: 'Connectionless', perf: 'Minimal overhead, lowest latency', learning: '—', best: 'Gaming, live video/voice, DNS', tradeoff: 'Packets can drop or arrive out of order' },
    'git merge': { label: 'git merge', typing: 'Preserves full branch history', perf: 'Non-destructive', learning: 'Gentle', best: 'Shared branches & audit trails', tradeoff: 'Creates merge commits' },
    'git rebase': { label: 'git rebase', typing: 'Rewrites linear history', perf: 'Clean commit graph', learning: 'Moderate', best: 'Local feature branches before PR', tradeoff: 'Never rebase shared public history' },
    iphone: { label: 'iPhone (iOS)', typing: 'Tight Apple hardware-software integration', perf: 'High single-core efficiency & long OS updates', learning: 'Very intuitive', best: 'Ecosystem continuity, resale value, consistent video/camera', tradeoff: 'Higher upfront cost; less hardware variety & customization' },
    ios: { label: 'iOS', typing: 'Closed, curated Apple ecosystem', perf: 'Optimized for Apple Silicon', learning: 'Very intuitive', best: 'Privacy defaults, AirDrop/iMessage, long-term support', tradeoff: 'Limited sideloading and UI customization' },
    android: { label: 'Android', typing: 'Open ecosystem across many OEMs', perf: 'Varies by tier (flagship to budget)', learning: 'Gentle', best: 'Hardware choice, customization, file/app freedom', tradeoff: 'Update longevity varies by manufacturer' },
    windows: { label: 'Windows', typing: 'Broadest desktop hardware & gaming OS', perf: 'DirectX gaming & wide driver support', learning: 'Gentle', best: 'PC gaming, enterprise software, hardware flexibility', tradeoff: 'More background telemetry and driver variance' },
    mac: { label: 'Mac (macOS)', typing: 'Unix-based Apple Silicon desktop', perf: 'Top performance-per-watt & battery life', learning: 'Gentle', best: 'Creative workflows, dev terminal + UI polish, iPhone integration', tradeoff: 'Limited internal upgradability and AAA gaming' },
    macos: { label: 'macOS', typing: 'Unix-based desktop OS', perf: 'Optimized for Apple Silicon', learning: 'Gentle', best: 'Software engineering, media production, battery life', tradeoff: 'Tied to Apple hardware' },
    linux: { label: 'Linux', typing: 'Open-source Unix-like kernel/distros', perf: 'Lightweight, server & container standard', learning: 'Moderate to steep', best: 'Servers, cloud, DevOps, full system control', tradeoff: 'Some commercial desktop/creative apps require workarounds' },
    mysql: { label: 'MySQL', typing: 'Relational SQL RDBMS', perf: 'Fast read-heavy web workloads', learning: 'Gentle', best: 'Standard web apps, WordPress/LAMP stacks', tradeoff: 'Less advanced SQL/JSON features than PostgreSQL' },
    sqlite: { label: 'SQLite', typing: 'Embedded single-file SQL engine', perf: 'Zero-network-hop microsecond reads', learning: 'Very gentle', best: 'Local apps, prototypes, edge/read-heavy sites', tradeoff: 'Single-writer concurrency limits under heavy writes' },
    nextjs: { label: 'Next.js', typing: 'Full-stack React framework (SSR/SSG/RSC)', perf: 'Edge/server rendering + caching', learning: 'Moderate', best: 'SEO-critical React apps & full-stack web products', tradeoff: 'Framework complexity and frequent paradigm shifts' },
    aws: { label: 'AWS', typing: 'Full-spectrum cloud infrastructure', perf: 'Global scale & 200+ services', learning: 'Steep', best: 'Enterprise workloads, custom infra, compliance', tradeoff: 'Complex IAM/pricing compared to PaaS' },
    render: { label: 'Render', typing: 'Managed PaaS (web services, DBs, cron)', perf: 'Zero-config deploys from Git', learning: 'Very gentle', best: 'Shipping Python/Node/Docker apps fast without DevOps', tradeoff: 'Less granular infra control than raw AWS' },
    vercel: { label: 'Vercel', typing: 'Frontend & serverless edge platform', perf: 'Global CDN + instant previews', learning: 'Very gentle', best: 'Next.js, static/SSR frontends, edge APIs', tradeoff: 'Not suited for long-running stateful backends' },
    coffee: { label: 'Coffee', typing: 'Higher caffeine (~95mg/cup), bold roast', perf: 'Fast alertness spike', learning: '—', best: 'Morning focus, rich flavor profiles, espresso/pour-over', tradeoff: 'Can cause jitters or afternoon crash if overdone' },
    tea: { label: 'Tea', typing: 'Moderate caffeine (~25–50mg) + L-theanine', perf: 'Smoother, sustained calm focus', learning: '—', best: 'Gentle energy, hydration, afternoon sipping', tradeoff: 'Lower immediate kick than espresso' },
    renting: { label: 'Renting', typing: 'Flexible monthly housing lease', perf: 'Predictable short-term cost, zero repair bills', learning: '—', best: 'Mobility, investing capital elsewhere, short horizons (<5 yrs)', tradeoff: 'No equity buildup; rent can increase at renewal' },
    buying: { label: 'Buying', typing: 'Long-term property ownership', perf: 'Builds equity & locks principal/interest', learning: '—', best: 'Stability (5+ yrs), customization, forced savings', tradeoff: 'High upfront closing costs, maintenance, lower liquidity' },
    remote: { label: 'Remote Work', typing: 'Distributed, async-first collaboration', perf: 'Zero commute, deep focus blocks', learning: '—', best: 'Autonomy, geographic flexibility, lower overhead', tradeoff: 'Requires intentional communication to avoid isolation' },
    office: { label: 'In-Office Work', typing: 'Co-located synchronous collaboration', perf: 'Fast ad-hoc whiteboarding & mentoring', learning: '—', best: 'Early-career onboarding, tight cross-team sprints', tradeoff: 'Commute time/cost and more desk interruptions' },
    cats: { label: 'Cats', typing: 'Independent, quiet, indoor-friendly', perf: 'Low daily maintenance (litter box, solo play)', learning: '—', best: 'Apartments, busy schedules, calm companionship', tradeoff: 'Less trainable for outdoor adventures' },
    dogs: { label: 'Dogs', typing: 'Social, loyal, routine-driven', perf: 'Encourages daily walks & active lifestyle', learning: '—', best: 'Active owners, outdoor companionship, trainability', tradeoff: 'Higher time commitment (walks, boarding, training)' },
  };

  function cleanComparisonSubject(raw, isLeft) {
    let s = String(raw || '').trim();
    if (isLeft) {
      s = s.replace(/^(?:please\s+)?(?:can\s+you\s+|could\s+you\s+)?(?:compare|contrast|what(?:'s|\s+is)\s+the\s+difference\s+between|difference\s+between|which\s+is\s+better[:,]?\s*|should\s+i\s+(?:use|pick|choose|buy|learn|get)\s*)\s+/i, '');
    } else {
      s = s.replace(/\s+(?:for|in|when|to|on)\s+.+$/i, '');
    }
    return s.replace(/[?.!,;:]+$/, '').trim();
  }

  function tryConceptOrComparison(userText, prefs) {
    const lower = userText.toLowerCase();

    // 1. Universal comparison matcher: "X vs Y", "compare X and/with/to Y", "difference between X and Y", "which is better X or Y"
    const vsMatch =
      userText.match(/(.{2,50}?)\s+(?:vs\.?|versus)\s+(.{2,60})/i) ||
      userText.match(/\b(?:compare|contrast)\s+(.{2,45}?)\s+(?:and|with|to|against)\s+(.{2,55})/i) ||
      userText.match(/difference\s+between\s+(.{2,45}?)\s+and\s+(.{2,55})/i) ||
      userText.match(/(?:which\s+is\s+better|should\s+i\s+(?:use|pick|choose|buy|learn|get))[:,]?\s+(.{2,45}?)\s+or\s+(.{2,55})/i);
    if (vsMatch) {
      const contextMatch = vsMatch[2].match(/\s+(for\s+.+)$/i);
      const contextNote = contextMatch ? ` (${contextMatch[1].trim().replace(/[?.!]+$/, '')})` : '';
      const a = cleanComparisonSubject(vsMatch[1], true);
      const b = cleanComparisonSubject(vsMatch[2], false);
      if (a && b && a.toLowerCase() !== b.toLowerCase()) {
        const profA = TECH_PROFILES[a.toLowerCase()];
        const profB = TECH_PROFILES[b.toLowerCase()];
        if (profA && profB) {
          return (
            `### ${profA.label} vs. ${profB.label}${contextNote}\n\n` +
            `| Dimension | ${profA.label} | ${profB.label} |\n| --- | --- | --- |\n` +
            `| **Model / Style** | ${profA.typing} | ${profB.typing} |\n` +
            `| **Performance / Feel** | ${profA.perf} | ${profB.perf} |\n` +
            (profA.learning !== '—' || profB.learning !== '—' ? `| **Learning Curve** | ${profA.learning} | ${profB.learning} |\n` : '') +
            `| **Best For** | ${profA.best} | ${profB.best} |\n` +
            `| **Trade-off** | ${profA.tradeoff} | ${profB.tradeoff} |`
          );
        }
        return (
          `### ${a} vs. ${b}${contextNote}\n\n` +
          `| Dimension | ${a} | ${b} |\n| --- | --- | --- |\n` +
          `| **Core Strengths** | ${profA ? profA.best : `Excels where ${a}'s core strengths and ecosystem align with your goal`} | ${profB ? profB.best : `Excels where ${b}'s specialized capabilities matter most`} |\n` +
          `| **Key Trade-off** | ${profA ? profA.tradeoff : `Check cost, complexity, and long-term maintenance for ${a}`} | ${profB ? profB.tradeoff : `Check cost, compatibility, and learning curve for ${b}`} |\n` +
          `| **How to Choose** | Pick **${a}** if you value ${profA ? profA.typing.toLowerCase() : 'simplicity & immediate fit'} | Pick **${b}** if you prioritize ${profB ? profB.typing.toLowerCase() : 'specialized strengths & scale'} |\n\n` +
          `*Tell me your specific priority (budget, speed, ease of use, or scale) and I'll recommend a clear winner.*`
        );
      }
    }

    // 2. Match CONCEPT_KB via exact regex or stemmed token scoring
    for (const c of CONCEPT_KB) {
      if (c.keys.some((k) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(lower))) {
        const parts = [`### ${c.title}`, c.tldr];
        if (!prefs.concise || prefs.tutor) parts.push(`**Analogy:** ${c.analogy}`);
        parts.push('**Key Points:**\n' + c.steps.map((s) => `- ${s}`).join('\n'));
        if (c.code && !prefs.concise) parts.push(c.code);
        return parts.join('\n\n');
      }
    }

    const qTokens = tokenizeKeywords(userText);
    if (qTokens.length >= 2) {
      let best = null;
      let bestScore = 0;
      for (const c of CONCEPT_KB) {
        const sc = scoreOverlap(qTokens, `${c.title} ${c.keys.join(' ')}`);
        if (sc > bestScore) {
          bestScore = sc;
          best = c;
        }
      }
      if (best && bestScore >= 0.48) {
        const parts = [`### ${best.title}`, best.tldr];
        if (!prefs.concise || prefs.tutor) parts.push(`**Analogy:** ${best.analogy}`);
        parts.push('**Key Points:**\n' + best.steps.map((s) => `- ${s}`).join('\n'));
        return parts.join('\n\n');
      }
    }

    return '';
  }

  // -------------------- Smart Code Synthesis & Debugging --------------------
  const CODE_RECIPES = [
    {
      match: /\breverse\s+(?:a\s+)?linked\s+list\b/i,
      title: 'Reverse a Singly Linked List',
      python: '```python\nclass ListNode:\n    def __init__(self, val=0, next=None):\n        self.val = val\n        self.next = next\n\ndef reverse_list(head: ListNode | None) -> ListNode | None:\n    prev, curr = None, head\n    while curr:\n        nxt = curr.next\n        curr.next = prev\n        prev = curr\n        curr = nxt\n    return prev\n```',
      javascript: '```javascript\nfunction reverseList(head) {\n  let prev = null;\n  let curr = head;\n  while (curr) {\n    const next = curr.next;\n    curr.next = prev;\n    prev = curr;\n    curr = next;\n  }\n  return prev;\n}\n```',
      note: 'Time: `O(n)` · Space: `O(1)` in-place pointer reversal.',
    },
    {
      match: /\bbinary\s+search\b/i,
      title: 'Binary Search',
      python: '```python\ndef binary_search(nums: list[int], target: int) -> int:\n    lo, hi = 0, len(nums) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if nums[mid] == target:\n            return mid\n        if nums[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return -1\n```',
      javascript: '```javascript\nfunction binarySearch(nums, target) {\n  let lo = 0, hi = nums.length - 1;\n  while (lo <= hi) {\n    const mid = (lo + hi) >> 1;\n    if (nums[mid] === target) return mid;\n    if (nums[mid] < target) lo = mid + 1;\n    else hi = mid - 1;\n  }\n  return -1;\n}\n```',
      note: 'Requires sorted input. Time: `O(log n)` · Space: `O(1)`.',
    },
    {
      match: /\btwo\s*sum\b/i,
      title: 'Two Sum (Hash Map)',
      python: '```python\ndef two_sum(nums: list[int], target: int) -> list[int]:\n    seen: dict[int, int] = {}\n    for i, n in enumerate(nums):\n        comp = target - n\n        if comp in seen:\n            return [seen[comp], i]\n        seen[n] = i\n    return []\n```',
      javascript: '```javascript\nfunction twoSum(nums, target) {\n  const seen = new Map();\n  for (let i = 0; i < nums.length; i++) {\n    const comp = target - nums[i];\n    if (seen.has(comp)) return [seen.get(comp), i];\n    seen.set(nums[i], i);\n  }\n  return [];\n}\n```',
      note: 'Time: `O(n)` · Space: `O(n)`.',
    },
    {
      match: /\bdebounce\b/i,
      title: 'Debounce Utility',
      javascript: '```javascript\nfunction debounce(fn, delayMs = 250) {\n  let timer = null;\n  return function (...args) {\n    clearTimeout(timer);\n    timer = setTimeout(() => fn.apply(this, args), delayMs);\n  };\n}\n```',
      python: '```python\nimport threading\n\ndef debounce(wait_sec: float):\n    def decorator(fn):\n        timer = None\n        def debounced(*args, **kwargs):\n            nonlocal timer\n            if timer:\n                timer.cancel()\n            timer = threading.Timer(wait_sec, fn, args=args, kwargs=kwargs)\n            timer.start()\n        return debounced\n    return decorator\n```',
      note: 'Delays execution until calls pause for `delayMs`.',
    },
    {
      match: /\bfibonacci\b/i,
      title: 'Fibonacci (Iterative O(n))',
      python: '```python\ndef fib(n: int) -> int:\n    if n <= 1:\n        return n\n    a, b = 0, 1\n    for _ in range(2, n + 1):\n        a, b = b, a + b\n    return b\n```',
      javascript: '```javascript\nfunction fib(n) {\n  if (n <= 1) return n;\n  let a = 0, b = 1;\n  for (let i = 2; i <= n; i++) [a, b] = [b, a + b];\n  return b;\n}\n```',
      note: 'Time: `O(n)` · Space: `O(1)`.',
    },
    {
      match: /\bpalindrome\b/i,
      title: 'Palindrome Check',
      python: '```python\ndef is_palindrome(s: str) -> bool:\n    cleaned = "".join(c.lower() for c in s if c.isalnum())\n    return cleaned == cleaned[::-1]\n```',
      javascript: '```javascript\nfunction isPalindrome(s) {\n  const c = s.toLowerCase().replace(/[^a-z0-9]/g, "");\n  return c === [...c].reverse().join("");\n}\n```',
      note: 'Ignores punctuation, spaces, and case.',
    },
    {
      match: /\b(?:fetch|api|http)\b.*\b(retry|timeout)\b|\b(retry|timeout)\b.*\b(fetch|api|http)\b/i,
      title: 'Fetch with Timeout & Retry',
      javascript: '```javascript\nasync function fetchWithRetry(url, { retries = 3, timeoutMs = 5000 } = {}) {\n  for (let attempt = 0; attempt < retries; attempt++) {\n    const ctrl = new AbortController();\n    const timer = setTimeout(() => ctrl.abort(), timeoutMs);\n    try {\n      const res = await fetch(url, { signal: ctrl.signal });\n      if (!res.ok) throw new Error(`HTTP ${res.status}`);\n      return await res.json();\n    } catch (err) {\n      if (attempt === retries - 1) throw err;\n      await new Promise((r) => setTimeout(r, 300 * 2 ** attempt));\n    } finally {\n      clearTimeout(timer);\n    }\n  }\n}\n```',
      python: '```python\nimport time, urllib.request\n\ndef fetch_with_retry(url: str, retries: int = 3, timeout: int = 5) -> str:\n    for attempt in range(retries):\n        try:\n            with urllib.request.urlopen(url, timeout=timeout) as resp:\n                return resp.read().decode("utf-8")\n        except Exception:\n            if attempt == retries - 1:\n                raise\n            time.sleep(0.3 * (2 ** attempt))\n```',
      note: 'Uses exponential backoff and cleans up abort timers.',
    },
    {
      match: /\b(organize|downloads|folder|sort files)\b/i,
      title: 'Python File Organizer',
      python: '```python\nfrom pathlib import Path\nimport shutil\n\nCATEGORIES = {\n    "Images": {".png", ".jpg", ".jpeg", ".gif", ".webp"},\n    "Documents": {".pdf", ".docx", ".txt", ".md", ".csv"},\n    "Archives": {".zip", ".tar", ".gz", ".7z"},\n    "Code": {".py", ".js", ".ts", ".html", ".css", ".json"},\n}\n\ndef organize_folder(target: Path) -> None:\n    for item in target.iterdir():\n        if not item.is_file():\n            continue\n        folder = next((k for k, exts in CATEGORIES.items() if item.suffix.lower() in exts), "Other")\n        dest = target / folder\n        dest.mkdir(exist_ok=True)\n        shutil.move(str(item), str(dest / item.name))\n\nif __name__ == "__main__":\n    organize_folder(Path.home() / "Downloads")\n```',
      note: 'Safely groups files by extension without touching subdirectories.',
    },
    {
      match: /\bsort\b.*\b(merge|quick)|mergesort|quicksort\b/i,
      title: 'Quicksort / Mergesort',
      python: '```python\ndef quicksort(arr: list[int]) -> list[int]:\n    if len(arr) <= 1:\n        return arr\n    pivot = arr[len(arr) // 2]\n    left = [x for x in arr if x < pivot]\n    mid = [x for x in arr if x == pivot]\n    right = [x for x in arr if x > pivot]\n    return quicksort(left) + mid + quicksort(right)\n```',
      javascript: '```javascript\nfunction quicksort(arr) {\n  if (arr.length <= 1) return arr;\n  const pivot = arr[Math.floor(arr.length / 2)];\n  return [\n    ...quicksort(arr.filter((x) => x < pivot)),\n    ...arr.filter((x) => x === pivot),\n    ...quicksort(arr.filter((x) => x > pivot)),\n  ];\n}\n```',
      note: 'Average time: `O(n log n)`.',
    },
    {
      match: /\bemail\s+regex|validate\s+email\b/i,
      title: 'Email Validation Regex',
      javascript: '```javascript\nconst EMAIL_RE = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;\nconst isValidEmail = (s) => EMAIL_RE.test(String(s).trim());\n```',
      python: '```python\nimport re\nEMAIL_RE = re.compile(r"^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")\ndef is_valid_email(s: str) -> bool:\n    return bool(EMAIL_RE.match(s.strip()))\n```',
      note: 'Pragmatic client/server format check; confirm ownership via verification email.',
    },
    {
      match: /\bfizz\s*buzz\b/i,
      title: 'FizzBuzz',
      python: '```python\ndef fizzbuzz(n: int = 100) -> list[str]:\n    out = []\n    for i in range(1, n + 1):\n        if i % 15 == 0:\n            out.append("FizzBuzz")\n        elif i % 3 == 0:\n            out.append("Fizz")\n        elif i % 5 == 0:\n            out.append("Buzz")\n        else:\n            out.append(str(i))\n    return out\n```',
      javascript: '```javascript\nfunction fizzBuzz(n = 100) {\n  return Array.from({ length: n }, (_, idx) => {\n    const i = idx + 1;\n    return (i % 3 === 0 ? "Fizz" : "") + (i % 5 === 0 ? "Buzz" : "") || String(i);\n  });\n}\n```',
      note: 'Time: `O(n)` · Checks divisibility by 3 and 5 cleanly.',
    },
    {
      match: /\banagrams?\b/i,
      title: 'Anagram Checker',
      javascript: '```javascript\nfunction isAnagram(a, b) {\n  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");\n  const s1 = norm(a), s2 = norm(b);\n  if (s1.length !== s2.length) return false;\n  const counts = {};\n  for (const c of s1) counts[c] = (counts[c] || 0) + 1;\n  for (const c of s2) {\n    if (!counts[c]) return false;\n    counts[c]--;\n  }\n  return true;\n}\n```',
      python: '```python\nfrom collections import Counter\n\ndef is_anagram(a: str, b: str) -> bool:\n    clean = lambda s: [c.lower() for c in s if c.isalnum()]\n    return Counter(clean(a)) == Counter(clean(b))\n```',
      note: 'Time: `O(n)` frequency count (faster than `O(n log n)` sorting).',
    },
    {
      match: /\bflatten\b.*\b(?:array|list)\b/i,
      title: 'Flatten Nested Array / List',
      javascript: '```javascript\nconst flatten = (arr) => arr.flat(Infinity);\n```',
      python: '```python\ndef flatten(items):\n    for x in items:\n        if isinstance(x, (list, tuple)):\n            yield from flatten(x)\n        else:\n            yield x\n```',
      note: 'Handles arbitrarily deep nesting.',
    },
    {
      match: /\blru\s*cache\b/i,
      title: 'LRU Cache',
      javascript: '```javascript\nclass LRUCache {\n  constructor(capacity) {\n    this.cap = capacity;\n    this.map = new Map();\n  }\n  get(key) {\n    if (!this.map.has(key)) return -1;\n    const val = this.map.get(key);\n    this.map.delete(key);\n    this.map.set(key, val);\n    return val;\n  }\n  put(key, val) {\n    this.map.delete(key);\n    this.map.set(key, val);\n    if (this.map.size > this.cap) this.map.delete(this.map.keys().next().value);\n  }\n}\n```',
      python: '```python\nfrom collections import OrderedDict\n\nclass LRUCache:\n    def __init__(self, capacity: int):\n        self.cap = capacity\n        self.cache = OrderedDict()\n\n    def get(self, key: int) -> int:\n        if key not in self.cache:\n            return -1\n        self.cache.move_to_end(key)\n        return self.cache[key]\n\n    def put(self, key: int, value: int) -> None:\n        self.cache[key] = value\n        self.cache.move_to_end(key)\n        if len(self.cache) > self.cap:\n            self.cache.popitem(last=False)\n```',
      note: 'Time: `O(1)` for both `get` and `put`.',
    },
  ];

  function tryCodingAnswer(userText, prefs) {
    const lower = userText.toLowerCase();
    if (!/\b(code|script|function|program|write|build|implement|debug|fix|error|bug|regex|query|sql|python|javascript|typescript|html|css|bash|powershell|linked list|binary search|two sum|debounce|fibonacci|palindrome|quicksort|mergesort|fizz\s*buzz|anagrams?|flatten|lru\s*cache)\b/i.test(lower)) {
      return '';
    }

    // 1. Targeted Debugging Guides
    if (/\b(cannot read propert|undefined is not|typeerror|null)\b/i.test(lower)) {
      return (
        '### Fixing `TypeError` / `undefined` Access\n\n' +
        '```javascript\nconst value = obj?.nested?.field ?? "fallback";\n```\n\n' +
        '- Guard async or nullable data before reading properties (`if (!data) return;`).'
      );
    }
    if (/\b(eaddrinuse|address already in use)\b/i.test(lower)) {
      return (
        '### Fixing `EADDRINUSE` (Port Already in Use)\n\n' +
        '- Find and stop the process holding the port, or switch your server to an unused port (e.g., `8001`).\n' +
        '- On Windows PowerShell: `Get-NetTCPConnection -LocalPort 8000 | Select-Object OwningProcess`'
      );
    }
    if (/\b(syntaxerror.*json|unexpected token.*json|json\.parse)\b/i.test(lower)) {
      return (
        '### Fixing `JSON.parse` SyntaxError\n\n' +
        '- Usually caused by trailing commas, single quotes, or an HTML error page returned instead of JSON.\n' +
        '- Check `res.ok` and `res.headers.get("content-type")` before calling `await res.json()`.'
      );
    }
    if (/\b(keyerror|indexerror|modulenotfounderror)\b/i.test(lower)) {
      return (
        '### Fixing Python `KeyError` / `IndexError` / `ModuleNotFoundError`\n\n' +
        '- `KeyError`: use `d.get("key", default)` instead of `d["key"]`.\n' +
        '- `IndexError`: check `if idx < len(items):` before indexing.\n' +
        '- `ModuleNotFoundError`: ensure your virtual environment is active and run `pip install <package>`.'
      );
    }

    const lang = prefs.preferredLang ||
      (/\bpython\b/i.test(lower) ? 'python'
        : /\btypescript\b/i.test(lower) ? 'typescript'
          : /\bsql\b/i.test(lower) ? 'sql'
            : /\bhtml|css\b/i.test(lower) ? 'html'
              : 'javascript');

    // 2. Match curated CODE_RECIPES
    for (const r of CODE_RECIPES) {
      if (r.match.test(lower)) {
        const snippet = r[lang] || r.javascript || r.python;
        return `### ${r.title}\n\n${snippet}\n\n${r.note}`;
      }
    }

    if (lang === 'sql' && /\b(select|join|group|table|query)\b/i.test(lower)) {
      return (
        '### SQL Query Template\n\n' +
        '```sql\nSELECT u.id, u.name, COUNT(o.id) AS total_orders\nFROM users u\nLEFT JOIN orders o ON o.user_id = u.id\nWHERE u.active = TRUE\nGROUP BY u.id, u.name\nORDER BY total_orders DESC\nLIMIT 25;\n```'
      );
    }

    return '';
  }

  function tryWritingOrFollowUp(userText, history, prefs) {
    const lower = userText.toLowerCase();
    const lastBot = [...history].reverse().find((m) => m.role === 'assistant')?.text || '';
    const lastUser = [...history].reverse().find((m) => m.role === 'user' && m.text !== userText)?.text || '';

    if (/\bwhat\s+did\s+i\s+(?:just\s+)?ask\b/i.test(lower)) {
      return lastUser
        ? `Your previous message was:\n> ${lastUser}`
        : "This is your first message in this conversation.";
    }

    if (lastBot && /\b(shorter|summarize|tldr|tl;dr|bullet|bullets)\b/i.test(lower) && userText.length < 70) {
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
      if (/\b(web|html|css|javascript|weekend)\b/i.test(lower)) {
        return (
          '### 5 Weekend Web Project Ideas\n\n' +
          '1. **Pomodoro + Ambient Soundboard** — Focus timer with Web Audio API rain/cafe noise.\n' +
          '2. **Markdown Note & Flashcard App** — LocalStorage persistence + spaced-repetition quiz mode.\n' +
          '3. **CSV / JSON Data Explorer** — Drag-and-drop table viewer with instant chart summaries.\n' +
          '4. **CSS Grid & Flexbox Playground** — Live visual editor that exports clean CSS.\n' +
          '5. **Personal Habit Tracker** — Streak heatmap calendar with exportable JSON backups.'
        );
      }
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

  // -------------------- General-Purpose Reasoning & Conversational Synthesizer --------------------
  function synthesizeGeneralAnswer(userText, history, prefs, sessionFacts, internetEnabled, logThought) {
    const raw = String(userText || '').trim();
    const lower = raw.toLowerCase();
    const nameFact = sessionFacts.find((f) => /name is/i.test(f));
    const userName = nameFact ? nameFact.replace(/^User's name is\s+/i, '').trim() : '';
    const lastBot = [...history].reverse().find((m) => m.role === 'assistant')?.text || '';
    const lastUser = [...history].reverse().find((m) => m.role === 'user' && m.text !== userText)?.text || '';

    if (typeof logThought === 'function') {
      logThought('• Engaging general-purpose reasoning & conversational synthesis...');
    }

    // 1. Conversational & Identity queries
    if (/^(hi|hello|hey|yo|sup|good\s+(morning|afternoon|evening))\b/i.test(lower)) {
      return (
        `Hey${userName ? ` ${userName}` : ''}! I'm **PrismBot 2.0** — your independent built-in AI.\n\n` +
        'I can help you analyze CSV/JSON/code/logs, recommend charts, solve math & algebra, compare options, draft writing, or search the live web when **🌐 Internet** is checked. What are we working on?'
      );
    }
    if (/^(?:how\s+are\s+you|how's\s+it\s+going|what'?s\s+up|how\s+do\s+you\s+do)\b/i.test(lower)) {
      return `Doing great${userName ? `, ${userName}` : ''} — ready to think through whatever you throw at me! What would you like to tackle?`;
    }
    if (/^(?:thanks|thank\s+you|thx|ty|appreciate\s+it|awesome|nice|great\s+job|good\s+job)\b/i.test(lower)) {
      return `You're welcome${userName ? `, ${userName}` : ''}! Let me know if you want to dive deeper or move on to the next thing.`;
    }
    if (/^(?:ok|okay|got\s+it|sounds\s+good|cool|sure)\b[.!]?$/i.test(lower)) {
      return "Sounds good — just let me know whenever you're ready for the next step.";
    }
    if (/\b(?:who\s+are\s+you|what\s+are\s+you|what\s+can\s+you\s+do)\b/i.test(lower)) {
      return (
        "I'm **PrismBot 2.0**, PrismChat's independent built-in AI.\n\n" +
        '- **Data & Files**: Deep CSV/JSON profiling, chart recommendations, outliers, correlations, code review, and log clustering.\n' +
        '- **Math & Logic**: Equations, calculus/trig expressions, unit conversions, percentages, finance, and dates.\n' +
        '- **Reasoning & Writing**: Comparisons, pros/cons, step-by-step plans, drafts, and explanations.\n' +
        '- **Upgradable**: Enable **🌐 Internet** for live web search, or turn on **Desktop WebGPU (`DeepSeek-R1-Distill-Qwen`)** in Settings for full neural Chain-of-Thought reasoning.'
      );
    }
    if (/\btell\s+(?:me\s+)?a\s+joke\b/i.test(lower)) {
      return "Why do programmers prefer dark mode?\n\nBecause light attracts bugs!";
    }

    // 2. Context-aware follow-ups ("tell me more", "elaborate", "why?", "give me an example")
    if (lastBot && /^(?:tell\s+me\s+more|elaborate|go\s+on|expand\s+on\s+that|why\??|give\s+me\s+an\s+example|can\s+you\s+explain\s+more)\b/i.test(lower)) {
      const topic = lastUser ? lastUser.slice(0, 80) : 'the previous topic';
      return (
        `### Diving Deeper into ${topic}\n\n` +
        '1. **Core Mechanism**: Focus on the main driver—what actually changes the outcome most.\n' +
        '2. **Practical Example**: Test the idea on one small, concrete case first to see how the trade-offs behave in practice.\n' +
        '3. **Common Pitfall**: Watch out for edge cases or hidden assumptions that only show up at scale.\n\n' +
        '*Which part would you like to zoom in on—the practical example, the trade-offs, or step-by-step execution?*'
      );
    }

    // 3. Inline Rewrite / Polish / Summarize
    const rewriteM = raw.match(/^(?:rewrite|improve|polish|clean\s+up|make\s+(?:this|it)\s+(?:more\s+)?(?:professional|concise|casual|friendly))\s*[:\n]\s*([\s\S]+)$/i);
    if (rewriteM) {
      const body = rewriteM[1].trim().replace(/\s+/g, ' ');
      const sentences = body.split(/(?<=[.!?])\s+/).filter(Boolean);
      const polished = sentences.map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(' ');
      return `### ✍️ Polished Version\n\n${polished}${/[.!?]$/.test(polished) ? '' : '.'}`;
    }

    // 4. Pros & Cons / Decision Analysis ("pros and cons of X", "should I X", "is X worth it")
    const prosConsM =
      raw.match(/\bpros\s+and\s+cons\s+(?:of\s+)?(.+?)(?:\?|$)/i) ||
      raw.match(/\b(?:is|are)\s+(.+?)\s+worth\s+it(?:\?|$)/i) ||
      raw.match(/\bshould\s+i\s+(.+?)(?:\?|$)/i);
    if (prosConsM) {
      const subject = prosConsM[1].trim().replace(/[?.!]+$/, '');
      return (
        `### ⚖️ Evaluating: **${subject}**\n\n` +
        `**Key Advantages (Pros):**\n` +
        `- **Direct upside:** Moves you closer to the primary goal if ${subject} aligns with your main constraint.\n` +
        `- **Leverage:** Can save time or unlock capabilities you wouldn't otherwise have.\n\n` +
        `**Trade-offs & Risks (Cons):**\n` +
        `- **Cost & commitment:** Weigh the upfront time, money, and ongoing maintenance.\n` +
        `- **Opportunity cost:** Consider what simpler or cheaper alternative you'd be giving up.\n\n` +
        `**Decision Rule:** Go with **${subject}** if the upside outweighs the switching/maintenance cost over your next 3–6 months; otherwise start with a low-risk test first.`
      );
    }

    // 5. Open-ended "How to / Best way to / Prepare for"
    const howToM = raw.match(/^(?:how\s+(?:do\s+i|to|can\s+i)|what(?:'s|\s+is)\s+the\s+best\s+way\s+to)\s+(.+?)(?:\?|$)/i);
    if (howToM) {
      const goal = howToM[1].trim().replace(/[?.!]+$/, '');
      return (
        `### 🎯 How to ${goal.charAt(0).toUpperCase() + goal.slice(1)}\n\n` +
        `1. **Clarify the target:** Define what "done" or success looks like for **${goal}** before starting.\n` +
        `2. **Break it into small milestones:** Tackle the highest-impact piece first so you get early feedback.\n` +
        `3. **Execute & verify:** Apply a concrete checklist or test as you go rather than waiting until the end.\n` +
        `4. **Refine:** Review what worked, trim friction, and iterate.\n\n` +
        `*Share your current starting point or constraints and I'll tailor these steps specifically to you.*`
      );
    }

    // 6. Concise, honest fallback for open-world queries not covered offline
    return (
      `I don't have enough verified offline data on **"${raw.slice(0, 80)}${raw.length > 80 ? '…' : ''}"** to give you a confident answer.\n\n` +
      `${internetEnabled ? 'Try rephrasing with more specific keywords, or enable' : 'Check **🌐 Internet** for live context-aware web search, or enable'} **Desktop WebGPU (\`DeepSeek-R1-Distill-Qwen\`)** in Settings for full neural reasoning.`
    );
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

    const streamBuiltInText = async (replyText) => {
      assistantMsg.prismbotBrain = 'builtin';
      assistantMsg.prismbotModel = 'PrismBot 2.0';
      runtime.markThinkingDone(assistantMsg);
      for (const tok of replyText.split(/(\s+)/)) {
        if (signal.aborted) break;
        assistantMsg.text += tok;
        runtime.updateStreamingMessageDOM(assistantMsg);
        await new Promise((r) => setTimeout(r, 8));
      }
    };

    logThought(`1. PrismBot 2.0 analyzing request${internetEnabled ? ' (Internet enabled)' : ''}...`);

    // Handle in-chat training: "remember that ..." / "learn that ..."
    const learnMatch = userText.match(/^(?:remember|learn)\s+(?:that\s+)?(.{4,260})$/i);
    if (learnMatch) {
      const fact = learnMatch[1].trim();
      saveLearnedFact(fact);
      logThought(`2. Saved new training fact: "${fact}"`);
      await streamBuiltInText(
        `Got it — I've learned that:\n> **${fact}**\n\nI will remember and apply this in future conversations.`
      );
      return;
    }

    // Handle "forget ..."
    const forgetMatch = userText.match(/^forget\s+(?:about\s+|that\s+)?(.{2,120})$/i);
    if (forgetMatch) {
      const target = forgetMatch[1].trim().toLowerCase();
      const facts = loadLearnedFacts();
      const removed = [];
      for (let idx = facts.length - 1; idx >= 0; idx--) {
        if (facts[idx].toLowerCase().includes(target)) {
          removed.push(facts[idx]);
          deleteLearnedFact(idx);
        }
      }
      logThought(`2. Removed ${removed.length} matching fact(s).`);
      await streamBuiltInText(
        removed.length > 0
          ? `Forgot ${removed.length} memory item(s):\n${removed.map((r) => `- ~~${r}~~`).join('\n')}`
          : `I didn't find any saved memory matching **"${forgetMatch[1].trim()}"**.`
      );
      return;
    }

    const sessionFacts = extractSessionFacts(history);

    // Handle memory recall: "what is my name", "what do you remember", "show memory"
    if (/^(?:what\s+(?:is\s+my\s+name|do\s+you\s+(?:remember|know\s+about\s+me))|show\s+memory)\b/i.test(userText)) {
      const learned = loadLearnedFacts();
      const dotMem = Array.isArray(runtime.dotMemory) ? runtime.dotMemory.map((m) => m.text).filter(Boolean) : [];
      const all = [...sessionFacts, ...learned, ...dotMem];
      if (/what\s+is\s+my\s+name/i.test(userText)) {
        const nameFact = all.find((f) => /name is/i.test(f));
        await streamBuiltInText(
          nameFact
            ? `From our conversation: **${nameFact.replace(/^User's name is\s+/i, 'Your name is ')}**.`
            : "I don't know your name yet — tell me (`my name is ...` or `remember that my name is ...`) and I'll remember it!"
        );
        return;
      }
      await streamBuiltInText(
        all.length > 0
          ? `### 🧠 What I Remember\n\n${all.slice(0, 12).map((f) => `- ${f}`).join('\n')}`
          : 'No saved memories yet. Say `remember that ...` anytime to teach me!'
      );
      return;
    }

    const matchedMemory = findMatchingMemory(userText, prefs, runtime.dotMemory || [], sessionFacts);
    if (matchedMemory.length > 0) {
      logThought(`2. Retrieved ${matchedMemory.length} matching memory/rule(s).`);
    }

    const localTools = runLocalTools(userText, history);
    localTools.forEach((t) => logThought(`• Tool [${t.tool}] → ${t.result}`));

    const textUtilOut = tryTextUtility(userText);
    const attachmentReports = await inspectAttachments(history, userText, logThought);
    if (attachmentReports.length > 0) {
      logThought(`• Analyzed ${attachmentReports.length} attached file(s) locally.`);
    }

    const navIntent = detectNavigationIntent(userText);
    await ensureDatasetPackLoaded();
    const datasetExemplars = retrieveDatasetExemplars(userText, 3);
    if (datasetExemplars.length > 0) {
      logThought(`• Retrieved ${datasetExemplars.length} dataset reasoning exemplar(s) (top score ${datasetExemplars[0].score.toFixed(2)}).`);
    }

    let webData = null;
    let navBlockedNotice = '';
    if (internetEnabled) {
      logThought(navIntent.url ? `3. Navigating to ${navIntent.url}...` : '3. Searching the live web with conversation context...');
      webData = await runWebNavigation(userText, signal, history);
      if (webData?.sources?.length > 0) {
        assistantMsg.sources = webData.sources;
        logThought(`   Loaded ${webData.sources.length} web source(s)${webData.pageLinks?.length ? ` and ${webData.pageLinks.length} navigable link(s)` : ''}.`);
      } else {
        logThought('   No live web content returned.');
      }
    } else if (navIntent.explicitNav) {
      navBlockedNotice =
        '🌐 **Internet access is currently unchecked.** Check the **🌐 Internet** box in the composer toolbar below if you want me to search the web or navigate to that page.';
    }

    const sections = [];
    updateRollingSummary(chat);

    if (!navBlockedNotice) {
      const taskTier = detectTaskTier(userText, attachmentReports);
      const groundedSystemPrompt = buildGroundedSystemPrompt(
        runtime,
        prefs,
        matchedMemory,
        localTools,
        attachmentReports,
        webData,
        chat.prismbotSummary || '',
        internetEnabled,
        sessionFacts,
        datasetExemplars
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

    if (sections.length === 0 && datasetExemplars.length > 0 && datasetExemplars[0].score >= 0.42) {
      const topEx = datasetExemplars[0];
      if (topEx.thought) {
        logThought(`• Dataset Reasoning Trace:\n${topEx.thought.slice(0, 800)}`);
      }
      sections.push(topEx.a);
    }

    if (matchedMemory.length > 0 && sections.length === 0) {
      sections.push('**From your PrismBot Training & Memory:**\n' + matchedMemory.map((m) => `- ${m}`).join('\n'));
    }

    // Acknowledge natural user introductions/facts if nothing else matched
    if (sections.length === 0 && sessionFacts.length > 0 && /\b(my name is|i am|i'm|i prefer|i use|working on)\b/i.test(userText)) {
      sections.push(`Got it! Noted for our conversation:\n${sessionFacts.slice(-2).map((f) => `- ${f}`).join('\n')}`);
    }

    if (sections.length === 0) {
      sections.push(synthesizeGeneralAnswer(userText, history, prefs, sessionFacts, internetEnabled, logThought));
    }

    await streamBuiltInText(sections.join('\n\n'));
  }

  // -------------------- Desktop WebGPU & Server Open-Weights Agentic Pipeline --------------------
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
    if (text.length > 220 || (attachmentReports && attachmentReports.length > 0)) return 'strong';
    if (/\b(code|debug|refactor|architecture|algorithm|implement|typescript|python|javascript|sql|proof|derive|compare|analyze|solve|explain|why|how)\b/i.test(text)) {
      return 'strong';
    }
    return 'fast';
  }

  // -------------------- Dataset Pack & Streaming <think> Parser --------------------
  let datasetPack = [];
  let datasetPackAttempted = false;

  function loadDatasetPack(entries) {
    if (!Array.isArray(entries)) return 0;
    datasetPack = entries
      .filter((e) => e && typeof e.q === 'string' && typeof e.a === 'string' && e.q.trim() && e.a.trim())
      .map((e) => ({
        q: e.q.trim(),
        thought: typeof e.thought === 'string' ? e.thought.trim() : '',
        a: e.a.trim(),
        tags: Array.isArray(e.tags) ? e.tags : [],
      }));
    datasetPackAttempted = true;
    return datasetPack.length;
  }

  function getDatasetPackCount() {
    return datasetPack.length;
  }

  async function ensureDatasetPackLoaded() {
    if (datasetPackAttempted || datasetPack.length > 0) return datasetPack.length;
    datasetPackAttempted = true;
    try {
      const resp = await fetch('/prismbot-dataset-pack.json');
      if (resp && resp.ok) {
        const data = await resp.json();
        return loadDatasetPack(data);
      }
    } catch {}
    return datasetPack.length;
  }

  function retrieveDatasetExemplars(userText, limit = 3) {
    if (!datasetPack.length) return [];
    const qTokens = tokenizeKeywords(userText);
    if (!qTokens.length) return [];
    return datasetPack
      .map((item) => ({ ...item, score: scoreOverlap(qTokens, `${item.q} ${item.tags.join(' ')}`) }))
      .filter((item) => item.score >= 0.28)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  function createThinkTagParser(onThought, onText) {
    let inThink = false;
    let pending = '';
    return {
      push(chunk) {
        let buf = pending + String(chunk || '');
        pending = '';
        while (buf) {
          const lower = buf.toLowerCase();
          if (inThink) {
            const closeIdx = lower.indexOf('</think>');
            if (closeIdx !== -1) {
              const part = buf.slice(0, closeIdx);
              if (part) onThought(part);
              inThink = false;
              buf = buf.slice(closeIdx + 8);
            } else {
              const lt = buf.lastIndexOf('<');
              if (lt !== -1 && '</think>'.startsWith(lower.slice(lt))) {
                const part = buf.slice(0, lt);
                if (part) onThought(part);
                pending = buf.slice(lt);
                break;
              }
              onThought(buf);
              buf = '';
            }
          } else {
            const openIdx = lower.indexOf('<think>');
            if (openIdx !== -1) {
              const part = buf.slice(0, openIdx);
              if (part) onText(part);
              inThink = true;
              buf = buf.slice(openIdx + 7);
            } else {
              const lt = buf.lastIndexOf('<');
              if (lt !== -1 && '<think>'.startsWith(lower.slice(lt))) {
                const part = buf.slice(0, lt);
                if (part) onText(part);
                pending = buf.slice(lt);
                break;
              }
              onText(buf);
              buf = '';
            }
          }
        }
      },
      end() {
        if (!pending) return;
        if (inThink) onThought(pending);
        else onText(pending);
        pending = '';
      },
    };
  }

  function buildGroundedSystemPrompt(
    runtime,
    prefs,
    matchedMemory,
    localTools,
    attachmentReports,
    webData,
    rollingSummary = '',
    internetEnabled = false,
    sessionFacts = [],
    datasetExemplars = []
  ) {
    const parts = [
      'You are PrismBot 2.0, an independent, accurate, and helpful AI assistant built into PrismChat (separate from Gemini). Ground your answers in the provided tool results, file analyses, and web sources.',
    ];
    if (runtime.settings?.systemPrompt) {
      parts.push(`User System Prompt:\n${runtime.settings.systemPrompt}`);
    }
    if (runtime.settings?.prismbotTraining || prefs.rawRules?.length) {
      parts.push(`PrismBot Training Rules:\n${runtime.settings?.prismbotTraining || prefs.rawRules.join('\n')}`);
    }
    if (sessionFacts.length > 0) {
      parts.push('Session Context:\n' + sessionFacts.map((f) => `- ${f}`).join('\n'));
    }
    if (rollingSummary) {
      parts.push(`Earlier Conversation Summary:\n${rollingSummary}`);
    }
    if (matchedMemory.length > 0) {
      parts.push('Relevant Memory:\n' + matchedMemory.map((m) => `- ${m}`).join('\n'));
    }
    if (datasetExemplars.length > 0) {
      parts.push(
        'Reasoning Exemplars (from curated training dataset):\n' +
          datasetExemplars
            .slice(0, 2)
            .map((ex, i) => `Example ${i + 1}:\nQ: ${ex.q.slice(0, 220)}\n${ex.thought ? `Thought: ${ex.thought.slice(0, 350)}\n` : ''}A: ${ex.a.slice(0, 350)}`)
            .join('\n---\n')
      );
    }
    if (localTools.length > 0) {
      parts.push('Local Tool Results (verified):\n' + localTools.map((t) => `- ${t.tool}: ${t.result}`).join('\n'));
    }
    if (attachmentReports.length > 0) {
      parts.push('Attached File Analysis:\n' + attachmentReports.join('\n\n').slice(0, 7500));
    }
    if (webData && (webData.pageExcerpt || webData.wikiSummary || webData.results?.length > 0)) {
      const webParts = [];
      const visited = webData.visitedUrl || webData.pageUrl || '';
      if (webData.pageTitle || visited) {
        webParts.push(`Visited Page: ${webData.pageTitle || ''} (${visited})`);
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
    const toolLines = [
      '<tool name="calc">expression</tool>',
      '<tool name="solve">equation</tool>',
      '<tool name="convert">10 km to miles</tool>',
      '<tool name="save_memory">fact</tool>',
    ];
    if (internetEnabled) {
      toolLines.unshift('<tool name="web_search">query</tool>', '<tool name="open_url">https://...</tool>');
    }
    parts.push(
      `Optional Tool Calling: Only if you need extra data you don't have yet, output tool tag(s) by themselves: ${toolLines.join(' or ')}. Otherwise answer directly.`
    );
    return parts.join('\n\n');
  }

  function mergeSources(existing, incoming) {
    const out = Array.isArray(existing) ? [...existing] : [];
    const seen = new Set(out.map((s) => s.uri || s.url).filter(Boolean));
    for (const s of incoming || []) {
      const key = s?.uri || s?.url;
      if (key && !seen.has(key)) {
        seen.add(key);
        out.push({ title: s.title || key, uri: key });
      }
    }
    return out;
  }

  async function executeModelToolCall(rawOutput, internetEnabled, assistantMsg, signal, logThought) {
    const regex = /<tool\s+name=["'](web_search|open_url|calc|solve|convert|save_memory)["']\s*>([\s\S]*?)<\/tool>/gi;
    const matches = [...String(rawOutput || '').matchAll(regex)];
    if (!matches.length) return null;

    const observations = [];
    for (const m of matches.slice(0, 3)) {
      const toolName = m[1].toLowerCase();
      const arg = m[2].trim();
      if (!arg) continue;

      if (toolName === 'calc') {
        const val = evaluateMathExpression(arg);
        logThought(`   Agent tool [calc] "${arg}" → ${val !== null ? val : 'invalid'}`);
        observations.push(val !== null ? `Tool [calc] result for "${arg}": ${val}` : `Tool [calc] could not evaluate "${arg}".`);
      } else if (toolName === 'solve') {
        const res = solveEquation(arg);
        logThought(`   Agent tool [solve] "${arg}" → ${res ? res.solution : 'invalid'}`);
        observations.push(res ? `Tool [solve] "${arg}": ${res.solution} (${res.steps})` : `Tool [solve] could not solve "${arg}".`);
      } else if (toolName === 'convert') {
        const cm = arg.match(/(-?\d+(?:\.\d+)?)\s*°?\s*([a-zA-Z/]+)\s+(?:to|in|into|as)\s+°?\s*([a-zA-Z/]+)/i);
        const res = cm ? convertSingleUnit(Number(cm[1]), cm[2], cm[3]) : null;
        logThought(`   Agent tool [convert] "${arg}" → ${res || 'unsupported'}`);
        observations.push(res ? `Tool [convert]: ${res}` : `Tool [convert] could not convert "${arg}".`);
      } else if (toolName === 'save_memory') {
        saveLearnedFact(arg);
        logThought(`   Agent tool [save_memory] → "${arg}"`);
        observations.push(`Tool [save_memory]: Saved "${arg}".`);
      } else if ((toolName === 'web_search' || toolName === 'open_url') && internetEnabled) {
        logThought(`   Agent tool [${toolName}] → ${arg}`);
        const queryInput = toolName === 'open_url' ? `open ${arg}` : `search for ${arg}`;
        const navData = await runWebNavigation(queryInput, signal);
        if (navData?.sources?.length > 0) {
          assistantMsg.sources = mergeSources(assistantMsg.sources, navData.sources);
        }
        const parts = [];
        const visited = navData?.visitedUrl || navData?.pageUrl || '';
        if (navData?.pageTitle || visited) {
          parts.push(`Page: ${navData.pageTitle || ''} (${visited})`);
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
        observations.push(parts.join('\n\n') || `Tool [${toolName}] returned no results for "${arg}".`);
      }
    }
    return observations.length ? observations.join('\n\n') : null;
  }

  async function streamDesktopWebGpu({ chat, assistantMsg, signal, runtime, systemPrompt, logThought, internetEnabled = false }) {
    if (!isDesktopWebGpuEligible()) return false;
    const targetModel = runtime.settings?.prismbotWebGpuModel || 'DeepSeek-R1-Distill-Qwen-1.5B-q4f16_1-MLC';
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

        let thoughtStarted = false;
        const parser = createThinkTagParser(
          (thoughtChunk) => {
            if (runtime.showThinking) {
              if (!thoughtStarted) {
                thoughtStarted = true;
                runtime.appendThoughtChunk(assistantMsg, '\n');
              }
              runtime.appendThoughtChunk(assistantMsg, thoughtChunk);
              runtime.updateStreamingMessageDOM(assistantMsg);
            }
          },
          (textChunk) => {
            turnText += textChunk;
            if (!turnText.trimStart().startsWith('<tool')) {
              if (!assistantMsg.text) runtime.markThinkingDone(assistantMsg);
              assistantMsg.text = turnText;
              runtime.updateStreamingMessageDOM(assistantMsg);
            }
          }
        );

        for await (const chunk of chunks) {
          if (signal.aborted) break;
          const delta = chunk.choices?.[0]?.delta?.content || '';
          if (delta) parser.push(delta);
        }
        parser.end();
        runtime.markThinkingDone(assistantMsg);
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
    buildContextualSearchQuery,
    evaluateMathExpression,
    isDesktopWebGpuEligible,
    getLearnedFacts: loadLearnedFacts,
    addLearnedFact: saveLearnedFact,
    deleteLearnedFact,
    clearLearnedFacts,
    unloadDesktopWebGpu,
    getDesktopWebGpuStatus,
    loadDatasetPack,
    getDatasetPackCount,
    createThinkTagParser,
  };
})();
