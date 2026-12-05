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

  function evaluateMathExpressionDetailed(expr) {
    const cleaned = String(expr || '').replace(/,/g, (m, offset, str) => {
      // Preserve commas used as function argument separators; strip thousands separators like 1,000
      const prev = str[offset - 1];
      const next = str.slice(offset + 1, offset + 4);
      if (/\d/.test(prev) && /^\d{3}(?!\d)/.test(next)) return '';
      return ',';
    }).trim();
    const syntaxErr = { ok: false, domainError: false, error: 'Invalid syntax' };
    if (!cleaned || cleaned.length > 220) return syntaxErr;
    if (!/^[a-zA-Z0-9+\-*/%^!(),.\s]+$/.test(cleaned)) return syntaxErr;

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
        if (!Number.isFinite(val)) return syntaxErr;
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
          return syntaxErr;
        }
        continue;
      }
      if ('+-*/%^!(),'.includes(ch)) {
        rawTokens.push({ type: 'op', value: ch });
        i++;
        continue;
      }
      return syntaxErr;
    }
    if (!rawTokens.length) return syntaxErr;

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
      let left = parseUnary();
      while (peek()?.type === 'op' && (peek().value === '*' || peek().value === '/' || peek().value === '%')) {
        const op = consume().value;
        const right = parseUnary();
        if (op === '*') left *= right;
        else if (op === '/') {
          if (right === 0) {
            const err = new Error('Division by zero is undefined.');
            err.domainError = true;
            throw err;
          }
          left /= right;
        } else {
          if (right === 0) {
            const err = new Error('Modulo by zero is undefined.');
            err.domainError = true;
            throw err;
          }
          left %= right;
        }
      }
      return left;
    }

    function parseUnary() {
      if (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const val = parseUnary();
        return op === '-' ? -val : val;
      }
      return parsePower();
    }

    function parsePower() {
      const base = parsePostfix();
      if (peek()?.type === 'op' && peek().value === '^') {
        consume();
        return Math.pow(base, parseUnary());
      }
      return base;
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
        if (fnName === 'sqrt' && args[0] < 0) {
          const err = new Error(`Real-domain error: sqrt(${args[0]}) is not a real number.`);
          err.domainError = true;
          throw err;
        }
        if ((fnName === 'log' || fnName === 'log2' || fnName === 'ln') && args[0] <= 0) {
          const err = new Error(`Real-domain error: ${fnName}(${args[0]}) requires a positive argument.`);
          err.domainError = true;
          throw err;
        }
        if ((fnName === 'asin' || fnName === 'acos') && (args[0] < -1 || args[0] > 1)) {
          const err = new Error(`Real-domain error: ${fnName}(${args[0]}) requires an argument in [-1, 1].`);
          err.domainError = true;
          throw err;
        }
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
      if (pos !== tokens.length) return { ok: false, domainError: false, error: 'Invalid syntax' };
      if (!Number.isFinite(res)) {
        return { ok: false, domainError: true, error: 'Result is undefined or out of finite numeric range.' };
      }
      return { ok: true, value: Math.round(res * 1e10) / 1e10 };
    } catch (err) {
      return {
        ok: false,
        domainError: Boolean(err?.domainError),
        error: err?.message || 'Evaluation failed',
      };
    }
  }

  function evaluateMathExpression(expr) {
    const res = evaluateMathExpressionDetailed(expr);
    return res.ok ? res.value : null;
  }

  function maskNonMathTokens(text) {
    return String(text || '')
      .replace(/\b\d{4}-\d{2}-\d{2}\b/g, (m) => ' '.repeat(m.length))
      .replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, (m) => ' '.repeat(m.length))
      .replace(/\bv?\d+\.\d+\.\d+(?:-[a-zA-Z0-9.]+)?\b/g, (m) => ' '.repeat(m.length))
      .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, (m) => ' '.repeat(m.length));
  }

  function extractMathExpressions(text, { includeDomainErrors = false } = {}) {
    const masked = maskNonMathTokens(text);
    const fnNames = 'sqrt|cbrt|asin|acos|atan|sin|cos|tan|abs|round|floor|ceil|log2|log|ln|exp|pow|min|max';
    const constNames = 'pi|tau|phi';
    const fnPattern = `(?:${fnNames}|${constNames}|e)`;
    const exprBody = `(?:\\s*(?:\\d*(?:${constNames})\\b|\\d+e(?![a-zA-Z])|\\b(?:${fnNames}|${constNames}|e)\\b|[0-9+\\-*/%^!(),.]))*`;
    const exprRegex = new RegExp(
      `(?:\\b(?:${fnNames})\\s*\\([^()]+(?:\\([^()]*\\)[^()]*)*\\)|[0-9(+-])${exprBody}`,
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
      const res = evaluateMathExpressionDetailed(cand);
      if (res.ok) {
        results.push({ expr: cand, value: res.value });
      } else if (includeDomainErrors && res.domainError) {
        results.push({ expr: cand, domainError: true, error: res.error });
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

  function convertSingleUnitDetailed(val, fromRaw, toRaw) {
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
      return { ok: true, formatted: `${val} ${lbl[fTemp]} = ${Math.round(out * 10000) / 10000} ${lbl[tTemp]}` };
    }
    const fSpec = UNIT_REGISTRY[fromRaw.toLowerCase()];
    const tSpec = UNIT_REGISTRY[toRaw.toLowerCase()];
    const fDim = fTemp ? 'temperature' : fSpec?.dim || null;
    const tDim = tTemp ? 'temperature' : tSpec?.dim || null;
    if (fDim && tDim) {
      if (fDim === tDim && fSpec && tSpec) {
        const out = (val * fSpec.factor) / tSpec.factor;
        return { ok: true, formatted: `${val} ${fSpec.label} = ${Math.round(out * 10000) / 10000} ${tSpec.label}` };
      }
      return {
        ok: false,
        incompatible: true,
        error: `Incompatible units: cannot convert ${fDim} (${fromRaw}) to ${tDim} (${toRaw}).`,
      };
    }
    return { ok: false, incompatible: false, error: null };
  }

  function convertSingleUnit(val, fromRaw, toRaw) {
    const res = convertSingleUnitDetailed(val, fromRaw, toRaw);
    return res.ok ? res.formatted : null;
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

    // 3. Universal Unit Converter (supports multiple conversions and incompatible unit errors)
    const convMatches = text.matchAll(/(-?\d+(?:\.\d+)?)\s*°?\s*([a-zA-Z/]+)\s+(?:to|in|into|as)\s+°?\s*([a-zA-Z/]+)/gi);
    const seenConv = new Set();
    for (const cm of convMatches) {
      const val = Number(cm[1]);
      if (!Number.isFinite(val)) continue;
      const convRes = convertSingleUnitDetailed(val, cm[2], cm[3]);
      if (convRes.ok && !seenConv.has(convRes.formatted)) {
        seenConv.add(convRes.formatted);
        notes.push({ tool: 'Unit Converter', result: convRes.formatted });
      } else if (convRes.incompatible && !seenConv.has(convRes.error)) {
        seenConv.add(convRes.error);
        notes.push({ tool: 'Unit Converter', result: convRes.error });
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

    // 6. Statistics, Probability & Geometry
    if (/\b(average|mean|median|mode|variance|sum|min|max|stats|statistics|std|standard deviation)\b/i.test(text)) {
      const nums = (maskNonMathTokens(text).match(/-?\d+(?:\.\d+)?/g) || []).map(Number).filter(Number.isFinite);
      if (nums.length >= 2) {
        const sorted = [...nums].sort((a, b) => a - b);
        const sum = nums.reduce((a, b) => a + b, 0);
        const mean = sum / nums.length;
        const mid = Math.floor(sorted.length / 2);
        const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
        const sqDiff = nums.reduce((acc, n) => acc + Math.pow(n - mean, 2), 0);
        const popStd = Math.sqrt(sqDiff / nums.length);
        const sampleStd = nums.length > 1 ? Math.sqrt(sqDiff / (nums.length - 1)) : 0;
        const round4 = (n) => Math.round(n * 1e4) / 1e4;
        notes.push({
          tool: 'Statistics',
          result: `count=${nums.length}, sum=${round4(sum)}, mean=${round4(mean)}, median=${round4(median)}, min=${sorted[0]}, max=${sorted[sorted.length - 1]}, pop_std=${round4(popStd)}, sample_std=${round4(sampleStd)} (Assumptions: exact input values; both population ÷N and sample ÷(N-1) spread reported)`,
        });
      }
    }

    const combM =
      text.match(/\b(?:C\s*\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)|(-?\d+)\s+choose\s+(-?\d+))/i) ||
      text.match(/\bcombinations?\s+(?:of\s+)?(-?\d+)\s+(?:choose|take)\s+(-?\d+)/i);
    if (combM) {
      const n = Number(combM[1] ?? combM[3]);
      const k = Number(combM[2] ?? combM[4]);
      if (!Number.isInteger(n) || !Number.isInteger(k) || n < 0 || k < 0 || k > n) {
        notes.push({ tool: 'Combinatorics', result: `Domain error: C(${n}, ${k}) requires integers with 0 ≤ k ≤ n.` });
      } else {
        const kEff = Math.min(k, n - k);
        let res = 1;
        for (let i = 1; i <= kEff; i++) res = (res * (n - kEff + i)) / i;
        notes.push({ tool: 'Combinatorics', result: `C(${n}, ${k}) = ${Math.round(res)} (Assumptions: unordered combinations without replacement)` });
      }
    }

    const permM =
      text.match(/\bP\s*\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)/) ||
      text.match(/\bpermutations?\s+(?:of\s+)?(-?\d+)\s+(?:take|choose|pick)\s+(-?\d+)/i);
    if (permM) {
      const n = Number(permM[1]);
      const k = Number(permM[2]);
      if (!Number.isInteger(n) || !Number.isInteger(k) || n < 0 || k < 0 || k > n) {
        notes.push({ tool: 'Combinatorics', result: `Domain error: P(${n}, ${k}) requires integers with 0 ≤ k ≤ n.` });
      } else {
        let res = 1;
        for (let i = 0; i < k; i++) res *= (n - i);
        notes.push({ tool: 'Combinatorics', result: `P(${n}, ${k}) = ${res} (Assumptions: ordered permutations without replacement)` });
      }
    }

    const circleM = text.match(/\bcircle\b[\s\S]{0,40}?\b(radius|diameter)\s*(?:=|of|is)?\s*(-?\d+(?:\.\d+)?)/i);
    if (circleM) {
      const val = Number(circleM[2]);
      if (val <= 0) {
        notes.push({ tool: 'Geometry', result: 'Domain error: circle radius/diameter must be positive.' });
      } else {
        const r = circleM[1].toLowerCase() === 'diameter' ? val / 2 : val;
        const round4 = (n) => Math.round(n * 1e4) / 1e4;
        notes.push({
          tool: 'Geometry',
          result: `Circle (radius=${r}): area=${round4(Math.PI * r * r)}, circumference=${round4(2 * Math.PI * r)} (Assumptions: Euclidean plane geometry)`,
        });
      }
    }

    const rightTriM = text.match(/\bright\s+triangle\b[\s\S]{0,40}?(?:legs|sides)\s*(?:of|are|=)?\s*(\d+(?:\.\d+)?)\s*(?:and|,)\s*(\d+(?:\.\d+)?)/i);
    if (rightTriM) {
      const a = Number(rightTriM[1]);
      const b = Number(rightTriM[2]);
      const round4 = (n) => Math.round(n * 1e4) / 1e4;
      notes.push({
        tool: 'Geometry',
        result: `Right triangle (legs ${a}, ${b}): hypotenuse=${round4(Math.hypot(a, b))}, area=${round4(0.5 * a * b)} (Assumptions: Euclidean right triangle; given sides are the two perpendicular legs)`,
      });
    }

    const sphereM = text.match(/\bsphere\b[\s\S]{0,40}?\b(radius|diameter)\s*(?:=|of|is)?\s*(-?\d+(?:\.\d+)?)/i);
    if (sphereM) {
      const val = Number(sphereM[2]);
      if (val <= 0) {
        notes.push({ tool: 'Geometry', result: 'Domain error: sphere radius/diameter must be positive.' });
      } else {
        const r = sphereM[1].toLowerCase() === 'diameter' ? val / 2 : val;
        const round4 = (n) => Math.round(n * 1e4) / 1e4;
        notes.push({
          tool: 'Geometry',
          result: `Sphere (radius=${r}): volume=${round4((4 / 3) * Math.PI * r * r * r)}, surface_area=${round4(4 * Math.PI * r * r)} (Assumptions: Euclidean 3D geometry)`,
        });
      }
    }

    // 7. Full Math Expression Evaluator (only if not already solved as an equation)
    if (!eqRes) {
      const mathHits = extractMathExpressions(text, { includeDomainErrors: true });
      for (const mh of mathHits.slice(0, 2)) {
        if (mh.domainError) {
          notes.push({ tool: 'Math Domain Check', result: `${mh.expr} → ${mh.error}` });
        } else {
          notes.push({ tool: 'Calculator', result: `${mh.expr} = ${mh.value}` });
        }
      }
    }

    return notes;
  }

  // -------------------- In-Chat Learning, Session Memory & Rolling Summary --------------------
  if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined' && window.PrismBotMemory?.init) {
    window.PrismBotMemory.init().catch(() => {});
  }

  function loadLearnedFacts() {
    if (typeof window !== 'undefined' && window.PrismBotMemory) {
      return window.PrismBotMemory.getMemoryTexts();
    }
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
    if (typeof window !== 'undefined' && window.PrismBotMemory) {
      window.PrismBotMemory.addMemory(clean);
      return;
    }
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
    if (typeof window !== 'undefined' && window.PrismBotMemory) {
      return window.PrismBotMemory.deleteMemoryByIndex(index);
    }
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
    if (typeof window !== 'undefined' && window.PrismBotMemory) {
      return window.PrismBotMemory.clearMemories();
    }
    try {
      localStorage.removeItem(LEARNED_STORAGE_KEY);
    } catch {
      // ignore
    }
    return [];
  }

  function extractSessionFacts(history = []) {
    const facts = [];
    const pushFact = (f, supersedePrefix = '') => {
      const clean = f.trim();
      if (!clean) return;
      if (supersedePrefix) {
        const lp = supersedePrefix.toLowerCase();
        for (let i = facts.length - 1; i >= 0; i--) {
          if (facts[i].toLowerCase().startsWith(lp)) facts.splice(i, 1);
        }
      }
      if (!facts.some((x) => x.toLowerCase() === clean.toLowerCase())) {
        facts.push(clean);
      }
    };

    for (const m of history) {
      if (!m || m.role !== 'user') continue;
      const t = String(m.text || '').trim();
      if (!t || t.length > 260) continue;

      const nameM = t.match(/\b(?:my name is|i'm called|call me)\s+([A-Z][a-zA-Z'-]{1,28}(?:\s+[A-Z][a-zA-Z'-]{1,28})?)/i);
      if (nameM && !/^(what|who|how|why|when)\b/i.test(nameM[1])) {
        pushFact(`User's name is ${nameM[1].trim()}`, "User's name is ");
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
        pushFact(`Current project: ${projM[1].trim()}`, 'Current project: ');
      }
    }
    return facts;
  }

  function updateRollingSummary(chat) {
    if (typeof window !== 'undefined' && window.PrismBotContext) {
      return window.PrismBotContext.updateIncrementalSummary(chat).summary;
    }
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
    if (typeof window !== 'undefined' && window.PrismBotMemory) {
      const extraCandidates = [
        ...sessionFacts,
        ...(prefs?.rawRules || []),
        ...(Array.isArray(dotMemory) ? dotMemory.map((m) => m.text) : []),
      ];
      return window.PrismBotMemory
        .retrieveRelevant(userText, { extraCandidates, topK: 5, maxChars: 600, minScore: 0.18 })
        .map((m) => m.text);
    }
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

  const decodedAttachments = new WeakMap();

  function readAttachmentText(attachment) {
    if (typeof attachment.text === 'string' && attachment.text) return attachment.text;
    if (!attachment.dataBase64) return '';
    const cached = decodedAttachments.get(attachment);
    if (cached?.base64 === attachment.dataBase64) return cached.text;
    const text = decodeBase64Utf8(attachment.dataBase64);
    decodedAttachments.set(attachment, { base64: attachment.dataBase64, text });
    return text;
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

  function parseCsvRecords(text, delim = ',', { maxRows = 2000, signal = null } = {}) {
    const src = String(text || '');
    const records = [];
    let row = [];
    let cur = '';
    let inQuotes = false;
    let truncated = false;
    let cancelled = false;

    const pushRow = () => {
      row.push(cur.trim());
      cur = '';
      if (row.length === 1 && row[0] === '') {
        row = [];
        return false;
      }
      records.push(row);
      row = [];
      return true;
    };

    for (let i = 0; i < src.length; i++) {
      if (signal?.aborted) {
        cancelled = true;
        break;
      }
      const ch = src[i];
      if (ch === '"') {
        if (inQuotes && src[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delim && !inQuotes) {
        row.push(cur.trim());
        cur = '';
      } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
        if (ch === '\r' && src[i + 1] === '\n') i++;
        pushRow();
        if (records.length - 1 >= maxRows && i < src.length - 1) {
          // Check if remaining content is non-empty
          if (src.slice(i + 1).trim().length > 0) {
            truncated = true;
            break;
          }
        }
      } else {
        cur += ch;
      }
    }

    if (!cancelled && !truncated && (cur.length > 0 || row.length > 0)) {
      pushRow();
    }

    if (records.length === 0) {
      return { headers: [], rows: [], truncated: false, cancelled };
    }
    const headers = records[0];
    let rows = records.slice(1);
    if (rows.length > maxRows) {
      rows = rows.slice(0, maxRows);
      truncated = true;
    }
    return { headers, rows, truncated, cancelled };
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

  function analyzeCsvFile(name, text, userText, logThought, opts = {}) {
    const delim = name.endsWith('.tsv') ? '\t' : ',';
    const maxRows = Number(opts.maxRows) > 0 ? Number(opts.maxRows) : 2000;
    const parsedCsv = parseCsvRecords(text, delim, { maxRows, signal: opts.signal || null });
    if (parsedCsv.cancelled) return '';
    const { headers, rows, truncated } = parsedCsv;
    if (headers.length === 0) return `📊 **${name}** is empty.`;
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
    const partialBanner = truncated
      ? `⚠️ **Partial-file analysis:** inspected first ${rows.length} data row(s) (limit ${maxRows}) of a larger dataset.`
      : '';

    if (intent.isChart) {
      const rep = recommendChartsForDataset(name, profile, userText, intent, logThought);
      return partialBanner ? `${partialBanner}\n\n${rep}` : rep;
    }

    if (intent.isInsights) {
      const rep = buildTabularInsightsReport(name, profile, logThought);
      return partialBanner ? `${partialBanner}\n\n${rep}` : rep;
    }

    if (intent.isDataQA) {
      const qaAnswer = answerTabularQuestion(name, profile, headers, rows, userText);
      if (qaAnswer) return partialBanner ? `${partialBanner}\n\n${qaAnswer}` : qaAnswer;
    }

    const qTokens = tokenizeKeywords(userText);
    const indexedRows = rows.map((r, idx) => ({ rowNum: idx + 1, cells: r }));
    const matchedRows = qTokens.length
      ? indexedRows.filter((ir) => scoreOverlap(qTokens, ir.cells.join(' ')) > 0).slice(0, 6)
      : [];

    // Check for targeted top-N query
    let targetedInsight = '';
    const topM = userText.toLowerCase().match(/\btop\s+(\d{1,2})\s+(?:by\s+)?([a-z0-9_ -]+)/i);
    if (topM) {
      const n = Math.min(10, Number(topM[1]));
      const targetCol = headers.findIndex((h) => h.toLowerCase().includes(topM[2].trim()));
      if (targetCol >= 0) {
        const sortedRows = [...indexedRows]
          .filter((ir) => parseNumericValue(ir.cells[targetCol]) !== null)
          .sort((a, b) => parseNumericValue(b.cells[targetCol]) - parseNumericValue(a.cells[targetCol]))
          .slice(0, n);
        if (sortedRows.length > 0) {
          targetedInsight =
            `**Top ${sortedRows.length} by ${headers[targetCol]}:**\n` +
            sortedRows.map((ir, i) => `${i + 1}. [Row ${ir.rowNum}] ${headers.map((h, idx) => `${h}: \`${ir.cells[idx] ?? ''}\``).join(' · ')}`).join('\n');
        }
      }
    }

    const displayItems = matchedRows.length ? matchedRows : indexedRows.slice(0, 5);
    const previewRows = displayItems.map(
      (ir) => `| Row ${ir.rowNum} | ` + headers.map((_, idx) => (ir.cells[idx] ?? '').replace(/\r?\n/g, ' ').replace(/\|/g, '\\|')).join(' | ') + ' |'
    );
    const table =
      '| Row | ' + headers.map((h) => h || 'Col').join(' | ') + ' |\n' +
      '| --- | ' + headers.map(() => '---').join(' | ') + ' |\n' +
      previewRows.join('\n');

    const parts = [
      `### 📊 ${name} (${rows.length}${truncated ? '+' : ''} rows × ${headers.length} columns)`,
      `**Schema:** ${profile.columns.map((c) => `\`${c.name}\` (*${c.type}*, ${c.nonEmpty} non-blank, ${c.missing} blank)`).join(' · ')}`,
    ];
    if (partialBanner) parts.unshift(partialBanner);
    if (targetedInsight) parts.push(targetedInsight);
    parts.push(matchedRows.length ? `**Matching Rows (${matchedRows.length}):**\n${table}` : `**Preview:**\n${table}`);
    if (profile.numericCols.length > 0) {
      parts.push(
        `**Numeric Column Stats:**\n` +
          profile.numericCols
            .slice(0, 6)
            .map((c) => `- **${c.name}**: sum=${c.stats.sum}, avg=${c.stats.mean}, median=${c.stats.median}, min=${c.stats.min}, max=${c.stats.max} (${c.nonEmpty} non-blank, ${c.missing} blank)`)
            .join('\n')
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
    const src = String(text || '');
    const pageMarkers = [...src.matchAll(/\/Type\s*\/Page\b/g)].map((m) => m.index);
    const pageCount = pageMarkers.length;
    const findPageForOffset = (idx) => {
      if (pageMarkers.length === 0) return 1;
      let page = 1;
      for (let i = 0; i < pageMarkers.length; i++) {
        if (idx >= pageMarkers[i]) page = i + 1;
      }
      return page;
    };

    const runs = [];
    for (const m of src.matchAll(/\(([^()\\]{2,180})\)\s*Tj/g)) {
      const s = m[1].trim();
      if (/[a-zA-Z0-9]{2,}/.test(s)) runs.push({ page: findPageForOffset(m.index), text: s });
    }
    for (const m of src.matchAll(/\[([^\]]{2,360})\]\s*TJ/g)) {
      const inner = [...m[1].matchAll(/\(([^()\\]{1,120})\)/g)].map((p) => p[1]).join('');
      if (/[a-zA-Z0-9]{2,}/.test(inner)) runs.push({ page: findPageForOffset(m.index), text: inner.trim() });
    }

    let out = `### 📕 ${name} (PDF${pageCount ? `, ~${pageCount} page(s)` : ''})`;
    if (runs.length > 0) {
      const byPage = new Map();
      for (const r of runs.slice(0, 40)) {
        if (!byPage.has(r.page)) byPage.set(r.page, []);
        byPage.get(r.page).push(r.text);
      }
      const formatted = [...byPage.entries()]
        .map(([p, arr]) => `[Page ${p}] ${arr.join(' ')}`)
        .join('\n')
        .slice(0, 1200);
      out += `\n\n**Extracted Text (On-Device):**\n> ${formatted}`;
    } else {
      out +=
        '\n\n**Unsupported / Scanned PDF (On-Device):** No extractable text operators found — this PDF appears to use scanned images or compressed binary streams. Copy-paste the text or attach a `.txt`/`.md`/`.csv` export for local analysis.';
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
    const matchedLines = qTokens.length
      ? lines
          .map((l, idx) => ({ num: idx + 1, text: l.trim(), sc: scoreOverlap(qTokens, l) }))
          .filter((x) => x.text && x.sc > 0)
          .sort((a, b) => b.sc - a.sc)
          .slice(0, 4)
      : [];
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
    if (matchedLines.length > 0) {
      parts.push(`**Matched Lines:**\n` + matchedLines.map((ml) => `- **L${ml.num}:** ${ml.text.slice(0, 220)}`).join('\n'));
    }
    parts.push(`**Key Excerpt:**\n> ${(ranked.length ? ranked.join(' ') : text.slice(0, 600)).slice(0, 900)}`);
    return parts.join('\n\n');
  }

  async function inspectAttachments(history, userText, logThought, opts = {}) {
    let atts = [];
    let messageId;
    for (let i = history.length - 1; i >= 0; i--) {
      const m = history[i];
      if (m.role === 'user' && Array.isArray(m.attachments) && m.attachments.length > 0) {
        if (i === history.length - 1 || /\b(file|attachment|document|csv|json|code|script|pdf|image|photo|it|that)\b/i.test(userText)) {
          atts = m.attachments;
          messageId = m.id ?? i;
        }
        break;
      }
    }
    if (atts.length === 0) return [];

    const reports = [];
    for (const [index, att] of atts.entries()) {
      if (opts.signal?.aborted) break;
      if (!att) continue;
      const name = att.name || 'file';
      const lowerName = name.toLowerCase();

      if (att.mimeType?.startsWith('image/')) {
        reports.push(await analyzeImageMeta(att));
        continue;
      }
      if (!att.dataBase64 && !att.text) {
        reports.push(`📎 **${name}** (attached earlier in conversation; re-attach to inspect full contents).`);
        continue;
      }

      let decoded = '';
      try {
        decoded = readAttachmentText(att);
      } catch {
        reports.push(`📎 **${name}** (${att.mimeType || 'binary'})`);
        continue;
      }

      const indexText = (text) => opts.indexText?.(att, text, att.id || messageId + ':' + index);
      if (lowerName.endsWith('.pdf') || lowerName.endsWith('.docx') || lowerName.endsWith('.xlsx') ||
          att.mimeType === 'application/pdf' ||
          /wordprocessingml|spreadsheetml/i.test(att.mimeType || '')) {
        let serverParsed = null;
        if (opts.allowServerParse === true) {
          try {
            const pResp = await fetch('/api/prismbot/parse-file', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name, mimeType: att.mimeType || '', dataBase64: att.dataBase64 }),
              signal: opts.signal,
            });
            if (pResp.ok) serverParsed = await pResp.json();
          } catch {}
        }

        if (serverParsed?.ok && serverParsed.text) {
          indexText(serverParsed.text);
          const pagesNote = serverParsed.meta?.pages ? `, ~${serverParsed.meta.pages} page(s)` : '';
          const excerpt = chunkAndRetrieveText(serverParsed.text, userText, 4200);
          reports.push(`### 📄 ${name} (${serverParsed.meta?.chars || serverParsed.text.length} chars${pagesNote})\n\n**Extracted & Retrieved Content:**\n${excerpt}`);
        } else if (lowerName.endsWith('.pdf') || att.mimeType === 'application/pdf') {
          reports.push(analyzePdfFile(name, decoded));
        } else {
          reports.push(`📎 **${name}** (${att.mimeType || 'office document'}) — on-device parsing for this binary format is unavailable.`);
        }
        continue;
      }
      indexText(decoded);
      if (lowerName.endsWith('.csv') || lowerName.endsWith('.tsv')) {
        const csvReport = analyzeCsvFile(name, decoded, userText, logThought, {
          signal: opts.signal,
          maxRows: opts.maxCsvRows,
        });
        if (csvReport) reports.push(csvReport);
      } else if (lowerName.endsWith('.json') || att.mimeType === 'application/json') {
        reports.push(analyzeJsonFile(name, decoded, userText, logThought));
      } else if (/\.(js|ts|jsx|tsx|py|html|css|java|cpp|c|go|rs|sh|ps1|sql)$/i.test(lowerName)) {
        let rep = analyzeCodeFile(name, decoded, userText);
        if (decoded.length > 2500) {
          rep += `\n\n⚠️ **Partial-file excerpts (Retrieved):**\n${chunkAndRetrieveText(decoded, userText, 3200)}`;
        }
        reports.push(rep);
      } else {
        let rep = analyzeTextOrLogFile(name, decoded, userText);
        if (decoded.length > 2500) {
          rep += `\n\n⚠️ **Partial-file excerpts (Retrieved):**\n${chunkAndRetrieveText(decoded, userText, 3200)}`;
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

    const emitImmediateText = (replyText) => {
      if (signal?.aborted) {
        runtime.markThinkingDone(assistantMsg);
        return;
      }
      assistantMsg.prismbotBrain = 'builtin';
      assistantMsg.prismbotModel = 'PrismBot 2.0 (Tools)';
      runtime.markThinkingDone(assistantMsg);
      assistantMsg.text = replyText;
      runtime.updateStreamingMessageDOM(assistantMsg);
    };

    logThought(`1. PrismBot 2.0 analyzing request${internetEnabled ? ' (Internet enabled)' : ''}...`);

    // 1. Explicit Memory & History Commands
    const learnMatch = userText.match(/^(?:remember|learn)\s+(?:that\s+)?(.{4,260})$/i);
    if (learnMatch) {
      const fact = learnMatch[1].trim();
      saveLearnedFact(fact);
      logThought(`2. Saved new training fact: "${fact}"`);
      emitImmediateText(
        `Got it — I've learned that:\n> **${fact}**\n\nI will remember and apply this in future conversations.`
      );
      return;
    }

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
      emitImmediateText(
        removed.length > 0
          ? `Forgot ${removed.length} memory item(s):\n${removed.map((r) => `- ~~${r}~~`).join('\n')}`
          : `I didn't find any saved memory matching **"${forgetMatch[1].trim()}"**.`
      );
      return;
    }

    const sessionFacts = extractSessionFacts(history);

    if (/^(?:what\s+(?:is\s+my\s+name|do\s+you\s+(?:remember|know\s+about\s+me))|show\s+memory)\b/i.test(userText)) {
      const learned = loadLearnedFacts();
      const dotMem = Array.isArray(runtime.dotMemory) ? runtime.dotMemory.map((m) => m.text).filter(Boolean) : [];
      const all = [...sessionFacts, ...learned, ...dotMem];
      if (/what\s+is\s+my\s+name/i.test(userText)) {
        const nameFact = all.find((f) => /name is/i.test(f));
        emitImmediateText(
          nameFact
            ? `From our conversation: **${nameFact.replace(/^User's name is\s+/i, 'Your name is ')}**.`
            : "I don't know your name yet — tell me (`my name is ...` or `remember that my name is ...`) and I'll remember it!"
        );
        return;
      }
      emitImmediateText(
        all.length > 0
          ? `### 🧠 What I Remember\n\n${all.slice(0, 12).map((f) => `- ${f}`).join('\n')}`
          : 'No saved memories yet. Say `remember that ...` anytime to teach me!'
      );
      return;
    }

    if (/\bwhat\s+did\s+i\s+(?:just\s+)?ask\b/i.test(userText)) {
      const prevUser = [...history].reverse().find((m) => m.role === 'user' && m.text !== userText)?.text || '';
      emitImmediateText(prevUser ? `Your previous message was:\n> ${prevUser}` : 'This is your first message in this conversation.');
      return;
    }

    // 2. Deterministic Grounding: Memory, Math/Tools, Utilities, File Intelligence & Optional Live Web Search
    const matchedMemory = findMatchingMemory(userText, prefs, runtime.dotMemory || [], sessionFacts);
    if (matchedMemory.length > 0) {
      logThought(`2. Retrieved ${matchedMemory.length} matching memory/rule(s).`);
    }

    const localTools = runLocalTools(userText, history);
    localTools.forEach((t) => logThought(`• Tool [${t.tool}] → ${t.result}`));

    const textUtilOut = tryTextUtility(userText);
    const ragApi = typeof window !== 'undefined' ? window.PrismBotRAG : null;
    const ragChatId = chat?.id || null;
    const attachmentReports = await inspectAttachments(history, userText, logThought, {
      signal,
      allowServerParse: Boolean(runtime.settings?.prismbotAllowServerParse === true),
      maxCsvRows: runtime.settings?.prismbotMaxCsvRows,
      indexText(attachment, text, id) {
        if (!ragChatId || signal?.aborted) return;
        ragApi?.indexDocument({
          id, chatId: ragChatId, title: attachment.name || 'Attached Document',
          text, sourceType: 'user_document',
        });
      },
    });
    if (signal?.aborted) {
      runtime.markThinkingDone(assistantMsg);
      return;
    }
    if (attachmentReports.length > 0) {
      logThought(`• Analyzed ${attachmentReports.length} attached file(s) locally.`);
    }

    const navIntent = detectNavigationIntent(userText);
    const datasetExemplars = retrieveDatasetExemplars(userText, 2);

    const priorHistory = lastUserMsg ? history.filter((m) => m !== lastUserMsg) : history;
    const routerApi = typeof window !== 'undefined' ? window.PrismBotRouter : null;
    const route = routerApi
      ? routerApi.routeTask({
          userText,
          history: priorHistory,
          attachments: lastUserMsg?.attachments || [],
          localTools,
          textUtilOut,
          attachmentReports,
          internetEnabled,
        })
      : {
          intent: attachmentReports.length > 0 ? 'document_analysis' : 'general',
          complexity: 'medium',
          strategy: 'neural_fast',
          skipModel: false,
          taskTier: detectTaskTier(userText, attachmentReports),
          modelTaskType: 'general',
          needsWebSearch: internetEnabled,
          contextInherited: false,
          suggestedTemperature: 0.6,
        };
    assistantMsg.prismbotRoute = route;
    logThought(
      `• Router: intent=${route.intent} (${route.complexity}${route.contextInherited ? ', context-inherited' : ''}) → ${route.strategy}`
    );

    let webData = null;
    let navBlockedNotice = '';
    if (internetEnabled && (navIntent.explicitNav || route.needsWebSearch)) {
      logThought(navIntent.url ? `3. Navigating to ${navIntent.url}...` : '3. Searching the live web with conversation context...');
      webData = await runWebNavigation(userText, signal, history);
      if (signal?.aborted) {
        runtime.markThinkingDone(assistantMsg);
        return;
      }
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

    const contextApi = typeof window !== 'undefined' ? window.PrismBotContext : null;
    const contextBundle = contextApi
      ? contextApi.assembleConversationContext(chat, userText, { route })
      : null;
    if (contextBundle) {
      assistantMsg.prismbotContext = {
        intentShifted: contextBundle.intentShifted,
        resolved: contextBundle.resolvedUserText !== userText,
        activeInstructions: contextBundle.activeInstructions.length,
        isCorrection: Boolean(contextBundle.latestCorrection?.isCorrection),
      };
      if (contextBundle.processedDelta > 0) {
        logThought(`• Context: incrementally summarized ${contextBundle.processedDelta} older message(s).`);
      }
      if (contextBundle.activeInstructions.length > 0) {
        logThought(`• Context: retaining ${contextBundle.activeInstructions.length} active user instruction(s).`);
      }
    } else {
      updateRollingSummary(chat);
    }

    // 3. Prioritize Genuine Language Model Inference (unless deterministic tool already satisfied the request)
    if (!navBlockedNotice && (!route.skipModel || Boolean(runtime.webLlmEngine))) {
      const taskTier = route.taskTier || detectTaskTier(userText, attachmentReports);
      const reasoningApi = typeof window !== 'undefined' ? window.PrismBotReasoning : null;
      const reasoningPlan = reasoningApi
        ? reasoningApi.planReasoning({
            userText,
            route,
            mode: runtime.settings?.prismbotThinkingMode || 'balanced',
          })
        : null;
      if (reasoningPlan) {
        assistantMsg.prismbotReasoning = reasoningPlan;
        logThought(
          `• Reasoning: mode=${reasoningPlan.budget.mode} (effective=${reasoningPlan.budget.effectiveMode}, maxTurns=${reasoningPlan.budget.maxTurns}, verify=${reasoningPlan.budget.verify})`
        );
      }

      let ragResult = null;
      if (ragApi) {
        const webChunks =
          internetEnabled && webData
            ? [
                ...(webData.pageExcerpt
                  ? [{ docId: 'web_page', title: webData.pageTitle || 'Visited Page', url: webData.visitedUrl || webData.pageUrl || '', text: webData.pageExcerpt }]
                  : []),
                ...(webData.results || []).slice(0, 3).map((r, i) => ({
                  docId: `web_res_${i}`,
                  title: r.title || r.url,
                  url: r.url || '',
                  text: r.snippet || '',
                })),
              ]
            : [];
        ragResult = ragApi.retrieve(contextBundle?.resolvedUserText || userText, {
          topK: 4,
          maxChars: 1400,
          includeWebChunks: webChunks,
          chatId: ragChatId,
        });
        assistantMsg.prismbotRag = {
          chunkCount: ragResult.chunks.length,
          confidence: ragResult.confidence,
          conflictCount: ragResult.conflicts.length,
          sources: ragResult.sources,
        };
        if (ragResult.chunks.length > 0) {
          logThought(
            `• RAG: retrieved ${ragResult.chunks.length} chunk(s) (confidence=${ragResult.confidence}${ragResult.conflicts.length ? `, conflicts=${ragResult.conflicts.length}` : ''}).`
          );
        }
      }

      const groundedSystemPrompt = buildGroundedSystemPrompt(
        runtime,
        prefs,
        matchedMemory,
        localTools,
        attachmentReports,
        webData,
        contextBundle?.rollingSummary ?? (chat.prismbotSummary || ''),
        internetEnabled,
        sessionFacts,
        datasetExemplars,
        reasoningPlan,
        contextBundle,
        ragResult
      );

      if (
        runtime.webLlmEngine ||
        (runtime.settings && (runtime.settings.prismbotWebGpu === true || runtime.settings.prismbotBrowserWasm === true))
      ) {
        const localRes = await streamDesktopWebGpu({
          chat,
          assistantMsg,
          signal,
          runtime,
          systemPrompt: groundedSystemPrompt,
          logThought,
          internetEnabled,
          taskTier,
          route,
          reasoningPlan,
          localTools,
          webData,
          attachmentReports,
          contextBundle,
        });
        if (localRes?.aborted || signal?.aborted) {
          runtime.markThinkingDone(assistantMsg);
          return;
        }
        if (localRes?.ok) {
          runtime.markThinkingDone(assistantMsg);
          return;
        }
      }

    }

    // 4. Verified Deterministic Tool / File / Web Outputs (no scripted templates or fake streaming)
    const sections = [];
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

    if (sections.length === 0 && sessionFacts.length > 0 && /\b(my name is|i am|i'm|i prefer|i use|working on)\b/i.test(userText)) {
      sections.push(`Got it — noted for our conversation:\n${sessionFacts.slice(-2).map((f) => `- ${f}`).join('\n')}`);
    }

    if (sections.length === 0) {
      sections.push('No browser language model is active. Enable a local model in Settings for open-ended questions. Calculations and file analysis are available now.');
    }

    emitImmediateText(sections.join('\n\n'));
  }

  // -------------------- Browser inference --------------------
  function getInferenceApi() {
    if (typeof window !== 'undefined' && window.PrismBotInference) {
      return window.PrismBotInference;
    }
    if (typeof require === 'function') {
      try {
        return require('./prismbot-inference.js');
      } catch {}
    }
    return null;
  }

  function getDesktopWebGpuStatus() {
    const inferenceApi = getInferenceApi();
    if (inferenceApi && typeof inferenceApi.getStatus === 'function') {
      return inferenceApi.getStatus();
    }
    return {
      loading: false,
      loaded: false,
      progress: 0,
      text: '',
      modelId: '',
      backend: '',
    };
  }

  async function unloadDesktopWebGpu() {
    const inferenceApi = getInferenceApi();
    if (inferenceApi && typeof inferenceApi.unload === 'function') {
      await inferenceApi.unload();
    }
  }

  function isDesktopWebGpuEligible() {
    if (typeof navigator === 'undefined') return false;
    return Boolean(navigator.gpu);
  }

  function isLocalInferenceEligible() {
    return isDesktopWebGpuEligible() || typeof WebAssembly === 'object';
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
    return datasetPack.length;
  }

  function getDatasetPackCount() {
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
        const lowerPending = pending.toLowerCase();
        if (inThink) {
          if (!'</think>'.startsWith(lowerPending)) {
            onThought(pending);
          }
        } else if (!'<think>'.startsWith(lowerPending) && !'</think>'.startsWith(lowerPending)) {
          onText(pending);
        }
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
    datasetExemplars = [],
    reasoningPlan = null,
    contextBundle = null,
    ragResult = null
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
      parts.push(
        'Local Tool Results (verified — explain clearly without changing any verified numerical values, and separate assumptions from computed quantities):\n' +
          localTools.map((t) => `- ${t.tool}: ${t.result}`).join('\n')
      );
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
    const toolsApi = typeof window !== 'undefined' ? window.PrismBotTools : null;
    if (toolsApi && typeof toolsApi.buildToolPromptSpec === 'function') {
      parts.push(toolsApi.buildToolPromptSpec(internetEnabled));
    } else {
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
    }
    if (contextBundle?.codingContext && (contextBundle.codingContext.language || contextBundle.codingContext.interfaces?.length || contextBundle.codingContext.constraints?.length)) {
      const cc = contextBundle.codingContext;
      const ccLines = [];
      if (cc.language) ccLines.push(`- Target language: ${cc.language}`);
      if (cc.interfaces?.length) ccLines.push(`- Preserve interfaces/signatures: ${cc.interfaces.join('; ')}`);
      if (cc.constraints?.length) ccLines.push(`- Constraints: ${cc.constraints.join('; ')}`);
      ccLines.push('- For debugging tasks, state root cause and minimal fix. Never claim to have executed generated code.');
      parts.push('Coding Context & Constraints:\n' + ccLines.join('\n'));
    }
    if (contextBundle?.activeInstructions?.length > 0) {
      parts.push(
        'Active User Instructions (Follow Strictly):\n' +
          contextBundle.activeInstructions.map((inst) => `- ${inst}`).join('\n')
      );
    }
    if (contextBundle?.corrections?.length > 0) {
      parts.push(
        'User Corrections (Honor Strictly):\n' +
          contextBundle.corrections.map((c) => `- ${c.raw}`).join('\n')
      );
    }
    if (contextBundle?.retrievedMessages?.length > 0) {
      parts.push(
        'Relevant Earlier Turns:\n' +
          contextBundle.retrievedMessages.map((m) => `- ${m.role}: ${m.text}`).join('\n')
      );
    }
    if (ragResult?.promptContext) {
      parts.push(ragResult.promptContext);
    }
    if (reasoningPlan?.promptGuidance) {
      parts.push(reasoningPlan.promptGuidance);
    }
    parts.push(
      'Response Style & Quality:\n' +
        '- Respond directly without filler preambles ("Certainly!", "Great question!", "To determine...").\n' +
        '- If the user specifies a strict output format (e.g., one word, one integer, JSON only, exact list), output ONLY that format with no extra prose.\n' +
        '- If the user corrects an earlier point, briefly acknowledge and give the corrected answer directly.\n' +
        '- Match requested creative tone and constraints without meta-commentary.'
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

  async function executeModelToolCall(rawOutput, internetEnabled, assistantMsg, signal, logThought, workflowState = null, chat = null) {
    const toolsApi = typeof window !== 'undefined' ? window.PrismBotTools : null;
    if (toolsApi) {
      const calls = toolsApi.parseToolCalls(rawOutput);
      if (!calls.length) return null;

      const latestCsvText = (() => {
        const msgs = chat?.messages || [];
        for (let i = msgs.length - 1; i >= 0; i--) {
          const atts = msgs[i]?.attachments || [];
          for (const att of atts) {
            if (!att || !(/\.csv$/i.test(att.name || '') || (att.mimeType || att.type) === 'text/csv')) continue;
            try {
              const text = readAttachmentText(att);
              if (text) return text;
            } catch {
              continue;
            }
          }
        }
        return '';
      })();

      const handlers = {
        calc: ({ expression }) => {
          const val = evaluateMathExpression(expression);
          return val !== null
            ? { ok: true, result: val, summary: `calc("${expression}") = ${val}` }
            : { ok: false, error: `Could not evaluate "${expression}".` };
        },
        solve: ({ equation }) => {
          const res = solveEquation(equation);
          return res
            ? { ok: true, result: res.solution, summary: `${res.solution} (${res.steps})` }
            : { ok: false, error: `Could not solve "${equation}".` };
        },
        convert: ({ value, from, to, query }) => {
          let res = null;
          if (value !== undefined && from && to) {
            res = convertSingleUnit(value, from, to);
          } else if (query) {
            const cm = query.match(/(-?\d+(?:\.\d+)?)\s*°?\s*([a-zA-Z/]+)\s+(?:to|in|into|as)\s+°?\s*([a-zA-Z/]+)/i);
            if (cm) res = convertSingleUnit(Number(cm[1]), cm[2], cm[3]);
          }
          return res
            ? { ok: true, result: res, summary: res }
            : { ok: false, error: `Unsupported conversion "${query || `${value} ${from} to ${to}`}".` };
        },
        data_analyze: (args) => {
          const csvSource = args.data || latestCsvText;
          return toolsApi.analyzeCsvData(csvSource, args);
        },
        save_memory: ({ fact }, ctx) => {
          if (ctx?.signal?.aborted || ctx?.isCancelled?.()) {
            return { ok: false, error: 'Cancelled' };
          }
          saveLearnedFact(fact);
          return { ok: true, result: fact, summary: `Saved "${fact}".` };
        },
        web_search: async ({ query }, ctx) => {
          const activeSignal = ctx?.signal || signal;
          const navData = await runWebNavigation(`search for ${query}`, activeSignal);
          if (ctx?.signal?.aborted || ctx?.isCancelled?.()) {
            return { ok: false, error: 'Cancelled' };
          }
          if (navData?.sources?.length > 0) {
            assistantMsg.sources = mergeSources(assistantMsg.sources, navData.sources);
          }
          const parts = [];
          if (navData?.results?.length > 0) {
            parts.push(
              'Results:\n' +
                navData.results.slice(0, 4).map((r, i) => `[${i + 1}] ${r.title} (${r.url}): ${r.snippet || ''}`).join('\n')
            );
          }
          return parts.length
            ? { ok: true, result: parts.join('\n\n'), summary: parts.join('\n\n') }
            : { ok: false, error: `No search results for "${query}".` };
        },
        open_url: async ({ url }, ctx) => {
          const activeSignal = ctx?.signal || signal;
          const navData = await runWebNavigation(`open ${url}`, activeSignal);
          if (ctx?.signal?.aborted || ctx?.isCancelled?.()) {
            return { ok: false, error: 'Cancelled' };
          }
          if (navData?.sources?.length > 0) {
            assistantMsg.sources = mergeSources(assistantMsg.sources, navData.sources);
          }
          const parts = [];
          const visited = navData?.visitedUrl || navData?.pageUrl || '';
          if (navData?.pageTitle || visited) parts.push(`Page: ${navData.pageTitle || ''} (${visited})`);
          if (navData?.pageExcerpt) parts.push(`Excerpt:\n${navData.pageExcerpt.slice(0, 2200)}`);
          return parts.length
            ? { ok: true, result: parts.join('\n\n'), summary: parts.join('\n\n') }
            : { ok: false, error: `No content loaded from "${url}".` };
        },
      };

      const wf = await toolsApi.executeToolWorkflow(calls, {
        handlers,
        internetEnabled,
        signal,
        maxCallsPerTurn: 3,
        maxTotalCalls: 6,
        workflowState,
        logThought,
      });
      if (wf.aborted || signal?.aborted) return null;
      return wf.observationText || null;
    }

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

  async function streamDesktopWebGpu({
    chat,
    assistantMsg,
    signal,
    runtime,
    systemPrompt,
    logThought,
    internetEnabled = false,
    taskTier = 'fast',
    route = null,
    reasoningPlan = null,
    localTools = [],
    webData = null,
    attachmentReports = [],
    contextBundle = null,
  }) {
    const injectedEngine = runtime.webLlmEngine || null;
    const inferenceApi = getInferenceApi();
    if (!injectedEngine && !inferenceApi && !isLocalInferenceEligible()) {
      return { ok: false, aborted: false };
    }

    const lastUserText = String((chat.messages || []).filter((m) => m && m.role === 'user').slice(-1)[0]?.text || '');
    const taskType = route?.modelTaskType || (/\b(code|debug|refactor|typescript|python|javascript|sql|implement|function)\b/i.test(lastUserText)
      ? 'coding'
      : (taskTier === 'strong' || /\b(prove|derive|reason|solve|math|logic|why|compare)\b/i.test(lastUserText) ? 'reasoning' : 'general'));

    const onlyWasmRequested = !injectedEngine && runtime.settings?.prismbotWebGpu !== true && runtime.settings?.prismbotBrowserWasm === true;
    const preferredModel = onlyWasmRequested
      ? (runtime.settings?.prismbotWasmModel || 'onnx-community/SmolLM2-360M-Instruct')
      : (runtime.settings?.prismbotWebGpuModel || 'auto');

    let candidates = [];
    if (injectedEngine) {
      candidates = [{ id: preferredModel !== 'auto' ? preferredModel : 'injected-webgpu', backend: 'webgpu' }];
    } else if (inferenceApi) {
      const caps = runtime.capabilities || (await inferenceApi.detectDeviceCapabilities());
      if (signal?.aborted) return { ok: false, aborted: true };
      const allowWasm = runtime.settings?.prismbotAllowWasm !== false;
      candidates = inferenceApi.buildFallbackChain(caps, {
        preferredModel,
        taskType,
        allowWasm: onlyWasmRequested ? true : allowWasm,
      });
      if (onlyWasmRequested) {
        candidates = candidates.filter((m) => m.backend === 'wasm');
      }
    }

    if (!injectedEngine && candidates.length === 0) {
      return { ok: false, aborted: false };
    }

    const turnMessagesBase = [{ role: 'system', content: systemPrompt }];
    const recentSource = Array.isArray(contextBundle?.recentMessages)
      ? contextBundle.recentMessages
      : (chat.messages || []).slice(-12);
    const priorMessages = [];
    // Bound earlier turns independently so a long paste cannot crowd out the current request.
    let remainingHistoryChars = 3200;
    const currentRequest = (chat.messages || []).findLast((message) => message?.role === 'user');
    for (const m of recentSource.slice().reverse()) {
      if (!m || m === currentRequest || m.id === assistantMsg.id) continue;
      const text = (m.text || '').trim();
      if (!text) continue;
      const excerpt = text.length > 1600 ? chunkAndRetrieveText(text, lastUserText, 1600) : text;
      if (excerpt.length > remainingHistoryChars) continue;
      remainingHistoryChars -= excerpt.length;
      priorMessages.unshift({ role: m.role === 'assistant' ? 'assistant' : 'user', content: excerpt });
    }
    turnMessagesBase.push(...priorMessages, { role: 'user', content: lastUserText });

    const reasoningApi = typeof window !== 'undefined' ? window.PrismBotReasoning : null;
    const toolsApi = typeof window !== 'undefined' ? window.PrismBotTools : null;
    const budgetTurns = Number(reasoningPlan?.budget?.maxTurns || 0);
    const maxTurns = budgetTurns > 0 ? budgetTurns : (injectedEngine ? 2 : 3);
    const maxTokens = reasoningPlan?.budget?.maxTokens || 1024;
    const temperature = runtime.settings?.temperature ?? route?.suggestedTemperature ?? 0.6;
    const webGpuCandidates = candidates.filter((c) => c.backend === 'webgpu');
    const wasmCandidates = candidates.filter((c) => c.backend === 'wasm');
    const verifyLocalAnswer = (answer) => reasoningApi.verifyAnswer({
      userText: lastUserText, answer, route, localTools, webData, attachmentReports,
      budget: reasoningPlan.budget, decomposition: reasoningPlan.decomposition,
    });
    const attemptList = injectedEngine
      ? candidates
      : [
          ...webGpuCandidates.slice(0, preferredModel === 'auto' ? 2 : 1),
          ...wasmCandidates.slice(0, 1),
        ];

    for (let attempt = 0; attempt < attemptList.length; attempt++) {
      if (signal?.aborted) return { ok: false, aborted: true };
      const candidate = attemptList[attempt];
      const targetModel = candidate.id;

      try {
        if (candidate.backend === 'webgpu') {
          let activeEngine = injectedEngine;
          if (!activeEngine) {
            logThought(`4. Starting adaptive WebGPU model (${targetModel})...`);
            let lastPct = -1;
            activeEngine = await inferenceApi.loadWebLlmEngine(targetModel, {
              loaders: runtime.inferenceLoaders,
              signal,
              onProgress: (st) => {
                const pct = Math.round(Number(st?.progress) || 0);
                if (pct !== lastPct && (pct % 10 === 0 || pct === 100)) {
                  lastPct = pct;
                  logThought(`   WebGPU model: ${st?.text || `${pct}%`}`);
                }
              },
            });
            if (signal?.aborted) return { ok: false, aborted: true };
            if (!activeEngine) throw new Error('WebGPU engine returned null');
          } else {
            logThought(`4. Running WebGPU model (${targetModel})...`);
          }

          assistantMsg.prismbotBrain = 'webgpu';
          assistantMsg.prismbotModel = targetModel;

          const turnMessages = turnMessagesBase.slice();
          const workflowState = { totalCalls: 0, resultsById: {}, lastResult: null };
          let verificationUsed = false;

          for (let turn = 0; turn < maxTurns; turn++) {
            let turnText = '';
            const chunks = await activeEngine.chat.completions.create({
              messages: turnMessages,
              temperature,
              max_tokens: maxTokens,
              stream: true,
            });

            let thoughtStarted = false;
            const parser = createThinkTagParser(
              (thoughtChunk) => {
                if (signal?.aborted) return;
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
                if (signal?.aborted) return;
                turnText += textChunk;
                if (!turnText.trimStart().startsWith('<tool')) {
                  if (!assistantMsg.text) runtime.markThinkingDone(assistantMsg);
                  assistantMsg.text = reasoningApi ? reasoningApi.sanitizePublicAnswer(turnText) : turnText;
                  runtime.updateStreamingMessageDOM(assistantMsg);
                }
              }
            );

            const onAbortStream = () => {
              if (typeof activeEngine.interruptGenerate === 'function') {
                try {
                  activeEngine.interruptGenerate();
                } catch {}
              }
            };
            if (signal && typeof signal.addEventListener === 'function') {
              signal.addEventListener('abort', onAbortStream, { once: true });
            }
            try {
              for await (const chunk of chunks) {
                if (signal?.aborted) break;
                const delta = chunk.choices?.[0]?.delta?.content || '';
                if (delta) parser.push(delta);
              }
            } finally {
              if (signal && typeof signal.removeEventListener === 'function') {
                signal.removeEventListener('abort', onAbortStream);
              }
            }
            parser.end();
            runtime.markThinkingDone(assistantMsg);
            if (signal?.aborted) {
              assistantMsg.text = reasoningApi ? reasoningApi.sanitizePublicAnswer(turnText) : turnText;
              runtime.updateStreamingMessageDOM(assistantMsg);
              return { ok: false, aborted: true };
            }

            const obs = turn < maxTurns - 1 ? await executeModelToolCall(turnText, internetEnabled, assistantMsg, signal, logThought, workflowState, chat) : null;
            if (signal?.aborted) return { ok: false, aborted: true };
            if (obs) {
              assistantMsg.text = '';
              runtime.updateStreamingMessageDOM(assistantMsg);
              turnMessages.push({ role: 'assistant', content: turnText });
              turnMessages.push({ role: 'user', content: `Tool observation:\n${obs}\n\nNow write your final answer.` });
              continue;
            }

            if (toolsApi?.detectFabricatedToolOutput(turnText)) {
              logThought('   Blocked fabricated <tool_result> output in model response.');
            }

            const sanitized = reasoningApi ? reasoningApi.sanitizePublicAnswer(turnText) : turnText;

            if (
              reasoningApi &&
              reasoningPlan?.budget?.verify &&
              !verificationUsed &&
              reasoningPlan.budget.maxVerificationPasses > 0 &&
              turn < maxTurns - 1
            ) {
              const verification = verifyLocalAnswer(sanitized);
              if (verification.needsRevision) {
                verificationUsed = true;
                logThought(`   Verifier flagged ${verification.issues.map((i) => i.code).join(', ')} — running 1 targeted revision...`);
                assistantMsg.text = '';
                runtime.updateStreamingMessageDOM(assistantMsg);
                turnMessages.push({ role: 'assistant', content: sanitized || turnText });
                turnMessages.push({ role: 'user', content: verification.revisionPrompt });
                continue;
              }
            }

            assistantMsg.text = sanitized;
            runtime.updateStreamingMessageDOM(assistantMsg);
            break;
          }

          if (signal?.aborted) return { ok: false, aborted: true };
          return { ok: Boolean(assistantMsg.text.trim()), aborted: false };
        }

        if (candidate.backend === 'wasm') {
          logThought(`4. Starting browser ONNX/WASM model (${targetModel})...`);
          const pipe = await inferenceApi.loadTransformersPipeline(targetModel, {
            dtype: candidate.dtype || 'q4',
            device: 'wasm',
            loaders: runtime.inferenceLoaders,
            signal,
          });
          if (signal?.aborted) return { ok: false, aborted: true };
          if (!pipe) throw new Error('ONNX pipeline returned null');

          assistantMsg.prismbotBrain = 'wasm';
          assistantMsg.prismbotModel = targetModel;
          runtime.markThinkingDone(assistantMsg);

          const turnMessages = turnMessagesBase.slice();
          const workflowState = { totalCalls: 0, resultsById: {}, lastResult: null };
          let verificationUsed = false;
          for (let turn = 0; turn < maxTurns; turn++) {
            const out = await pipe(turnMessages, {
              max_new_tokens: Math.min(maxTokens, 384),
              temperature,
            });
            if (signal?.aborted) return { ok: false, aborted: true };
            const generated = out?.[0]?.generated_text;
            const rawReply = Array.isArray(generated) ? generated[generated.length - 1]?.content || '' : String(generated || '');
            const cleanReply = (reasoningApi ? reasoningApi.sanitizePublicAnswer(rawReply) : rawReply).trim();
            if (turn < maxTurns - 1) {
              const observation = await executeModelToolCall(rawReply, internetEnabled, assistantMsg, signal, logThought, workflowState, chat);
              if (signal?.aborted) return { ok: false, aborted: true };
              if (observation) {
                turnMessages.push({ role: 'assistant', content: rawReply });
                turnMessages.push({ role: 'user', content: 'Tool observation:\n' + observation + '\n\nNow write your final answer.' });
                continue;
              }
              if (reasoningApi && reasoningPlan?.budget?.verify && !verificationUsed && reasoningPlan.budget.maxVerificationPasses > 0) {
                const verification = verifyLocalAnswer(cleanReply);
                if (verification.needsRevision) {
                  verificationUsed = true;
                  turnMessages.push({ role: 'assistant', content: cleanReply || rawReply });
                  turnMessages.push({ role: 'user', content: verification.revisionPrompt });
                  continue;
                }
              }
            }
            if (!cleanReply) throw new Error('Empty ONNX model output');
            assistantMsg.text = cleanReply;
            runtime.updateStreamingMessageDOM(assistantMsg);
            return { ok: true, aborted: false };
          }
        }
      } catch (err) {
        if (signal?.aborted) {
          return { ok: false, aborted: true };
        }
        logThought(`   Local model ${targetModel} (${candidate.backend}) unavailable (${err?.message || err}), trying fallback...`);
      }
    }
    return { ok: false, aborted: Boolean(signal?.aborted) };
  }

  window.PrismBot = {
    runChatStream,
    runLocalTools,
    runWebNavigation,
    buildContextualSearchQuery,
    evaluateMathExpression,
    isDesktopWebGpuEligible,
    isLocalInferenceEligible,
    getLearnedFacts: loadLearnedFacts,
    addLearnedFact: saveLearnedFact,
    deleteLearnedFact,
    clearLearnedFacts,
    getMemories: (opts) =>
      typeof window !== 'undefined' && window.PrismBotMemory
        ? window.PrismBotMemory.listMemories(opts)
        : loadLearnedFacts().map((t, i) => ({ id: String(i), text: t, priority: 3, pinned: false, category: 'general' })),
    addMemory: (text, opts) =>
      typeof window !== 'undefined' && window.PrismBotMemory
        ? window.PrismBotMemory.addMemory(text, opts)
        : saveLearnedFact(text),
    updateMemory: (id, patch) =>
      typeof window !== 'undefined' && window.PrismBotMemory
        ? window.PrismBotMemory.updateMemory(id, patch)
        : null,
    deleteMemory: (id) =>
      typeof window !== 'undefined' && window.PrismBotMemory
        ? window.PrismBotMemory.deleteMemory(id)
        : false,
    retrieveMemory: (query, opts) =>
      typeof window !== 'undefined' && window.PrismBotMemory
        ? window.PrismBotMemory.retrieveRelevant(query, opts)
        : [],
    unloadDesktopWebGpu,
    getDesktopWebGpuStatus,
    getInferenceCapabilities: () =>
      typeof window !== 'undefined' && window.PrismBotInference
        ? window.PrismBotInference.detectDeviceCapabilities()
        : Promise.resolve(null),
    routeTask: (opts) =>
      typeof window !== 'undefined' && window.PrismBotRouter
        ? window.PrismBotRouter.routeTask(opts)
        : null,
    planReasoning: (opts) =>
      typeof window !== 'undefined' && window.PrismBotReasoning
        ? window.PrismBotReasoning.planReasoning(opts)
        : null,
    verifyAnswer: (opts) =>
      typeof window !== 'undefined' && window.PrismBotReasoning
        ? window.PrismBotReasoning.verifyAnswer(opts)
        : null,
    checkCodeSyntaxStatic: (code, lang) =>
      typeof window !== 'undefined' && window.PrismBotReasoning
        ? window.PrismBotReasoning.checkCodeSyntaxStatic(code, lang)
        : null,
    sanitizePublicAnswer: (t) =>
      typeof window !== 'undefined' && window.PrismBotReasoning
        ? window.PrismBotReasoning.sanitizePublicAnswer(t)
        : String(t || ''),
    TOOL_SCHEMAS:
      typeof window !== 'undefined' && window.PrismBotTools
        ? window.PrismBotTools.TOOL_SCHEMAS
        : {},
    parseToolCalls: (t) =>
      typeof window !== 'undefined' && window.PrismBotTools
        ? window.PrismBotTools.parseToolCalls(t)
        : [],
    validateToolCall: (c, o) =>
      typeof window !== 'undefined' && window.PrismBotTools
        ? window.PrismBotTools.validateToolCall(c, o)
        : { valid: false, normalizedArgs: {}, errors: ['Tools module not loaded'] },
    executeToolWorkflow: (c, o) =>
      typeof window !== 'undefined' && window.PrismBotTools
        ? window.PrismBotTools.executeToolWorkflow(c, o)
        : Promise.resolve({ results: [], observationText: '', aborted: false, limitReached: false }),
    assembleConversationContext: (chat, text, opts) =>
      typeof window !== 'undefined' && window.PrismBotContext
        ? window.PrismBotContext.assembleConversationContext(chat, text, opts)
        : null,
    resolveContextualReferences: (text, hist, st) =>
      typeof window !== 'undefined' && window.PrismBotContext
        ? window.PrismBotContext.resolveContextualReferences(text, hist, st)
        : { resolvedText: text, referencedEntities: [] },
    detectCorrection: (text, hist, st) =>
      typeof window !== 'undefined' && window.PrismBotContext
        ? window.PrismBotContext.detectCorrection(text, hist, st)
        : { isCorrection: false, correctedFrom: '', correctedTo: '', raw: '' },
    indexDocument: (doc, opts) =>
      typeof window !== 'undefined' && window.PrismBotRAG
        ? window.PrismBotRAG.indexDocument(doc, opts)
        : { indexedChunks: 0, docId: null },
    indexKnowledgePack: (pack, opts) =>
      typeof window !== 'undefined' && window.PrismBotRAG
        ? window.PrismBotRAG.indexKnowledgePack(pack, opts)
        : { packId: null, documentCount: 0, indexedChunks: 0 },
    loadKnowledgePackFromUrl: (url, opts) =>
      typeof window !== 'undefined' && window.PrismBotRAG
        ? window.PrismBotRAG.loadKnowledgePackFromUrl(url, opts)
        : Promise.resolve({ packId: null, documentCount: 0, indexedChunks: 0 }),
    retrieveRag: (q, opts) =>
      typeof window !== 'undefined' && window.PrismBotRAG
        ? window.PrismBotRAG.retrieve(q, opts)
        : { chunks: [], sources: [], conflicts: [], confidence: 'low', uncertaintyNotice: '', promptContext: '' },
    listRagSources: () =>
      typeof window !== 'undefined' && window.PrismBotRAG
        ? window.PrismBotRAG.listIndexedSources()
        : [],
    clearRagIndex: () => {
      if (typeof window !== 'undefined' && window.PrismBotRAG) {
        window.PrismBotRAG.clearIndex();
      }
    },
    loadDatasetPack,
    getDatasetPackCount,
    createThinkTagParser,
  };
})();
