(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.PrismBotContext = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  const PIVOT_PATTERN = /\b(by the way|new topic|changing subject|change the subject|unrelated question|switching gears|on a different note)\b/i;
  const ANAPHORA_PATTERN = /\b(it|its|that|this|them|those|these|the previous one|the code above|above code|that number|that result)\b/i;
  const msgEmbeddingCache = new WeakMap();

  function msgFingerprint(m) {
    if (!m) return 'null';
    const txt = String(m.text || '');
    return `${m.id || ''}:${m.role || ''}:${txt.length}:${txt.slice(0, 40)}:${txt.slice(-20)}`;
  }

  function getOrCreateState(chat) {
    if (!chat || typeof chat !== 'object') {
      return {
        summarizedUpTo: 0,
        summaryLines: [],
        summaryFingerprints: [],
        instructionsScannedUpTo: 0,
        instructionFingerprints: [],
        activeInstructions: [],
        supersededInstructions: [],
        corrections: [],
        lastEntities: [],
        lastIntent: null,
        lastTopicTokens: [],
      };
    }
    if (!chat.prismbotContextState) {
      chat.prismbotContextState = {
        summarizedUpTo: 0,
        summaryLines: [],
        summaryFingerprints: [],
        instructionsScannedUpTo: 0,
        instructionFingerprints: [],
        activeInstructions: [],
        supersededInstructions: [],
        corrections: [],
        lastEntities: [],
        lastIntent: null,
        lastTopicTokens: [],
      };
    }
    if (!Array.isArray(chat.prismbotContextState.summaryFingerprints)) {
      chat.prismbotContextState.summaryFingerprints = [];
    }
    if (!Array.isArray(chat.prismbotContextState.instructionFingerprints)) {
      chat.prismbotContextState.instructionFingerprints = [];
    }
    if (!Array.isArray(chat.prismbotContextState.supersededInstructions)) {
      chat.prismbotContextState.supersededInstructions = [];
    }
    return chat.prismbotContextState;
  }

  function tokenize(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9_+#.\s-]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3);
  }

  function compactMessageForSummary(m) {
    if (!m) return '';
    const txt = String(m.text || '').replace(/\s+/g, ' ').trim();
    if (m.role === 'user') {
      const atts = Array.isArray(m.attachments) && m.attachments.length
        ? ` [files: ${m.attachments.map((a) => a.name).filter(Boolean).join(', ')}]`
        : '';
      if (!txt && !atts) return '';
      return `- User: ${txt.slice(0, 110)}${atts}`;
    }
    if (m.role === 'assistant' && txt) {
      const clean = txt.replace(/^#+\s*/g, '').replace(/```[\s\S]*?```/g, '[code]').slice(0, 100);
      return `- Assistant: ${clean}`;
    }
    return '';
  }

  function updateIncrementalSummary(chat, { keepRecent = 6, maxSummaryChars = 900 } = {}) {
    const msgs = Array.isArray(chat?.messages) ? chat.messages : [];
    const state = getOrCreateState(chat);
    const targetEnd = Math.max(0, msgs.length - keepRecent);

    let invalidated = targetEnd < state.summarizedUpTo;
    if (!invalidated && state.summaryFingerprints.length > 0) {
      for (let i = 0; i < state.summarizedUpTo; i++) {
        if (msgFingerprint(msgs[i]) !== state.summaryFingerprints[i]) {
          invalidated = true;
          break;
        }
      }
    }
    if (invalidated) {
      state.summarizedUpTo = 0;
      state.summaryLines = [];
      state.summaryFingerprints = [];
      if (chat) chat.prismbotSummary = '';
    }

    if (targetEnd <= state.summarizedUpTo) {
      const existing = state.summaryLines.join('\n').slice(0, maxSummaryChars);
      if (chat) chat.prismbotSummary = existing;
      return {
        summary: existing || chat?.prismbotSummary || '',
        processedDelta: 0,
        summarizedUpTo: state.summarizedUpTo,
        rebuilt: invalidated,
      };
    }

    const supersededSet = new Set((state.supersededInstructions || []).map((s) => s.toLowerCase()));
    const seen = new Set(state.summaryLines);
    let processedDelta = 0;

    for (let i = state.summarizedUpTo; i < targetEnd; i++) {
      processedDelta++;
      state.summaryFingerprints[i] = msgFingerprint(msgs[i]);
      const rawTxt = String(msgs[i]?.text || '').trim().toLowerCase();
      if (msgs[i]?.role === 'user' && supersededSet.has(rawTxt)) continue;
      const line = compactMessageForSummary(msgs[i]);
      if (line && !seen.has(line)) {
        seen.add(line);
        state.summaryLines.push(line);
      }
    }

    state.summarizedUpTo = targetEnd;
    if (state.summaryLines.length > 14) {
      state.summaryLines = state.summaryLines.slice(-14);
    }

    let summary = state.summaryLines.join('\n');
    while (summary.length > maxSummaryChars && state.summaryLines.length > 1) {
      state.summaryLines.shift();
      summary = state.summaryLines.join('\n');
    }
    summary = summary.slice(0, maxSummaryChars);
    if (chat) chat.prismbotSummary = summary;

    return {
      summary,
      processedDelta,
      summarizedUpTo: state.summarizedUpTo,
      rebuilt: invalidated,
    };
  }

  function extractInstructionSlot(text) {
    const lower = String(text || '').toLowerCase();
    if (/\b(bullet|prose|paragraph|table|markdown|format)\b/.test(lower)) return 'format';
    if (/\b(concise|brief|short|detailed|verbose|length)\b/.test(lower)) return 'length';
    if (/\b(emoji|emojis)\b/.test(lower)) return 'emoji';
    if (/\b(language|typescript|javascript|python|rust|spanish|french|english)\b/.test(lower)) return 'language';
    return null;
  }

  function extractActiveInstructions(messages = [], state = null) {
    const st = state || getOrCreateState(null);
    let invalidated = messages.length < (st.instructionsScannedUpTo || 0);
    if (!invalidated && st.instructionFingerprints.length > 0) {
      const checkLen = Math.min(st.instructionsScannedUpTo || 0, messages.length);
      for (let i = 0; i < checkLen; i++) {
        if (msgFingerprint(messages[i]) !== st.instructionFingerprints[i]) {
          invalidated = true;
          break;
        }
      }
    }
    if (invalidated) {
      st.instructionsScannedUpTo = 0;
      st.instructionFingerprints = [];
      st.activeInstructions = [];
      st.supersededInstructions = [];
    }
    if (!Array.isArray(st.supersededInstructions)) st.supersededInstructions = [];

    const markSuperseded = (instText) => {
      const low = String(instText || '').trim().toLowerCase();
      if (low && !st.supersededInstructions.includes(low)) {
        st.supersededInstructions.push(low);
      }
    };

    const start = Math.min(st.instructionsScannedUpTo || 0, messages.length);

    for (let i = start; i < messages.length; i++) {
      const m = messages[i];
      st.instructionFingerprints[i] = msgFingerprint(m);
      if (!m || m.role !== 'user') continue;
      const raw = String(m.text || '').trim();
      if (!raw || raw.length > 320) continue;

      const cancelMatch = raw.match(/(?:actually,?\s*)?(?:stop\s+using|no\s+longer\s+use|don't\s+use|do\s+not\s+use|switch\s+to)\s+(.{3,140})/i);
      if (cancelMatch) {
        const clause = cancelMatch[1].trim();
        const cancelTokens = tokenize(clause).slice(0, 3);
        const cancelSlot = extractInstructionSlot(clause);
        st.activeInstructions = st.activeInstructions.filter((inst) => {
          const low = inst.toLowerCase();
          const drop = (cancelSlot && extractInstructionSlot(inst) === cancelSlot) || cancelTokens.some((tok) => low.includes(tok));
          if (drop) markSuperseded(inst);
          return !drop;
        });
        const andFollow = clause.match(/\b(?:and|instead)\s+(.{3,100})$/i);
        let replacement = '';
        if (andFollow && !/^instead$/i.test(andFollow[1].trim())) {
          replacement = andFollow[1].trim();
        } else if (/^switch\s+to/i.test(cancelMatch[0])) {
          replacement = `Use ${clause.replace(/\s+instead[.!]?$/i, '').trim()}`;
        }
        if (replacement) {
          const repSlot = extractInstructionSlot(replacement);
          if (repSlot) {
            st.activeInstructions = st.activeInstructions.filter((prev) => {
              const drop = extractInstructionSlot(prev) === repSlot;
              if (drop) markSuperseded(prev);
              return !drop;
            });
          }
          st.activeInstructions.push(replacement);
        }
        continue;
      }

      const instMatch = raw.match(/(?:from\s+now\s+on,?\s*|always\s+|never\s+|keep\s+answers\s+|reply\s+in\s+|respond\s+in\s+|use\s+bullet\s+points|no\s+emojis)(.{0,180})/i);
      if (instMatch && !/\?$/.test(raw)) {
        const cleanInst = raw.replace(/^(?:from\s+now\s+on,?\s*)/i, '').trim();
        const slot = extractInstructionSlot(cleanInst);
        if (slot) {
          st.activeInstructions = st.activeInstructions.filter((prev) => {
            const drop = extractInstructionSlot(prev) === slot;
            if (drop) markSuperseded(prev);
            return !drop;
          });
        }
        if (!st.activeInstructions.includes(cleanInst)) {
          st.activeInstructions.push(cleanInst);
        }
      }
    }

    st.instructionsScannedUpTo = messages.length;
    if (st.activeInstructions.length > 8) {
      st.activeInstructions = st.activeInstructions.slice(-8);
    }
    return [...st.activeInstructions];
  }

  function detectCorrection(userText, history = [], state = null) {
    const raw = String(userText || '').trim();
    const st = state || getOrCreateState(null);

    const notXY = raw.match(/^(?:actually,?\s*|no,?\s*)?(?:i\s+meant\s+)?([a-zA-Z0-9_+#.-]+)\s*,\s*not\s+([a-zA-Z0-9_+#.-]+)/i);
    if (notXY) {
      const rec = { isCorrection: true, correctedTo: notXY[1].trim(), correctedFrom: notXY[2].trim(), raw };
      st.corrections = [...(st.corrections || []), rec].slice(-5);
      return rec;
    }

    const explicit = raw.match(/^(?:actually,?\s*|no,?\s+i\s+meant\s+|correction:\s*|wait,?\s+that'?s\s+wrong[,:\s]*)(.{3,180})/i);
    if (explicit) {
      const rec = { isCorrection: true, correctedTo: explicit[1].trim(), correctedFrom: '', raw };
      st.corrections = [...(st.corrections || []), rec].slice(-5);
      return rec;
    }

    return { isCorrection: false, correctedFrom: '', correctedTo: '', raw: '' };
  }

  function extractEntitiesFromHistory(history = []) {
    const recent = (history || []).slice(-6);
    const entities = [];
    const seen = new Set();

    for (let i = recent.length - 1; i >= 0; i--) {
      const m = recent[i];
      if (!m) continue;
      const text = String(m.text || '');

      if (/```[\s\S]*```/.test(text) && !seen.has('the code snippet above')) {
        seen.add('the code snippet above');
        entities.push({ type: 'code', label: 'the code snippet above' });
      }

      const numMatch = text.match(/(?:^|\s|=|\*\*)(\d+(?:\.\d+)?)(?:\*\*|\s|$)/);
      if (numMatch && m.role === 'assistant' && !seen.has(numMatch[1])) {
        seen.add(numMatch[1]);
        entities.push({ type: 'number', label: numMatch[1] });
      }

      const properMatches = text.match(/\b[A-Z][a-zA-Z0-9-]{2,24}(?:\s+[A-Z][a-zA-Z0-9-]{2,24})?\b/g) || [];
      for (const pm of properMatches) {
        if (/^(What|Who|Where|When|Why|How|Tell|Write|Make|Fix|The|This|That|Yes|No|Once|Here)$/.test(pm)) continue;
        if (!seen.has(pm)) {
          seen.add(pm);
          entities.push({ type: 'entity', label: pm });
          if (entities.length >= 6) break;
        }
      }
      if (entities.length >= 6) break;
    }
    return entities;
  }

  function detectIntentShift(userText, currentIntent = null, state = null) {
    const raw = String(userText || '').trim();
    if (PIVOT_PATTERN.test(raw)) {
      return { shifted: true, reason: 'explicit-pivot' };
    }
    const st = state || getOrCreateState(null);
    if (st.lastIntent && currentIntent && st.lastIntent !== currentIntent && currentIntent !== 'casual') {
      const curTokens = tokenize(raw);
      const prevSet = new Set(st.lastTopicTokens || []);
      const overlap = curTokens.some((t) => prevSet.has(t));
      if (!overlap && !ANAPHORA_PATTERN.test(raw)) {
        return { shifted: true, reason: `domain-shift:${st.lastIntent}->${currentIntent}` };
      }
    }
    return { shifted: false, reason: '' };
  }

  function resolveContextualReferences(userText, history = [], state = null) {
    const raw = String(userText || '').trim();
    if (!raw || PIVOT_PATTERN.test(raw)) {
      return { resolvedText: raw, referencedEntities: [] };
    }

    if (!ANAPHORA_PATTERN.test(raw)) {
      return { resolvedText: raw, referencedEntities: [] };
    }

    const entities = extractEntitiesFromHistory(history);
    if (!entities.length) {
      return { resolvedText: raw, referencedEntities: [] };
    }

    let resolved = raw;
    const refs = [];

    if (/\b(the code above|above code)\b/i.test(resolved)) {
      const codeEnt = entities.find((e) => e.type === 'code');
      if (codeEnt) {
        refs.push(codeEnt.label);
        resolved = `${resolved} [context: ${codeEnt.label}]`;
      }
    } else if (/\b(multiply|divide|add|subtract|square|that number|that result)\b/i.test(resolved)) {
      const numEnt = entities.find((e) => e.type === 'number');
      if (numEnt) {
        refs.push(numEnt.label);
        resolved = `${resolved} [context: ${numEnt.label}]`;
      }
    } else {
      const primary = entities.find((e) => e.type === 'entity') || entities[0];
      if (primary) {
        refs.push(primary.label);
        resolved = `${resolved} [context: ${primary.label}]`;
      }
    }

    return { resolvedText: resolved, referencedEntities: refs };
  }

  function retrieveRelevantHistory(query, olderMessages = [], { topK = 3, maxChars = 650 } = {}) {
    const q = String(query || '').trim();
    if (!q || !Array.isArray(olderMessages) || olderMessages.length === 0) return [];

    const memApi = root && root.PrismBotMemory ? root.PrismBotMemory : null;
    const qVec = memApi ? memApi.computeEmbedding(q) : null;
    const qTokens = tokenize(q);

    const scored = [];
    for (let i = 0; i < olderMessages.length; i++) {
      const m = olderMessages[i];
      if (!m || !m.text) continue;
      const txt = String(m.text).replace(/\s+/g, ' ').trim();
      if (!txt) continue;

      let score = 0;
      if (memApi && qVec) {
        let cached = msgEmbeddingCache.get(m);
        if (!cached || cached.len !== txt.length || cached.head !== txt.slice(0, 32)) {
          cached = { len: txt.length, head: txt.slice(0, 32), vec: memApi.computeEmbedding(txt) };
          msgEmbeddingCache.set(m, cached);
        }
        score = memApi.cosineSimilarity(qVec, cached.vec) * 0.65;
      }
      if (qTokens.length > 0) {
        const lower = txt.toLowerCase();
        const hits = qTokens.filter((t) => lower.includes(t)).length;
        score += (hits / qTokens.length) * 0.5;
      }
      if (score >= 0.25) {
        scored.push({ role: m.role, text: txt.slice(0, 240), score, index: i });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    const picked = [];
    let chars = 0;
    for (const item of scored) {
      if (picked.length >= topK) break;
      if (picked.length > 0 && chars + item.text.length > maxChars) continue;
      picked.push(item);
      chars += item.text.length;
    }
    return picked;
  }

  function extractCodingConstraints(messages = []) {
    const recent = (messages || []).slice(-12);
    let language = null;
    const interfaces = [];
    const constraints = [];
    const seenIfaces = new Set();
    const seenConstraints = new Set();

    const langPatterns = [
      ['python', /\bpython\b|```(?:py|python)\b|\bdef\s+\w+\s*\(/i],
      ['typescript', /\btypescript\b|```(?:ts|typescript|tsx)\b|\binterface\s+[A-Z]\w*/i],
      ['javascript', /\bjavascript\b|```(?:js|javascript|jsx)\b|\bfunction\s+\w+\s*\(/i],
      ['sql', /\bsql\b|```sql\b|\bSELECT\b[\s\S]{1,80}\bFROM\b/i],
      ['html', /\bhtml\b|```html\b|<\/?[a-z]+[^>]*>/i],
      ['css', /\bcss\b|```css\b/i],
      ['rust', /\brust\b|```rust\b|\bfn\s+\w+\s*\(/i],
      ['go', /\bgolang\b|```go\b|\bfunc\s+\w+\s*\(/i],
    ];

    for (const m of recent) {
      if (!m || !m.text) continue;
      const txt = String(m.text);

      for (const [langName, pat] of langPatterns) {
        if (pat.test(txt)) {
          language = langName;
          break;
        }
      }

      const sigPatterns = [
        /\bdef\s+[a-zA-Z_]\w*\s*\([^)\n]{0,100}\)/g,
        /\bfunction\s+[a-zA-Z_]\w*\s*\([^)\n]{0,100}\)/g,
        /\b(?:interface|class)\s+[A-Z]\w*(?:\s+extends\s+\w+)?/g,
        /\bCREATE\s+TABLE\s+[a-zA-Z_]\w*\s*\([^)\n]{0,120}\)/gi,
      ];
      for (const sp of sigPatterns) {
        for (const match of txt.matchAll(sp)) {
          const sig = match[0].replace(/\s+/g, ' ').trim();
          if (sig && !seenIfaces.has(sig)) {
            seenIfaces.add(sig);
            interfaces.push(sig);
          }
        }
      }

      if (m.role === 'user') {
        const constraintMatches = txt.match(
          /\b(?:no\s+external\s+(?:dependencies|libraries|packages)|without\s+external\s+(?:dependencies|libraries)|standard\s+library\s+only|pure\s+functions?|do\s+not\s+change\s+(?:the\s+)?(?:signature|interface|api)|keep\s+(?:the\s+)?(?:same\s+)?(?:signature|interface|api)|preserve\s+[^.!?\n]{3,60}|immutable|O\([^)]+\))/gi
        );
        if (constraintMatches) {
          for (const cm of constraintMatches) {
            const c = cm.trim();
            if (!seenConstraints.has(c.toLowerCase())) {
              seenConstraints.add(c.toLowerCase());
              constraints.push(c);
            }
          }
        }
      }
    }

    return {
      language,
      interfaces: interfaces.slice(-5),
      constraints: constraints.slice(-5),
    };
  }

  function assembleConversationContext(
    chat,
    userText,
    { route = null, keepRecent = 6, maxSummaryChars = 900, maxRetrievedChars = 650 } = {}
  ) {
    const msgs = Array.isArray(chat?.messages) ? chat.messages : [];
    const nonEmptyMsgs = msgs.filter((m) => m && String(m.text || '').trim().length > 0);
    const trimmedUser = String(userText || '').trim();
    const lastNonEmpty = nonEmptyMsgs[nonEmptyMsgs.length - 1];
    const hasTrailingCurrentUser =
      lastNonEmpty && lastNonEmpty.role === 'user' && String(lastNonEmpty.text || '').trim() === trimmedUser;
    const history = hasTrailingCurrentUser ? nonEmptyMsgs.slice(0, -1) : nonEmptyMsgs;
    const state = getOrCreateState(chat);

    const activeInstructions = extractActiveInstructions(nonEmptyMsgs, state);
    if (Array.isArray(state.supersededInstructions) && state.supersededInstructions.length > 0 && Array.isArray(state.summaryLines)) {
      const supSet = new Set(state.supersededInstructions);
      state.summaryLines = state.summaryLines.filter((line) => {
        const body = line.replace(/^- User:\s*/i, '').trim().toLowerCase();
        return !supSet.has(body);
      });
    }
    const summaryInfo = updateIncrementalSummary(chat, { keepRecent, maxSummaryChars });
    const latestCorrection = detectCorrection(userText, history, state);
    const shiftInfo = detectIntentShift(userText, route?.intent || null, state);
    const refInfo = shiftInfo.shifted
      ? { resolvedText: String(userText || '').trim(), referencedEntities: [] }
      : resolveContextualReferences(userText, history, state);

    const recentMessages = nonEmptyMsgs.slice(-keepRecent);
    const olderMessages = nonEmptyMsgs.length > keepRecent ? nonEmptyMsgs.slice(0, -keepRecent) : [];
    const retrievedMessages = shiftInfo.shifted
      ? []
      : retrieveRelevantHistory(refInfo.resolvedText || userText, olderMessages, { topK: 3, maxChars: maxRetrievedChars });
    const codingContext = extractCodingConstraints(nonEmptyMsgs);

    state.lastIntent = route?.intent || state.lastIntent;
    state.lastTopicTokens = tokenize(userText).slice(0, 8);

    return {
      resolvedUserText: refInfo.resolvedText,
      referencedEntities: refInfo.referencedEntities,
      rollingSummary: summaryInfo.summary,
      processedDelta: summaryInfo.processedDelta,
      activeInstructions,
      corrections: [...(state.corrections || [])],
      latestCorrection,
      retrievedMessages,
      recentMessages,
      codingContext,
      intentShifted: shiftInfo.shifted,
      shiftReason: shiftInfo.reason,
    };
  }

  return {
    getOrCreateState,
    updateIncrementalSummary,
    extractActiveInstructions,
    extractCodingConstraints,
    detectCorrection,
    resolveContextualReferences,
    detectIntentShift,
    retrieveRelevantHistory,
    assembleConversationContext,
  };
});
