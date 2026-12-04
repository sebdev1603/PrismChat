(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.PrismBotReasoning = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const THINKING_MODES = ['fast', 'balanced', 'deep'];

  function normalizeMode(mode) {
    const m = String(mode || 'balanced').toLowerCase().trim();
    return THINKING_MODES.includes(m) ? m : 'balanced';
  }

  /**
   * Computes an adaptive inference budget from task route and user thinking mode.
   */
  function computeReasoningBudget(route = {}, mode = 'balanced') {
    const normalizedMode = normalizeMode(mode);
    const complexity = route?.complexity || 'medium';
    const intent = route?.intent || 'factual';
    const skipModel = Boolean(route?.skipModel);

    if (skipModel) {
      return {
        mode: normalizedMode,
        effectiveMode: 'deterministic',
        maxTurns: 0,
        maxTokens: 0,
        decompose: false,
        verify: false,
        maxVerificationPasses: 0,
        showPrivateTrace: false,
      };
    }

    if (normalizedMode === 'fast') {
      const toolHeavy = intent === 'mathematics' || intent === 'factual';
      return {
        mode: 'fast',
        effectiveMode: 'fast',
        maxTurns: toolHeavy ? 2 : 1,
        maxTokens: 384,
        decompose: false,
        verify: false,
        maxVerificationPasses: 0,
        showPrivateTrace: false,
      };
    }

    if (normalizedMode === 'deep') {
      if (intent === 'casual' && complexity === 'trivial') {
        return {
          mode: 'deep',
          effectiveMode: 'fast',
          maxTurns: 1,
          maxTokens: 384,
          decompose: false,
          verify: false,
          maxVerificationPasses: 0,
          showPrivateTrace: false,
        };
      }
      return {
        mode: 'deep',
        effectiveMode: 'deep',
        maxTurns: 4,
        maxTokens: 1536,
        decompose: true,
        verify: true,
        maxVerificationPasses: 1,
        showPrivateTrace: false,
      };
    }

    // Balanced mode: adapt compute to task complexity & intent
    if (intent === 'casual' || complexity === 'trivial' || complexity === 'low') {
      return {
        mode: 'balanced',
        effectiveMode: 'fast',
        maxTurns: 2,
        maxTokens: 512,
        decompose: false,
        verify: false,
        maxVerificationPasses: 0,
        showPrivateTrace: false,
      };
    }

    if (complexity === 'high') {
      return {
        mode: 'balanced',
        effectiveMode: 'deep',
        maxTurns: 4,
        maxTokens: 1536,
        decompose: true,
        verify: true,
        maxVerificationPasses: 1,
        showPrivateTrace: false,
      };
    }

    // Medium complexity
    const verifyMid = ['mathematics', 'coding', 'reasoning', 'document_analysis'].includes(intent);
    return {
      mode: 'balanced',
      effectiveMode: 'balanced',
      maxTurns: 3,
      maxTokens: 1024,
      decompose: false,
      verify: verifyMid,
      maxVerificationPasses: verifyMid ? 1 : 0,
      showPrivateTrace: false,
    };
  }

  /**
   * Decomposes multi-part or complex problems into concise sub-steps without fabricating answers.
   */
  function decomposeProblem(userText = '', route = {}, budget = {}) {
    const raw = String(userText || '').trim();
    const shouldDecompose = Boolean(budget?.decompose);
    if (!shouldDecompose || !raw) {
      return { shouldDecompose: false, subproblems: [] };
    }

    // 1. Explicit numbered items or multi-sentence questions
    const numbered = raw
      .split(/\n?\s*(?:\d+[.)]|[-*])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 6);
    if (numbered.length >= 2) {
      return { shouldDecompose: true, subproblems: numbered.slice(0, 4) };
    }

    const questionParts = raw
      .split(/(?<=[?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 6);
    if (questionParts.length >= 2) {
      return { shouldDecompose: true, subproblems: questionParts.slice(0, 4) };
    }

    const clauseParts = raw
      .split(/\b(?:and\s+also|then\s+|;\s*)\b/i)
      .map((s) => s.trim())
      .filter((s) => s.length > 8);
    if (clauseParts.length >= 2) {
      return { shouldDecompose: true, subproblems: clauseParts.slice(0, 4) };
    }

    // 2. Domain-specific structured sub-steps for single-clause complex tasks
    const intent = route?.intent || 'reasoning';
    const domainSteps = {
      coding: [
        'Clarify inputs, constraints, and edge cases',
        'Write clean, runnable code',
        'Verify edge cases and complexity briefly',
      ],
      mathematics: [
        'Extract known values and target unknown',
        'Use <tool name="calc"> or <tool name="solve"> for exact arithmetic',
        'Present clear step-by-step explanation',
      ],
      document_analysis: [
        'Identify relevant sections or columns from the attached data',
        'Extract exact figures and patterns',
        'Synthesize direct findings',
      ],
      reasoning: [
        'Identify core premises and constraints',
        'Evaluate trade-offs or causal links',
        'State a clear, well-supported conclusion',
      ],
    };

    const steps = domainSteps[intent] || [
      'Identify the core question',
      'Ground the answer in verified facts or tools',
      'Provide a concise, clear explanation',
    ];
    return { shouldDecompose: true, subproblems: steps };
  }

  function planReasoning({ userText = '', route = {}, mode = 'balanced' } = {}) {
    const budget = computeReasoningBudget(route, mode);
    const decomposition = decomposeProblem(userText, route, budget);

    const lines = [
      `Reasoning Budget: ${budget.effectiveMode.toUpperCase()} (requested: ${budget.mode}).`,
      'Keep any private scratchpad strictly inside <think>...</think> tags and never include raw <think> or <tool> tags in the final answer.',
      'Never fabricate reasoning steps, numbers, or source URLs; use <tool> tags when exact calculation or lookup is needed.',
      'Give a clear, well-structured explanation directly answering the user.',
    ];

    if (decomposition.shouldDecompose && decomposition.subproblems.length > 0) {
      lines.push(
        'Work through these sub-steps cleanly:\n' +
          decomposition.subproblems.map((s, i) => `${i + 1}. ${s}`).join('\n')
      );
    }

    return {
      mode: budget.mode,
      budget,
      decomposition,
      promptGuidance: lines.join('\n'),
    };
  }

  /**
   * Strips private <think> traces, unclosed tags, and <tool> tags from user-facing output.
   */
  function sanitizePublicAnswer(rawText = '') {
    let text = String(rawText || '');
    text = text.replace(/<think>[\s\S]*?<\/think>/gi, '');
    text = text.replace(/<think>[\s\S]*$/gi, '');
    text = text.replace(/<\/think>/gi, '');
    text = text.replace(/<tool\b[^>]*>[\s\S]*?<\/tool>/gi, '');
    text = text.replace(/<tool_call\b[^>]*>[\s\S]*?<\/tool_call>/gi, '');
    text = text.replace(/<tool_result\b[^>]*>[\s\S]*?<\/tool_result>/gi, '');
    text = text.replace(/^\s*(?:Internal reasoning|Private thought|Scratchpad)\s*:\s*/i, '');
    return text.trim();
  }

  /**
   * Deterministic selective answer verification (zero extra LLM calls when valid).
   */
  function verifyAnswer({
    userText = '',
    answer = '',
    route = {},
    localTools = [],
    webData = null,
    attachmentReports = [],
    budget = {},
    decomposition = {},
  } = {}) {
    const issues = [];
    const rawAnswer = String(answer || '');
    const cleaned = sanitizePublicAnswer(rawAnswer);

    if (/<\/?think>/i.test(rawAnswer) || /<tool\b[^>]*>/i.test(rawAnswer)) {
      issues.push({ code: 'leaked-private-trace', message: 'Public answer contained raw <think> or <tool> tags.' });
    }

    // 1. Coding check: balanced fenced code blocks
    const fenceCount = (cleaned.match(/```/g) || []).length;
    if (fenceCount % 2 !== 0) {
      issues.push({ code: 'unclosed-code-fence', message: 'Code block fence ``` is unclosed.' });
    }

    // 2. Web grounding check: no fabricated external URLs
    const citedUrls = cleaned.match(/https?:\/\/[^\s)>\]"']+/gi) || [];
    if (citedUrls.length > 0) {
      const allowedUrls = new Set(
        [
          ...(webData?.sources || []).map((s) => s?.uri || s?.url).filter(Boolean),
          ...(String(userText).match(/https?:\/\/[^\s)>\]"']+/gi) || []),
        ].map((u) => u.replace(/[.,;!?]+$/, ''))
      );
      if (webData || route?.needsWebSearch) {
        for (const u of citedUrls) {
          const norm = u.replace(/[.,;!?]+$/, '');
          if (!allowedUrls.has(norm)) {
            issues.push({ code: 'fabricated-url', message: `Cited URL not found in verified sources: ${norm}` });
            break;
          }
        }
      }
    }

    // 3. Deterministic math/tool consistency check
    if (Array.isArray(localTools) && localTools.length > 0) {
      for (const t of localTools) {
        const resStr = String(t?.result || '').trim();
        const rhsMatch = resStr.match(/(?:=|→)\s*\$?([-+]?\d+(?:\.\d+)?)\s*(?:[°a-zA-Z%/]*)$/);
        const numMatch = rhsMatch || (/^\s*[-+]?\d+(?:\.\d+)?\s*$/.test(resStr) ? resStr.match(/[-+]?\d+(?:\.\d+)?/) : null);
        if (numMatch && cleaned.length > 0) {
          const expectedNum = numMatch[1] || numMatch[0];
          const normalizedCleaned = cleaned.replace(/,/g, '');
          if (!normalizedCleaned.includes(expectedNum)) {
            const answerNums = normalizedCleaned.match(/[-+]?\d+(?:\.\d+)?/g) || [];
            if (answerNums.length > 0) {
              issues.push({
                code: 'tool-mismatch',
                message: `Answer omitted or altered verified ${t.tool} result (${expectedNum}).`,
              });
              break;
            }
          }
        }
      }
    }

    // 4. Multi-part completeness check
    if (decomposition?.shouldDecompose && (decomposition.subproblems?.length || 0) >= 2 && cleaned.length < 30) {
      issues.push({ code: 'too-short', message: 'Answer is too brief for a multi-part decomposed question.' });
    }

    const needsRevision = issues.length > 0;
    const revisionPrompt = needsRevision
      ? `Please fix the following issue(s) in your previous response without exposing any private reasoning traces:\n` +
        issues.map((iss) => `- ${iss.message}`).join('\n') +
        `\nProvide the corrected, complete final answer.`
      : '';

    return {
      passed: !needsRevision,
      issues,
      needsRevision,
      revisionPrompt,
    };
  }

  return {
    THINKING_MODES,
    computeReasoningBudget,
    decomposeProblem,
    planReasoning,
    sanitizePublicAnswer,
    verifyAnswer,
  };
});
