(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.PrismBotRouter = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const INTENTS = [
    'casual',
    'factual',
    'reasoning',
    'mathematics',
    'coding',
    'creative',
    'document_analysis',
  ];

  function scoreSingleMessage(text, hasAttachments = false) {
    const raw = String(text || '').trim();
    const lower = raw.toLowerCase();
    const scores = {
      casual: 0,
      factual: 0,
      reasoning: 0,
      mathematics: 0,
      coding: 0,
      creative: 0,
      document_analysis: 0,
    };
    const reasons = [];

    if (!raw) {
      scores.casual = 1;
      return { scores, reasons };
    }

    // 1. Structural & Syntactic Signals
    if (/```[\s\S]*```/.test(raw) || /`[^`]+`/.test(raw)) {
      scores.coding += 2.6;
      reasons.push('code-formatting');
    }
    if (/(?:=>|\bfunction\s*\w*\s*\(|\bdef\s+\w+\s*\(|\bclass\s+\w+|\bconst\s+\w+\s*=|\blet\s+\w+\s*=|\bimport\s+\w+|\bSELECT\s+.+\s+FROM\b|\bTraceback\b|Error:\s|\bat\s+\S+:\d+:\d+)/i.test(raw)) {
      scores.coding += 2.8;
      reasons.push('code-syntax');
    }
    if (/\b(code|debug|refactor|function|algorithm|typescript|javascript|python|rust|sql|html|css|regex|api|endpoint|bug|compile|runtime|unit test|edge cases?)\b/i.test(lower)) {
      scores.coding += 1.6;
      reasons.push('coding-domain');
    }

    // Mathematics: expressions, equations, conversions, math concepts
    if (/(?:^|\s)[+-]?\d+(?:\.\d+)?\s*(?:[+\-*/^%×÷=])\s*[+-]?\d+(?:\.\d+)?/.test(raw) || /\b\d*\s*[xyz]\s*[+\-*/^]\s*\d+\s*=\s*-?\d+/i.test(raw)) {
      scores.mathematics += 3.0;
      reasons.push('math-expression');
    }
    if (/\b(calculate|compute|solve|sum|average|mean|median|factorial|prime|fibonacci|percentage|percent|compound interest|roman numeral|leap year|convert\s+\d+|sqrt|derivative|integral|matrix|equation|algebra|probability)\b/i.test(lower)) {
      scores.mathematics += 2.0;
      reasons.push('math-intent');
    }

    // Document / Tabular Analysis: attachments, CSV/JSON structure, long pasted text, structural references
    if (hasAttachments) {
      scores.document_analysis += 3.2;
      reasons.push('has-attachments');
    }
    const lineCount = raw.split(/\r?\n/).length;
    if ((lineCount >= 4 && /[,;\t|]/.test(raw)) || (raw.startsWith('{') && raw.endsWith('}')) || (raw.startsWith('[') && raw.endsWith(']'))) {
      scores.document_analysis += 2.6;
      reasons.push('structured-payload');
    }
    if (raw.length > 350 && lineCount >= 5 && scores.coding < 2) {
      scores.document_analysis += 1.8;
      reasons.push('long-document-text');
    }
    if (/\b(document|csv|json|spreadsheet|table|column|row|dataset|file|attachment|pdf|report|excerpt|paragraph|section|summarize|key findings|trends?|anomal)\b/i.test(lower)) {
      scores.document_analysis += 1.8;
      reasons.push('document-domain');
    }

    // Creative Writing
    if (/\b(write\s+(?:a|an|me)?\s*(?:short\s+)?(?:story|poem|haiku|sonnet|essay|script|dialogue|song|lyrics|tale|letter|blog post)|creative|fiction|character|plot|metaphor|twist|tone|narrative|imagine|brainstorm\s+\d+\s+ideas)\b/i.test(lower)) {
      scores.creative += 2.8;
      reasons.push('creative-framing');
    }

    // Reasoning & Deep Analysis
    if (/\b(why|how\s+(?:does|do|can|would|should)|compare|contrast|trade-?offs?|pros\s+and\s+cons|evaluate|analyze|analyse|deduce|infer|syllogism|logic|paradox|explain\s+(?:each\s+step|intuitively|in\s+depth|why)|what\s+if|implications?)\b/i.test(lower)) {
      scores.reasoning += 2.1;
      reasons.push('reasoning-structure');
    }

    // Factual Questions
    if (/^(?:who|what|when|where|which|name\s+the|define|what\s+is\s+the\s+(?:capital|population|ceo|founder|date|meaning))\b/i.test(lower) || (raw.endsWith('?') && raw.length < 140 && scores.mathematics < 2 && scores.coding < 2 && scores.reasoning < 1.5 && scores.casual < 2)) {
      scores.factual += 2.0;
      reasons.push('factual-interrogative');
    }
    if (/\b(latest|news|current|today|202\d|history\s+of|who\s+invented|capital\s+of|population\s+of|president\s+of|ceo\s+of)\b/i.test(lower)) {
      scores.factual += 1.6;
      reasons.push('factual-entity');
    }

    // Casual Conversation
    if (/^(?:(?:hi|hello|hey|yo|sup),?\s+)?(?:good\s+(?:morning|afternoon|evening)|how\s+are\s+you|how(?:'s|\s+is)\s+(?:it|your\s+day)\s+going|what'?s\s+(?:up|new)|are\s+you\s+there)[!.,?\s]*$/i.test(lower) || /^(?:hi|hello|hey|yo|sup|thanks|thank\s+you|ok|okay|cool|nice|lol|haha|bye|goodbye)[!.,?\s]*$/i.test(lower)) {
      scores.casual += 3.5;
      reasons.push('casual-greeting');
    } else if (raw.split(/\s+/).length <= 5 && !raw.includes('?') && scores.coding === 0 && scores.mathematics === 0 && scores.document_analysis === 0 && scores.creative === 0) {
      scores.casual += 1.5;
      reasons.push('short-conversational');
    }

    return { scores, reasons };
  }

  function inferHistoryIntent(history = []) {
    const recent = (history || []).slice(-6);
    const agg = {
      casual: 0,
      factual: 0,
      reasoning: 0,
      mathematics: 0,
      coding: 0,
      creative: 0,
      document_analysis: 0,
    };
    let hasRecentAttachments = false;

    for (let i = 0; i < recent.length; i++) {
      const msg = recent[i];
      if (!msg) continue;
      const weight = 0.6 + (i / Math.max(1, recent.length)) * 0.6;
      const msgHasAtt = Array.isArray(msg.attachments) && msg.attachments.length > 0;
      if (msgHasAtt) hasRecentAttachments = true;
      const { scores } = scoreSingleMessage(msg.text || '', msgHasAtt);
      for (const k of INTENTS) {
        agg[k] += scores[k] * weight;
      }
    }

    let best = null;
    let bestScore = 0;
    for (const k of INTENTS) {
      if (k === 'casual') continue;
      if (agg[k] > bestScore) {
        bestScore = agg[k];
        best = k;
      }
    }
    return {
      historyIntent: bestScore >= 1.2 ? best : null,
      historyScore: bestScore,
      hasRecentAttachments,
    };
  }

  function detectFollowUpSignals(userText) {
    const raw = String(userText || '').trim();
    const lower = raw.toLowerCase();
    const words = raw.split(/\s+/).filter(Boolean);
    const hasAnaphora = /\b(it|its|that|this|these|those|them|above|previous|same|former|latter)\b/i.test(lower);
    const hasContinuation = /^(?:why|how|and\s+|now\s+|also\s+|but\s+|make\s+it|do\s+the\s+same|fix\s+|optimize|refactor|explain|shorter|longer|darker|lighter|faster|slower|simpler|add\s+|change\s+|in\s+python|in\s+javascript|what\s+about|what\s+stands\s+out)/i.test(lower);
    const isShort = words.length <= 14;
    return {
      isFollowUp: hasContinuation || (hasAnaphora && isShort),
      isWhyFollowUp: /^why\b[?!.\s]*$/i.test(lower) || /\bwhy\s+(?:is|does|did|would)\s+(?:that|it)\b/i.test(lower),
      hasAnaphora,
      hasContinuation,
    };
  }

  function classifyIntent(userText, context = {}) {
    const history = Array.isArray(context.history) ? context.history : [];
    const hasCurrentAttachments = Array.isArray(context.attachments) && context.attachments.length > 0;
    const { scores, reasons } = scoreSingleMessage(userText, hasCurrentAttachments);
    const { historyIntent, hasRecentAttachments } = inferHistoryIntent(history);
    const followUp = detectFollowUpSignals(userText);

    let contextInherited = false;
    const adjusted = { ...scores };

    if (followUp.isFollowUp && historyIntent) {
      if (followUp.isWhyFollowUp && historyIntent === 'factual') {
        adjusted.reasoning += 3.0;
        contextInherited = true;
        reasons.push('context-why-to-reasoning');
      } else {
        const ownNonCasualMax = Math.max(
          ...INTENTS.filter((k) => k !== 'casual').map((k) => adjusted[k])
        );
        if (ownNonCasualMax < 2.2 || (followUp.hasAnaphora && adjusted[historyIntent] <= ownNonCasualMax)) {
          adjusted[historyIntent] += 2.8;
          contextInherited = true;
          reasons.push(`context-inherited:${historyIntent}`);
        }
      }
    } else if (hasRecentAttachments && /\b(column|row|field|value|trend|outlier|stand out|total|average|summary|file|data)\b/i.test(String(userText || ''))) {
      adjusted.document_analysis += 2.5;
      contextInherited = true;
      reasons.push('context-attachment-reference');
    }

    const ranked = INTENTS.map((k) => ({ intent: k, score: adjusted[k] })).sort((a, b) => b.score - a.score);
    const top = ranked[0];
    const second = ranked[1];

    const finalIntent = top.score > 0 ? top.intent : 'factual';
    const totalPositive = ranked.reduce((acc, r) => acc + Math.max(0, r.score), 0);
    const confidence = totalPositive > 0 ? Number(Math.min(0.99, Math.max(0.35, top.score / totalPositive)).toFixed(2)) : 0.4;

    return {
      intent: finalIntent,
      secondaryIntent: second && second.score > 0 ? second.intent : null,
      confidence,
      scores: adjusted,
      contextInherited,
      isFollowUp: followUp.isFollowUp,
      reasons,
    };
  }

  function estimateComplexity(userText, intentInfo, context = {}) {
    const raw = String(userText || '').trim();
    const words = raw.split(/\s+/).filter(Boolean).length;
    let score = 0.15;

    if (words > 12) score += 0.15;
    if (words > 35) score += 0.2;
    if (words > 80) score += 0.15;

    const multiConstraint = /\b(and\s+also|edge\s+cases?|step\s+by\s+step|compare|trade-?offs?|with\s+tests?|handle\s+errors?|optimize|intuitively)\b/i.test(raw);
    if (multiConstraint) score += 0.2;

    if (intentInfo.intent === 'reasoning' || intentInfo.intent === 'coding' || intentInfo.intent === 'document_analysis') {
      score += 0.22;
    } else if (intentInfo.intent === 'casual') {
      score = Math.min(score, 0.2);
    }

    if (Array.isArray(context.attachments) && context.attachments.length > 0) {
      score += 0.2;
    }
    if (intentInfo.contextInherited) {
      score += 0.08;
    }

    score = Number(Math.min(1, Math.max(0, score)).toFixed(2));
    let complexity = 'low';
    if (score < 0.2) complexity = 'trivial';
    else if (score < 0.42) complexity = 'low';
    else if (score < 0.72) complexity = 'medium';
    else complexity = 'high';

    return { complexity, complexityScore: score };
  }

  function routeTask({
    userText = '',
    history = [],
    attachments = [],
    localTools = [],
    textUtilOut = '',
    attachmentReports = [],
    internetEnabled = false,
  } = {}) {
    const intentInfo = classifyIntent(userText, { history, attachments });
    const { complexity, complexityScore } = estimateComplexity(userText, intentInfo, { attachments });
    const lower = String(userText || '').toLowerCase();

    const hasDeterministicToolOutput =
      (Array.isArray(localTools) && localTools.length > 0) || Boolean(textUtilOut);
    const hasAttachmentReports = Array.isArray(attachmentReports) && attachmentReports.length > 0;

    const wantsDeepExplanation =
      intentInfo.intent === 'creative' ||
      intentInfo.secondaryIntent === 'creative' ||
      /\b(explain|why|intuitively|intuition|proof|prove|derive|step[- ]by[- ]step|compare|contrast|analyze|analyse|insight|stand\s+out|trends?|anomal|recommend|write\s+a|draft|compose|poem|haiku|metaphor|analogy|story|essay|email|blog|suggest|advice|how\s+should|what\s+does\s+that\s+mean|interpret|implications?|refactor|debug|also\s+(?:tell|give|write|explain|show|describe|list))\b/i.test(lower);
    const isMultiPart =
      /\?\s*\S|\b(?:and|then|also)\s+(?:(?:could|can|would)\s+you\s+)?(?:is|are|does|do|will|can|should|what|which|where|when|who|how|tell|give|write|show|describe|list|calculate|check|find|summari[sz]e)\b/i.test(lower);
    const simpleFileSummaryOnly =
      hasAttachmentReports &&
      !wantsDeepExplanation &&
      /^(?:summarize|profile|inspect|show)\s+(?:this|the)\s+(?:file|csv|json|document|attachment)\b/i.test(lower.trim());

    const skipModel =
      !isMultiPart && ((hasDeterministicToolOutput && !wantsDeepExplanation) || simpleFileSummaryOnly);

    const explicitWebCue = /(https?:\/\/|\bsearch\s+(?:for|about|the\s+web)\b|\blook\s+up\b|\bfind\s+online\b)/i.test(lower);
    const needsWebSearch = Boolean(
      internetEnabled &&
        !skipModel &&
        intentInfo.intent !== 'casual' &&
        (explicitWebCue ||
          intentInfo.intent === 'factual' ||
          (intentInfo.intent === 'reasoning' && /\b(latest|current|news|today|202\d|real-?world|population|gdp)\b/i.test(lower)))
    );

    let strategy = 'neural_fast';
    let modelTaskType = 'general';
    let taskTier = 'fast';
    let suggestedTemperature = 0.6;

    if (skipModel) {
      strategy = 'deterministic_tool';
      modelTaskType = 'general';
      taskTier = 'fast';
      suggestedTemperature = 0.2;
    } else if (intentInfo.intent === 'coding') {
      strategy = 'neural_coding';
      modelTaskType = 'coding';
      taskTier = 'strong';
      suggestedTemperature = 0.3;
    } else if (intentInfo.intent === 'reasoning' || intentInfo.intent === 'mathematics') {
      strategy = 'neural_reasoning';
      modelTaskType = 'reasoning';
      taskTier = 'strong';
      suggestedTemperature = intentInfo.intent === 'mathematics' ? 0.3 : 0.5;
    } else if (intentInfo.intent === 'document_analysis') {
      strategy = 'neural_document';
      modelTaskType = 'reasoning';
      taskTier = 'strong';
      suggestedTemperature = 0.4;
    } else if (intentInfo.intent === 'creative') {
      strategy = 'neural_creative';
      modelTaskType = 'general';
      taskTier = complexity === 'low' || complexity === 'trivial' ? 'fast' : 'strong';
      suggestedTemperature = 0.85;
    } else if (intentInfo.intent === 'factual') {
      strategy = complexity === 'high' ? 'neural_reasoning' : 'neural_fast';
      modelTaskType = complexity === 'high' ? 'reasoning' : 'general';
      taskTier = complexity === 'high' ? 'strong' : 'fast';
      suggestedTemperature = 0.4;
    } else {
      strategy = 'neural_fast';
      modelTaskType = 'general';
      taskTier = 'fast';
      suggestedTemperature = 0.7;
    }

    return {
      intent: intentInfo.intent,
      secondaryIntent: intentInfo.secondaryIntent,
      confidence: intentInfo.confidence,
      complexity,
      complexityScore,
      strategy,
      skipModel,
      taskTier,
      modelTaskType,
      needsWebSearch,
      contextInherited: intentInfo.contextInherited,
      isFollowUp: intentInfo.isFollowUp,
      suggestedTemperature,
      reasons: intentInfo.reasons,
    };
  }

  return {
    INTENTS,
    classifyIntent,
    estimateComplexity,
    routeTask,
  };
});
