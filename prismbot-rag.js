(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.PrismBotRAG = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  const DEFAULT_CHUNK_SIZE = 480;
  const DEFAULT_OVERLAP = 80;
  const DEFAULT_MAX_CHUNKS = 600;
  const EMBEDDING_DIMS = 128;

  const STOP_WORDS = new Set([
    'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'do', 'for', 'from',
    'has', 'have', 'he', 'i', 'in', 'is', 'it', 'its', 'me', 'my', 'of',
    'on', 'or', 'our', 'she', 'that', 'the', 'their', 'them', 'they',
    'this', 'to', 'was', 'we', 'what', 'when', 'where', 'which', 'who',
    'why', 'with', 'you', 'your',
  ]);

  let chunks = [];
  let docFreq = new Map();
  let totalDocLen = 0;
  const scopeStatsCache = new Map();

  function tokenize(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9_+#.\s-]/g, ' ')
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  }

  function fallbackEmbedding(text) {
    const vec = new Array(EMBEDDING_DIMS).fill(0);
    const tokens = tokenize(text);
    for (const tok of tokens) {
      let h = 2166136261;
      for (let i = 0; i < tok.length; i++) {
        h ^= tok.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      const idx = (h >>> 0) % EMBEDDING_DIMS;
      vec[idx] += 1;
    }
    let norm = 0;
    for (let i = 0; i < EMBEDDING_DIMS; i++) norm += vec[i] * vec[i];
    norm = Math.sqrt(norm);
    if (norm > 0) {
      for (let i = 0; i < EMBEDDING_DIMS; i++) vec[i] /= norm;
    }
    return vec;
  }

  function computeEmbedding(text) {
    const memApi = root && root.PrismBotMemory ? root.PrismBotMemory : null;
    if (memApi && typeof memApi.computeEmbedding === 'function') {
      return memApi.computeEmbedding(text);
    }
    return fallbackEmbedding(text);
  }

  function cosineSimilarity(a, b) {
    const memApi = root && root.PrismBotMemory ? root.PrismBotMemory : null;
    if (memApi && typeof memApi.cosineSimilarity === 'function') {
      return memApi.cosineSimilarity(a, b);
    }
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return 0;
    let dot = 0;
    for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
    return Math.max(0, Math.min(1, dot));
  }

  function splitIntoChunks(text, chunkSize = DEFAULT_CHUNK_SIZE, overlap = DEFAULT_OVERLAP) {
    const clean = String(text || '').trim();
    if (!clean) return [];
    if (clean.length <= chunkSize) return [clean];

    const out = [];
    const step = Math.max(120, chunkSize - overlap);
    for (let pos = 0; pos < clean.length; pos += step) {
      const slice = clean.slice(pos, pos + chunkSize).trim();
      if (slice) out.push(slice);
      if (pos + chunkSize >= clean.length) break;
    }
    return out;
  }

  function rebuildCorpusStats() {
    docFreq = new Map();
    totalDocLen = 0;
    scopeStatsCache.clear();
    for (const c of chunks) {
      totalDocLen += c.docLen;
      for (const term of c.tf.keys()) {
        docFreq.set(term, (docFreq.get(term) || 0) + 1);
      }
    }
  }

  function buildChunkRecord(chunkText, meta) {
    const tokens = tokenize(chunkText);
    const tf = new Map();
    for (const t of tokens) {
      tf.set(t, (tf.get(t) || 0) + 1);
    }
    return {
      chunkId: `${meta.docId}#${meta.sectionIndex}`,
      docId: meta.docId,
      chatId: meta.chatId || null,
      packId: meta.packId || null,
      title: meta.title || meta.docId,
      sourceType: meta.sourceType || 'document',
      url: meta.url || '',
      sectionIndex: meta.sectionIndex,
      updatedAt: meta.updatedAt || Date.now(),
      text: chunkText,
      tf,
      docLen: Math.max(1, tokens.length),
      embedding: computeEmbedding(chunkText),
    };
  }

  function indexDocument(
    doc,
    { chunkSize = DEFAULT_CHUNK_SIZE, overlap = DEFAULT_OVERLAP, maxChunks = DEFAULT_MAX_CHUNKS, maxDocChunks = null } = {}
  ) {
    if (!doc || !doc.text) return { indexedChunks: 0, totalChunks: 0, truncated: false, docId: null, chatId: null };
    const chatId = doc.chatId ? String(doc.chatId) : null;
    const rawDocId = String(doc.id || doc.title || `doc_${Date.now()}`);
    const docId = chatId && doc.sourceType !== 'knowledge_pack' ? `${chatId}::${rawDocId}` : rawDocId;
    chunks = chunks.filter((c) => c.docId !== docId);

    const rawTextChunks = splitIntoChunks(doc.text, chunkSize, overlap);
    const cap = Math.max(1, Math.min(maxChunks, Number(maxDocChunks) > 0 ? Number(maxDocChunks) : maxChunks));
    const boundedTextChunks = rawTextChunks.slice(0, cap);

    for (let i = 0; i < boundedTextChunks.length; i++) {
      chunks.push(
        buildChunkRecord(boundedTextChunks[i], {
          docId,
          chatId,
          packId: doc.packId || null,
          title: doc.title || rawDocId,
          sourceType: doc.sourceType || 'document',
          url: doc.url || '',
          sectionIndex: i,
          updatedAt: doc.updatedAt || Date.now(),
        })
      );
    }

    if (chunks.length > maxChunks) {
      chunks = chunks.slice(chunks.length - maxChunks);
    }
    rebuildCorpusStats();
    return {
      indexedChunks: boundedTextChunks.length,
      totalChunks: rawTextChunks.length,
      truncated: rawTextChunks.length > boundedTextChunks.length,
      docId,
      chatId,
    };
  }

  function indexKnowledgePack(pack, opts = {}) {
    const packId = String(pack?.id || opts.packId || `pack_${Date.now()}`);
    const docs = Array.isArray(pack) ? pack : (Array.isArray(pack?.documents) ? pack.documents : []);
    let totalIndexed = 0;

    for (let i = 0; i < docs.length; i++) {
      const d = docs[i];
      if (!d) continue;
      const text = d.text || d.content || '';
      if (!String(text).trim()) continue;
      const res = indexDocument(
        {
          id: d.id || `${packId}:${i}`,
          packId,
          title: d.title || d.name || `${packId} #${i + 1}`,
          text,
          sourceType: 'knowledge_pack',
          url: d.url || '',
          updatedAt: d.updatedAt || Date.now(),
        },
        opts
      );
      totalIndexed += res.indexedChunks;
    }

    return { packId, documentCount: docs.length, indexedChunks: totalIndexed };
  }

  async function loadKnowledgePackFromUrl(url, { packId = null, fetchImpl = null } = {}) {
    const fetcher = fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetcher) throw new Error('Fetch API is unavailable to download knowledge pack.');
    const res = await fetcher(url);
    if (!res || !res.ok) {
      throw new Error(`Failed to fetch knowledge pack (${res?.status || 'network error'}).`);
    }
    const payload = await res.json();
    return indexKnowledgePack(payload, { packId: packId || payload?.id || url });
  }

  function unloadKnowledgePack(packId) {
    const prev = chunks.length;
    chunks = chunks.filter((c) => c.packId !== packId);
    rebuildCorpusStats();
    return prev - chunks.length;
  }

  function removeDocument(docId) {
    const prev = chunks.length;
    chunks = chunks.filter((c) => c.docId !== docId);
    rebuildCorpusStats();
    return prev - chunks.length;
  }

  function clearChatDocuments(chatId) {
    if (!chatId) return 0;
    const prev = chunks.length;
    const target = String(chatId);
    chunks = chunks.filter((c) => c.chatId !== target || c.sourceType === 'knowledge_pack');
    rebuildCorpusStats();
    return prev - chunks.length;
  }

  function listIndexedSources({ chatId = null } = {}) {
    const byDoc = new Map();
    for (const c of chunks) {
      if (chatId && c.sourceType !== 'knowledge_pack' && c.chatId !== String(chatId)) continue;
      if (!byDoc.has(c.docId)) {
        byDoc.set(c.docId, {
          docId: c.docId,
          chatId: c.chatId || null,
          packId: c.packId,
          title: c.title,
          sourceType: c.sourceType,
          url: c.url,
          chunks: 0,
        });
      }
      byDoc.get(c.docId).chunks++;
    }
    return Array.from(byDoc.values());
  }

  function clearIndex() {
    chunks = [];
    docFreq = new Map();
    totalDocLen = 0;
    scopeStatsCache.clear();
  }

  function scoreBm25(queryTokens, chunk, N, avgDocLen, localDf) {
    if (!queryTokens.length) return 0;
    const k1 = 1.2;
    const b = 0.75;
    let score = 0;

    for (const qt of queryTokens) {
      const f = chunk.tf.get(qt) || 0;
      if (f === 0) continue;
      const df = localDf.get(qt) || 1;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const denom = f + k1 * (1 - b + b * (chunk.docLen / Math.max(1, avgDocLen)));
      score += idf * ((f * (k1 + 1)) / denom);
    }
    return score;
  }

  function detectConflicts(selectedChunks) {
    const conflicts = [];
    if (!Array.isArray(selectedChunks) || selectedChunks.length < 2) return conflicts;

    const numRegex = /\b(\d{4}|\d+(?:\.\d+)?%|\$\d+(?:,\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?)\b/g;
    const posPolarity = /\b(supports?|enabled?|uses?|active|available|true)\b/i;
    const negPolarity = /\b(does\s+not\s+support|doesn't\s+support|disabled?|no\s+longer\s+uses?|deprecated|unavailable|false)\b/i;

    for (let i = 0; i < selectedChunks.length; i++) {
      for (let j = i + 1; j < selectedChunks.length; j++) {
        const a = selectedChunks[i];
        const b = selectedChunks[j];
        if (a.docId === b.docId) continue;

        const aTokens = new Set(tokenize(a.text));
        const bTokens = tokenize(b.text);
        const shared = bTokens.filter((t) => aTokens.has(t));
        if (shared.length < 2) continue;

        const numsA = new Set((a.text.match(numRegex) || []).map((x) => x.trim()));
        const numsB = new Set((b.text.match(numRegex) || []).map((x) => x.trim()));
        if (numsA.size > 0 && numsB.size > 0) {
          const diffA = [...numsA].filter((n) => !numsB.has(n));
          const diffB = [...numsB].filter((n) => !numsA.has(n));
          if (diffA.length > 0 && diffB.length > 0) {
            conflicts.push({
              type: 'numeric-mismatch',
              docIdA: a.docId,
              docIdB: b.docId,
              sourceA: a.title,
              sourceB: b.title,
              valuesA: diffA.slice(0, 3),
              valuesB: diffB.slice(0, 3),
              message: `Conflicting figures between "${a.title}" (${diffA[0]}) and "${b.title}" (${diffB[0]}).`,
            });
            continue;
          }
        }

        const aNeg = negPolarity.test(a.text);
        const bNeg = negPolarity.test(b.text);
        const aPos = !aNeg && posPolarity.test(a.text);
        const bPos = !bNeg && posPolarity.test(b.text);
        if ((aPos && bNeg) || (aNeg && bPos)) {
          conflicts.push({
            type: 'polarity-contradiction',
            docIdA: a.docId,
            docIdB: b.docId,
            sourceA: a.title,
            sourceB: b.title,
            message: `Contradictory claims between "${a.title}" and "${b.title}".`,
          });
        }
      }
    }
    return conflicts;
  }

  function assessUncertainty(selectedChunks, conflicts) {
    if (!selectedChunks || selectedChunks.length === 0) {
      return {
        confidence: 'low',
        uncertaintyNotice: 'No indexed document or knowledge source matched this query; answer may be ungrounded.',
      };
    }
    if (conflicts.length > 0) {
      return {
        confidence: 'low',
        uncertaintyNotice: `Conflicting information detected across sources (${conflicts.map((c) => c.message).join(' ')}). State both sides and note the discrepancy.`,
      };
    }
    const topScore = selectedChunks[0]?.score || 0;
    if (topScore < 0.35) {
      return {
        confidence: 'medium',
        uncertaintyNotice: 'Retrieved sources have partial relevance; avoid overstating certainty beyond what is explicitly supported.',
      };
    }
    return {
      confidence: 'high',
      uncertaintyNotice: '',
    };
  }

  function retrieve(
    query,
    { topK = 4, maxChars = 1400, minScore = 0.16, includeWebChunks = [], chatId = null } = {}
  ) {
    const qText = String(query || '').trim();
    if (!qText) {
      return { chunks: [], sources: [], conflicts: [], confidence: 'low', uncertaintyNotice: '', promptContext: '' };
    }

    const qTokens = tokenize(qText);
    const qVec = computeEmbedding(qText);

    const ephemeralChunks = (includeWebChunks || [])
      .filter((w) => w && w.text)
      .map((w, idx) =>
        buildChunkRecord(String(w.text).slice(0, DEFAULT_CHUNK_SIZE), {
          docId: w.docId || `web_${idx}`,
          chatId: chatId ? String(chatId) : null,
          packId: null,
          title: w.title || w.url || `Web Source ${idx + 1}`,
          sourceType: 'web',
          url: w.url || '',
          sectionIndex: idx,
        })
      );

    const scopeKey = chatId ? `chat:${String(chatId)}` : '__unscoped__';
    let baseScope = scopeStatsCache.get(scopeKey);
    if (!baseScope) {
      const scopedChunks = chatId
        ? chunks.filter((c) => c.sourceType === 'knowledge_pack' || c.chatId === String(chatId))
        : chunks.filter((c) => !c.chatId || c.sourceType === 'knowledge_pack');
      const df = new Map();
      let len = 0;
      for (const c of scopedChunks) {
        len += c.docLen;
        for (const term of c.tf.keys()) {
          df.set(term, (df.get(term) || 0) + 1);
        }
      }
      baseScope = { scopedChunks, df, len };
      scopeStatsCache.set(scopeKey, baseScope);
    }

    const pool = [...baseScope.scopedChunks, ...ephemeralChunks];
    if (pool.length === 0) {
      const unc = assessUncertainty([], []);
      return { chunks: [], sources: [], conflicts: [], ...unc, promptContext: '' };
    }

    const localDf = ephemeralChunks.length > 0 ? new Map(baseScope.df) : baseScope.df;
    let localLen = baseScope.len;
    for (const c of ephemeralChunks) {
      localLen += c.docLen;
      for (const term of c.tf.keys()) {
        localDf.set(term, (localDf.get(term) || 0) + 1);
      }
    }
    const N = pool.length;
    const avgDocLen = localLen / Math.max(1, N);

    const rawScored = pool.map((c) => {
      const sem = cosineSimilarity(qVec, c.embedding);
      const bm25Raw = scoreBm25(qTokens, c, N, avgDocLen, localDf);
      return { chunk: c, sem, bm25Raw };
    });

    const maxBm25 = Math.max(0.0001, ...rawScored.map((r) => r.bm25Raw));
    const semRanked = [...rawScored].sort((a, b) => b.sem - a.sem);
    const bm25Ranked = [...rawScored].sort((a, b) => b.bm25Raw - a.bm25Raw);

    const semRankMap = new Map(semRanked.map((r, i) => [r.chunk.chunkId, i]));
    const bm25RankMap = new Map(bm25Ranked.map((r, i) => [r.chunk.chunkId, i]));

    const combined = rawScored
      .map((r) => {
        const bm25Norm = r.bm25Raw > 0 ? r.bm25Raw / maxBm25 : 0;
        const rSem = semRankMap.get(r.chunk.chunkId) ?? N;
        const rBm = bm25RankMap.get(r.chunk.chunkId) ?? N;
        const rrfNorm = (1 / (40 + rSem) + 1 / (40 + rBm)) / (2 / 40);
        const score = r.sem * 0.45 + bm25Norm * 0.35 + rrfNorm * 0.20;
        return { ...r, bm25Norm, score };
      })
      .filter((r) => (r.sem >= 0.32 || (r.bm25Raw > 0 && r.bm25Norm >= 0.25)) && r.score >= minScore)
      .sort((a, b) => b.score - a.score);

    const selected = [];
    let usedChars = 0;
    for (const item of combined) {
      if (selected.length >= topK) break;
      if (selected.length > 0 && usedChars + item.chunk.text.length > maxChars) continue;
      selected.push({
        chunkId: item.chunk.chunkId,
        docId: item.chunk.docId,
        packId: item.chunk.packId,
        title: item.chunk.title,
        sourceType: item.chunk.sourceType,
        url: item.chunk.url,
        text: item.chunk.text,
        score: Number(item.score.toFixed(4)),
      });
      usedChars += item.chunk.text.length;
    }

    const conflicts = detectConflicts(selected);

    const sources = [];
    const seenSources = new Set();
    selected.forEach((c) => {
      const key = `${c.docId}|${c.url}`;
      if (!seenSources.has(key)) {
        seenSources.add(key);
        sources.push({
          ref: `S${sources.length + 1}`,
          docId: c.docId,
          title: c.title,
          sourceType: c.sourceType,
          url: c.url,
        });
      }
    });

    const refForDoc = (docId) => sources.find((s) => s.docId === docId)?.ref || '';
    const citedConflicts = conflicts.map((c) => {
      const refA = refForDoc(c.docIdA);
      const refB = refForDoc(c.docIdB);
      const citedMessage =
        refA && refB
          ? `${c.message} (Compare [${refA}] vs [${refB}])`
          : c.message;
      return { ...c, refA, refB, message: citedMessage };
    });

    const { confidence, uncertaintyNotice } = assessUncertainty(selected, citedConflicts);

    const promptLines = [];
    if (selected.length > 0) {
      promptLines.push('Retrieved Knowledge (cite as [S1], [S2], synthesize rather than copying verbatim):');
      selected.forEach((c) => {
        const srcRef = sources.find((s) => s.docId === c.docId && s.url === c.url)?.ref || 'S1';
        promptLines.push(`[${srcRef}] ${c.title}${c.url ? ` (${c.url})` : ''}: ${c.text}`);
      });
    }
    if (uncertaintyNotice) {
      promptLines.push(`Uncertainty & Conflict Note: ${uncertaintyNotice}`);
    }

    return {
      chunks: selected,
      sources,
      conflicts: citedConflicts,
      confidence,
      uncertaintyNotice,
      promptContext: promptLines.join('\n'),
    };
  }

  return {
    indexDocument,
    indexKnowledgePack,
    loadKnowledgePackFromUrl,
    unloadKnowledgePack,
    removeDocument,
    clearChatDocuments,
    listIndexedSources,
    clearIndex,
    retrieve,
    detectConflicts,
  };
});
