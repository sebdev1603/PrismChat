(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.PrismBotMemory = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  const DB_NAME = 'prismbot_memory_db';
  const DB_VERSION = 1;
  const STORE_NAME = 'memories';
  const LEGACY_STORAGE_KEY = 'prismbot_learned_facts';
  const MIGRATION_FLAG_KEY = 'prismbot_memory_migrated_v1';
  const EMBEDDING_DIMS = 128;
  const MAX_RECORDS = 200;

  const STOP_WORDS = new Set([
    'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'do', 'for', 'from',
    'has', 'have', 'he', 'i', 'in', 'is', 'it', 'its', 'me', 'my', 'of',
    'on', 'or', 'our', 'she', 'that', 'the', 'their', 'them', 'they',
    'this', 'to', 'was', 'we', 'what', 'when', 'where', 'which', 'who',
    'why', 'with', 'you', 'your',
  ]);

  const CONCEPT_CLUSTERS = [
    {
      tag: 'cluster:programming_language',
      terms: ['typescript', 'javascript', 'python', 'rust', 'java', 'golang', 'code', 'coding', 'program', 'programming', 'language', 'software', 'web', 'app', 'developer', 'stack', 'framework'],
    },
    {
      tag: 'cluster:identity_name',
      terms: ['name', 'called', 'identity', 'who'],
    },
    {
      tag: 'cluster:preference',
      terms: ['prefer', 'like', 'favorite', 'favourite', 'style', 'format', 'bullet', 'concise', 'brief', 'detailed'],
    },
    {
      tag: 'cluster:location',
      terms: ['live', 'lives', 'location', 'city', 'country', 'timezone', 'based'],
    },
    {
      tag: 'cluster:project',
      terms: ['project', 'working', 'building', 'repo', 'repository', 'startup', 'product'],
    },
  ];

  let records = [];
  let dbInstance = null;
  let activeIdbFactory = null;
  let initialized = false;
  let localOnly = true;
  let lastPersistenceError = null;
  const pendingWrites = new Set();

  function emitMemoryEvent(name, detail) {
    if (root && typeof root.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      try {
        root.dispatchEvent(new CustomEvent(name, { detail }));
      } catch {}
    }
  }

  function recordPersistenceError(operation, err) {
    lastPersistenceError = {
      operation: String(operation || 'storage'),
      message: err?.message || String(err || 'Persistence error'),
      timestamp: Date.now(),
    };
    emitMemoryEvent('prismbot:memory-error', { ...lastPersistenceError });
  }

  function trackWrite(promise) {
    const p = Promise.resolve(promise).finally(() => {
      pendingWrites.delete(p);
    });
    pendingWrites.add(p);
    return p;
  }

  function safeLocalStorage() {
    try {
      return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch {
      return null;
    }
  }

  function stemLite(token) {
    let t = token;
    if (t.length > 4 && t.endsWith('ing')) t = t.slice(0, -3);
    else if (t.length > 3 && t.endsWith('ed')) t = t.slice(0, -2);
    else if (t.length > 3 && t.endsWith('es')) t = t.slice(0, -2);
    else if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) t = t.slice(0, -1);
    return t;
  }

  function tokenize(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9_+#.\s-]/g, ' ')
      .split(/\s+/)
      .map((t) => stemLite(t.trim()))
      .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  }

  function fnv1a(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function addFeature(vec, feature, weight) {
    const h1 = fnv1a(feature);
    const h2 = fnv1a('s:' + feature);
    const idx = h1 % EMBEDDING_DIMS;
    const sign = (h2 & 1) === 0 ? 1 : -1;
    vec[idx] += sign * weight;
  }

  function computeEmbedding(text) {
    const vec = new Array(EMBEDDING_DIMS).fill(0);
    const rawLower = String(text || '').toLowerCase();
    const tokens = tokenize(rawLower);

    for (const tok of tokens) {
      addFeature(vec, 'tok:' + tok, 1.0);
      if (tok.length >= 4) {
        for (let i = 0; i <= tok.length - 3; i++) {
          addFeature(vec, 'tri:' + tok.slice(i, i + 3), 0.35);
        }
      }
    }

    for (const cluster of CONCEPT_CLUSTERS) {
      let matched = false;
      for (const term of cluster.terms) {
        if (rawLower.includes(term)) {
          matched = true;
          break;
        }
      }
      if (matched) {
        addFeature(vec, cluster.tag, 1.6);
      }
    }

    let norm = 0;
    for (let i = 0; i < EMBEDDING_DIMS; i++) norm += vec[i] * vec[i];
    norm = Math.sqrt(norm);
    if (norm > 0) {
      for (let i = 0; i < EMBEDDING_DIMS; i++) {
        vec[i] = Number((vec[i] / norm).toFixed(6));
      }
    }
    return vec;
  }

  function cosineSimilarity(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return 0;
    let dot = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
    }
    return Math.max(0, Math.min(1, dot));
  }

  function lexicalOverlap(queryTokens, docText) {
    if (!queryTokens.length) return 0;
    const docTokens = new Set(tokenize(docText));
    if (!docTokens.size) return 0;
    let hits = 0;
    for (const qt of queryTokens) {
      if (docTokens.has(qt)) hits++;
    }
    return hits / queryTokens.length;
  }

  function inferCategory(text) {
    const lower = String(text || '').toLowerCase();
    if (/\b(my name is|i am called|user's name is|i live in|timezone)\b/i.test(lower)) return 'identity';
    if (/\b(prefer|favorite|favourite|always|never|style|concise|bullet|use\s+(?:typescript|python|react))\b/i.test(lower)) return 'preference';
    if (/\b(working on|project|building|repo|app)\b/i.test(lower)) return 'project';
    if (/\b(rule|remember to|must)\b/i.test(lower)) return 'rule';
    return 'general';
  }

  function extractSlotKey(text) {
    const lower = String(text || '').toLowerCase();
    if (/^(?:my name is|i'm called|i am called|user's name is)\s+/i.test(lower)) return 'identity:name';
    if (/^(?:i live in|my location is|i'm based in|i am based in)\s+/i.test(lower)) return 'identity:location';
    if (/^(?:my preferred language is|i prefer coding in|i code in)\s+/i.test(lower)) return 'preference:language';
    return null;
  }

  function syncLegacyMirror() {
    const ls = safeLocalStorage();
    if (!ls) return;
    if (dbInstance) {
      // IndexedDB is the durable source of truth once open; never resurrect deleted facts via legacy mirror
      try {
        ls.removeItem(LEGACY_STORAGE_KEY);
      } catch {}
      return;
    }
    try {
      ls.setItem(LEGACY_STORAGE_KEY, JSON.stringify(records.map((r) => r.text).slice(0, 80)));
    } catch (err) {
      recordPersistenceError('localStorage.setItem', err);
    }
  }

  function loadLegacyMirror() {
    const ls = safeLocalStorage();
    if (!ls) return [];
    try {
      const raw = ls.getItem(LEGACY_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.map((t) => String(t || '').trim()).filter(Boolean) : [];
    } catch {
      return [];
    }
  }

  function openDatabase(idbFactory) {
    const factory = idbFactory || (typeof indexedDB !== 'undefined' ? indexedDB : null);
    if (!factory || typeof factory.open !== 'function') return Promise.resolve(null);
    activeIdbFactory = factory;

    return new Promise((resolve) => {
      try {
        const req = factory.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (ev) => {
          const db = ev?.target?.result || req.result;
          if (db && !db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => {
          recordPersistenceError('indexedDB.open', req.error || new Error('Failed to open IndexedDB'));
          resolve(null);
        };
      } catch (err) {
        recordPersistenceError('indexedDB.open', err);
        resolve(null);
      }
    });
  }

  function idbGetAll(db) {
    if (!db) return Promise.resolve([]);
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => {
          recordPersistenceError('indexedDB.getAll', req.error || new Error('Failed to read memories'));
          resolve([]);
        };
      } catch (err) {
        recordPersistenceError('indexedDB.getAll', err);
        resolve([]);
      }
    });
  }

  function idbPut(db, record) {
    if (!db || !record) return Promise.resolve(false);
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(record);
        req.onsuccess = () => resolve(true);
        req.onerror = () => {
          recordPersistenceError('indexedDB.put', req.error || new Error('Failed to write memory'));
          resolve(false);
        };
      } catch (err) {
        recordPersistenceError('indexedDB.put', err);
        resolve(false);
      }
    });
  }

  function idbDelete(db, id) {
    if (!db || !id) return Promise.resolve(false);
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.delete(id);
        req.onsuccess = () => resolve(true);
        req.onerror = () => {
          recordPersistenceError('indexedDB.delete', req.error || new Error('Failed to delete memory'));
          resolve(false);
        };
      } catch (err) {
        recordPersistenceError('indexedDB.delete', err);
        resolve(false);
      }
    });
  }

  function idbClear(db) {
    if (!db) return Promise.resolve(false);
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.clear();
        req.onsuccess = () => resolve(true);
        req.onerror = () => {
          recordPersistenceError('indexedDB.clear', req.error || new Error('Failed to clear memories'));
          resolve(false);
        };
      } catch (err) {
        recordPersistenceError('indexedDB.clear', err);
        resolve(false);
      }
    });
  }

  function makeRecord(text, opts = {}) {
    const now = Date.now();
    const clean = String(text || '').trim();
    const priority = Math.max(1, Math.min(5, Number(opts.priority) || 3));
    return {
      id: opts.id || `mem_${now}_${Math.random().toString(36).slice(2, 8)}`,
      text: clean,
      category: opts.category || inferCategory(clean),
      priority,
      pinned: Boolean(opts.pinned),
      source: opts.source || 'user',
      embedding: computeEmbedding(clean),
      createdAt: opts.createdAt || now,
      updatedAt: now,
      lastAccessedAt: now,
      accessCount: Number(opts.accessCount) || 1,
    };
  }

  function hydrateFromLegacyIfNeeded() {
    if (records.length > 0 || initialized || dbInstance) return;
    const ls = safeLocalStorage();
    if (ls?.getItem(MIGRATION_FLAG_KEY) === '1') return;
    const legacy = loadLegacyMirror();
    if (legacy.length > 0) {
      records = legacy.map((t) => makeRecord(t, { source: 'legacy-migration' }));
    }
  }

  async function init({ idbFactory = null } = {}) {
    lastPersistenceError = null;
    dbInstance = await openDatabase(idbFactory || activeIdbFactory);
    const ls = safeLocalStorage();
    if (dbInstance) {
      const stored = await idbGetAll(dbInstance);
      const alreadyMigrated = ls?.getItem(MIGRATION_FLAG_KEY) === '1';
      if (stored.length > 0) {
        records = stored.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      } else if (!alreadyMigrated) {
        const legacy = loadLegacyMirror();
        if (legacy.length > 0) {
          records = legacy.map((t) => makeRecord(t, { source: 'legacy-migration' }));
          for (const rec of records) {
            await idbPut(dbInstance, rec);
          }
        } else {
          records = [];
        }
      } else {
        records = [];
      }
      try {
        ls?.setItem(MIGRATION_FLAG_KEY, '1');
        ls?.removeItem(LEGACY_STORAGE_KEY);
      } catch {}
    } else {
      hydrateFromLegacyIfNeeded();
      syncLegacyMirror();
    }
    initialized = true;
    emitMemoryEvent('prismbot:memory-ready', { usingIndexedDb: Boolean(dbInstance), count: records.length });
    return { ready: true, usingIndexedDb: Boolean(dbInstance), count: records.length, localOnly, lastError: lastPersistenceError };
  }

  function enforceRecordLimit() {
    if (records.length <= MAX_RECORDS) return;
    const unpinned = records
      .filter((r) => !r.pinned)
      .sort((a, b) => (a.priority - b.priority) || ((a.lastAccessedAt || 0) - (b.lastAccessedAt || 0)));
    while (records.length > MAX_RECORDS && unpinned.length > 0) {
      const victim = unpinned.shift();
      records = records.filter((r) => r.id !== victim.id);
      if (dbInstance) trackWrite(idbDelete(dbInstance, victim.id));
    }
  }

  function addMemory(text, opts = {}) {
    hydrateFromLegacyIfNeeded();
    const clean = String(text || '').trim();
    if (!clean) return null;

    const newVec = computeEmbedding(clean);
    const slotKey = extractSlotKey(clean);

    // 1. Conflict superseding for single-value slots (e.g. name, location)
    if (slotKey) {
      const conflicting = records.find((r) => extractSlotKey(r.text) === slotKey);
      if (conflicting) {
        conflicting.text = clean;
        conflicting.embedding = newVec;
        conflicting.updatedAt = Date.now();
        conflicting.lastAccessedAt = conflicting.updatedAt;
        conflicting.accessCount = (conflicting.accessCount || 1) + 1;
        if (opts.priority !== undefined) conflicting.priority = Math.max(1, Math.min(5, Number(opts.priority) || 3));
        if (opts.pinned !== undefined) conflicting.pinned = Boolean(opts.pinned);
        syncLegacyMirror();
        if (dbInstance) trackWrite(idbPut(dbInstance, conflicting));
        return { ...conflicting, superseded: true };
      }
    }

    // 2. Exact & near-duplicate detection
    const dup = records.find((r) => {
      if (r.text.toLowerCase() === clean.toLowerCase()) return true;
      return cosineSimilarity(r.embedding, newVec) >= 0.86;
    });
    if (dup) {
      dup.accessCount = (dup.accessCount || 1) + 1;
      dup.updatedAt = Date.now();
      dup.lastAccessedAt = dup.updatedAt;
      if (opts.pinned) dup.pinned = true;
      if (opts.priority && opts.priority > dup.priority) dup.priority = opts.priority;
      syncLegacyMirror();
      if (dbInstance) trackWrite(idbPut(dbInstance, dup));
      return { ...dup, deduplicated: true };
    }

    // 3. Insert new memory
    const rec = makeRecord(clean, opts);
    records.unshift(rec);
    enforceRecordLimit();
    syncLegacyMirror();
    if (dbInstance) trackWrite(idbPut(dbInstance, rec));
    return { ...rec };
  }

  function updateMemory(id, patch = {}) {
    hydrateFromLegacyIfNeeded();
    const rec = records.find((r) => r.id === id);
    if (!rec) return null;
    if (typeof patch.text === 'string' && patch.text.trim()) {
      rec.text = patch.text.trim();
      rec.embedding = computeEmbedding(rec.text);
      rec.category = patch.category || inferCategory(rec.text);
    }
    if (patch.priority !== undefined) {
      rec.priority = Math.max(1, Math.min(5, Number(patch.priority) || rec.priority));
    }
    if (patch.pinned !== undefined) {
      rec.pinned = Boolean(patch.pinned);
    }
    if (patch.category && !patch.text) {
      rec.category = patch.category;
    }
    rec.updatedAt = Date.now();
    syncLegacyMirror();
    if (dbInstance) trackWrite(idbPut(dbInstance, rec));
    return { ...rec };
  }

  function deleteMemory(id) {
    hydrateFromLegacyIfNeeded();
    const prevLen = records.length;
    records = records.filter((r) => r.id !== id);
    syncLegacyMirror();
    if (dbInstance) trackWrite(idbDelete(dbInstance, id));
    return records.length !== prevLen;
  }

  function deleteMemoryByIndex(index) {
    hydrateFromLegacyIfNeeded();
    if (index < 0 || index >= records.length) return getMemoryTexts();
    const target = records[index];
    records.splice(index, 1);
    syncLegacyMirror();
    if (dbInstance && target?.id) trackWrite(idbDelete(dbInstance, target.id));
    return getMemoryTexts();
  }

  function clearMemories() {
    records = [];
    const ls = safeLocalStorage();
    if (ls) {
      try {
        ls.removeItem(LEGACY_STORAGE_KEY);
        if (!dbInstance) {
          ls.removeItem(MIGRATION_FLAG_KEY);
        }
      } catch {}
    }
    if (dbInstance) trackWrite(idbClear(dbInstance));
    return [];
  }

  function listMemories({ filter = '' } = {}) {
    hydrateFromLegacyIfNeeded();
    const q = String(filter || '').trim().toLowerCase();
    const filtered = q
      ? records.filter((r) => r.text.toLowerCase().includes(q) || r.category.toLowerCase().includes(q))
      : records;
    return [...filtered]
      .sort((a, b) => (Number(b.pinned) - Number(a.pinned)) || (b.priority - a.priority) || ((b.updatedAt || 0) - (a.updatedAt || 0)))
      .map((r) => ({ ...r }));
  }

  function getMemoryTexts() {
    hydrateFromLegacyIfNeeded();
    return records.map((r) => r.text);
  }

  /**
   * Retrieves only relevant memories within topK and maxChars context budgets.
   */
  function retrieveRelevant(
    query,
    { extraCandidates = [], topK = 5, maxChars = 600, minScore = 0.18 } = {}
  ) {
    hydrateFromLegacyIfNeeded();
    const qText = String(query || '').trim();
    if (!qText) return [];

    const qVec = computeEmbedding(qText);
    const qTokens = tokenize(qText);
    const now = Date.now();

    const pool = [
      ...records.map((r) => ({ record: r, text: r.text, priority: r.priority || 3, pinned: Boolean(r.pinned), updatedAt: r.updatedAt || now, embedding: r.embedding })),
      ...(extraCandidates || [])
        .map((t) => String(t || '').trim())
        .filter(Boolean)
        .map((t) => ({ record: null, text: t, priority: 3, pinned: false, updatedAt: now, embedding: computeEmbedding(t) })),
    ];

    const scored = [];
    const seenTexts = new Set();

    for (const item of pool) {
      const normKey = item.text.toLowerCase();
      if (seenTexts.has(normKey)) continue;
      seenTexts.add(normKey);

      const sem = cosineSimilarity(qVec, item.embedding);
      const lex = lexicalOverlap(qTokens, item.text);
      const ageDays = Math.max(0, (now - item.updatedAt) / (1000 * 60 * 60 * 24));
      const recency = Math.exp(-ageDays / 30);
      const priNorm = (item.priority / 5) * 0.6 + (item.pinned ? 0.25 : 0) + recency * 0.15;

      const score = sem * 0.55 + lex * 0.30 + priNorm * 0.15;
      // Require genuine semantic or lexical relevance so unrelated memories don't bloat context
      if ((sem >= 0.22 || lex >= 0.2) && score >= minScore) {
        scored.push({ ...item, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);

    const selected = [];
    let usedChars = 0;
    for (const item of scored) {
      if (selected.length >= topK) break;
      if (selected.length > 0 && usedChars + item.text.length > maxChars) continue;
      selected.push(item);
      usedChars += item.text.length;
      if (item.record) {
        item.record.lastAccessedAt = now;
        item.record.accessCount = (item.record.accessCount || 1) + 1;
      }
    }

    return selected.map((item) => ({
      id: item.record?.id || null,
      text: item.text,
      score: Number(item.score.toFixed(4)),
      priority: item.priority,
      pinned: item.pinned,
      category: item.record?.category || 'session',
    }));
  }

  function getPersistenceStatus() {
    return {
      usingIndexedDb: Boolean(dbInstance),
      initialized,
      localOnly,
      count: records.length,
      lastError: lastPersistenceError ? { ...lastPersistenceError } : null,
    };
  }

  async function flush() {
    await Promise.allSettled(Array.from(pendingWrites));
  }

  return {
    DB_NAME,
    STORE_NAME,
    EMBEDDING_DIMS,
    localOnly,
    init,
    flush,
    getPersistenceStatus,
    computeEmbedding,
    cosineSimilarity,
    addMemory,
    updateMemory,
    deleteMemory,
    deleteMemoryByIndex,
    clearMemories,
    listMemories,
    getMemoryTexts,
    retrieveRelevant,
  };
});
