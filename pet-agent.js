/* ==========================================================================
   PrismChat — Specialized AI Pet Designer Agent
   Multi-stage agent pipeline:
     1. vision    — Forensic Vision Analyst (extracts structured brief from photo)
     2. blueprint — Character Architect (designs proportions, palette & prompt)
     3. artwork   — Raster Image Gen or Master SVG Character Artist (with <g data-part>)
     4. verify    — Offscreen Canvas Verification + 1 automatic self-repair pass
   ========================================================================== */

(() => {
  'use strict';

  const RASTER_IMAGE_MODELS = [
    'gemini-2.5-flash-image',
    'gemini-3.5-flash-image',
    'gemini-2.0-flash-exp-image-generation',
  ];

  const STYLE_DESCRIPTIONS = {
    accurate:
      'Photorealistic, lifelike studio character portrait with realistic proportions, anatomy, rich textures, and natural lighting',
    illustrated:
      'High-detail anime and digital character illustration with crisp cel-shaded linework, expressive silhouette, and layered shading',
    render3d:
      'Clean stylized 3D character render with volumetric radial shading, soft global illumination, tactile materials, and studio rim light',
    pixel:
      'Crisp 32-bit pixel art character sprite with clean stepped pixel edges, distinct silhouette, and vivid palette shading',
    stylized:
      'Handcrafted animated companion mascot with expressive proportions, readable silhouette, soft shading, and subject-specific details',
  };

  function safeParseJson(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    try {
      return JSON.parse(trimmed);
    } catch {
      let svgExtracted = '';
      let repaired = trimmed.replace(
        /"svgMarkup"\s*:\s*(['"])([\s\S]*?<\/svg>)\s*\1/i,
        (_, _q, svgBody) => {
          svgExtracted = svgBody.replace(/\\"/g, '"').replace(/\\n/g, ' ').trim();
          return '"svgMarkup": "__SVG_PLACEHOLDER__"';
        }
      );
      repaired = repaired.replace(/,\s*([}\]])/g, '$1').replace(/\r?\n/g, ' ');
      try {
        const parsed = JSON.parse(repaired);
        if (parsed && typeof parsed === 'object') {
          if (svgExtracted && parsed.svgMarkup === '__SVG_PLACEHOLDER__') {
            parsed.svgMarkup = svgExtracted;
          }
          return parsed;
        }
      } catch {
        return null;
      }
      return null;
    }
  }

  function extractJsonBlock(rawText) {
    if (!rawText || typeof rawText !== 'string') return null;
    const petFence = rawText.match(/```pet-character\s*([\s\S]*?)```/i);
    if (petFence) {
      const parsed = safeParseJson(petFence[1]);
      if (parsed && typeof parsed === 'object') return parsed;
    }
    const jsonFence = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (jsonFence) {
      const parsed = safeParseJson(jsonFence[1]);
      if (parsed && typeof parsed === 'object') return parsed;
    }
    const start = rawText.indexOf('{');
    const end = rawText.lastIndexOf('}');
    if (start !== -1 && end > start) {
      const parsed = safeParseJson(rawText.slice(start, end + 1));
      if (parsed && typeof parsed === 'object') return parsed;
    }
    return null;
  }

  function extractSvgMarkup(rawText) {
    if (!rawText || typeof rawText !== 'string') return '';
    const jsonObj = extractJsonBlock(rawText);
    if (jsonObj && typeof jsonObj.svgMarkup === 'string' && /<svg[\s>]/i.test(jsonObj.svgMarkup)) {
      return jsonObj.svgMarkup.trim();
    }
    const svgFence = rawText.match(/```(?:svg|xml|html)?\s*(<svg[\s\S]*?<\/svg>)\s*```/i);
    if (svgFence) return svgFence[1].trim();
    const direct = rawText.match(/<svg\b[\s\S]*?<\/svg>/i);
    return direct ? direct[0].trim() : '';
  }

  function pickVisionOpenAiModel(runtime) {
    const prov = runtime.OPENAI_PROVIDERS?.[runtime.openaiProvider] || runtime.OPENAI_PROVIDERS?.openrouter;
    const provModels = prov?.models || [];
    const selected = runtime.models?.find((m) => m.id === runtime.selectedModel && m.provider === 'openai');
    if (selected?.vision) return selected.id;
    const visionModel = provModels.find((m) => m.vision);
    if (visionModel) return visionModel.id;
    if (runtime.openaiProvider === 'openrouter') return 'google/gemma-4-31b-it:free';
    if (runtime.openaiProvider === 'openai') return 'gpt-4o-mini';
    return selected?.id || provModels[0]?.id || 'openrouter/free';
  }

  function pickTextOpenAiModel(runtime) {
    const prov = runtime.OPENAI_PROVIDERS?.[runtime.openaiProvider] || runtime.OPENAI_PROVIDERS?.openrouter;
    const provModels = prov?.models || [];
    const selected = runtime.models?.find((m) => m.id === runtime.selectedModel && m.provider === 'openai');
    return selected?.id || provModels[0]?.id || 'openrouter/free';
  }

  function pickGeminiTextModel(runtime) {
    if (
      runtime.selectedModel &&
      runtime.selectedModel !== 'auto' &&
      !runtime.models?.find((m) => m.id === runtime.selectedModel && m.provider === 'openai')
    ) {
      return runtime.selectedModel;
    }
    return 'gemini-3.5-flash-lite';
  }

  async function callAgentLlm({ systemPrompt, userPrompt, images = [], temperature = 0.4, maxTokens = 2048, runtime }) {
    const hasImages = Array.isArray(images) && images.length > 0;
    const authMode = runtime.authMode;

    if (authMode === 'guest' && !runtime.guestLive) {
      return '';
    }

    try {
      if (authMode === 'apikey' || authMode === 'google') {
        const primary = pickGeminiTextModel(runtime);
        const candidates = primary === 'gemini-3.5-flash-lite' ? [primary] : [primary, 'gemini-3.5-flash-lite'];
        for (const modelId of candidates) {
          const endpoint = `${runtime.GEMINI_API_BASE}/models/${encodeURIComponent(modelId)}:generateContent`;
          const { url, headers } = runtime.buildGeminiRequest(endpoint);
          const parts = [];
          if (hasImages) {
            for (const img of images) {
              if (img?.dataBase64 && img?.mimeType) {
                parts.push({ inlineData: { mimeType: img.mimeType, data: img.dataBase64 } });
              }
            }
          }
          parts.push({ text: userPrompt });
          const resp = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [{ role: 'user', parts }],
              generationConfig: { temperature, maxOutputTokens: maxTokens },
            }),
          });
          if (resp.ok) {
            const data = await resp.json();
            const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
            if (text.trim()) return text;
          }
        }
        return '';
      }

      if (authMode === 'openai') {
        const prov = runtime.OPENAI_PROVIDERS?.[runtime.openaiProvider] || runtime.OPENAI_PROVIDERS?.openrouter;
        const baseUrl = (runtime.openaiBaseUrl || prov?.baseUrl || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
        const apiKey = runtime.openaiApiKey || '';
        const chosenModel = hasImages ? pickVisionOpenAiModel(runtime) : pickTextOpenAiModel(runtime);
        const attachments = hasImages
          ? images
              .filter((img) => img?.dataBase64 && img?.mimeType && img.dataBase64.length <= 3 * 1024 * 1024)
              .map((img) => ({ name: img.name || 'reference.webp', mimeType: img.mimeType, dataBase64: img.dataBase64 }))
          : [];

        const runOne = async (modelToUse) => {
          const resp = await fetch('/api/openai/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              baseUrl,
              apiKey,
              model: modelToUse,
              messages: [{ role: 'user', text: userPrompt, attachments }],
              systemPrompt,
              temperature,
              showThinking: false,
            }),
          });
          if (resp.status === 404) {
            const directParts = [];
            attachments.forEach((att) => {
              directParts.push({ type: 'image_url', image_url: { url: `data:${att.mimeType};base64,${att.dataBase64}` } });
            });
            directParts.push({ type: 'text', text: userPrompt });
            const dHeaders = { 'Content-Type': 'application/json' };
            if (apiKey) dHeaders['Authorization'] = `Bearer ${apiKey}`;
            if (baseUrl.includes('openrouter.ai')) dHeaders['X-Title'] = 'PrismChat';
            const dResp = await fetch(`${baseUrl}/chat/completions`, {
              method: 'POST',
              headers: dHeaders,
              body: JSON.stringify({
                model: modelToUse,
                messages: [
                  { role: 'system', content: systemPrompt },
                  { role: 'user', content: attachments.length ? directParts : userPrompt },
                ],
                temperature,
                max_tokens: maxTokens,
                stream: false,
              }),
            });
            if (!dResp.ok) return { retry: dResp.status === 404 || dResp.status === 429, text: '' };
            const dJson = await dResp.json();
            return { retry: false, text: dJson.choices?.[0]?.message?.content || '' };
          }
          if (!resp.ok) return { retry: false, text: '' };
          const sseText = await runtime.readSseText(resp);
          const isErr =
            sseText.includes('Provider Error (404)') ||
            sseText.includes('Provider Error (400)') ||
            /unavailable for free|not a valid model|no endpoints found|does not support image/i.test(sseText);
          return { retry: isErr, text: isErr ? '' : sseText };
        };

        let out = await runOne(chosenModel);
        if ((!out.text || out.retry) && baseUrl.includes('openrouter.ai') && chosenModel !== 'openrouter/free') {
          out = await runOne('openrouter/free');
        }
        return out.text || '';
      }

      if (authMode === 'antigravity') {
        const resp = await fetch('/api/antigravity/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: runtime.selectedModel === 'auto' ? 'gemini-4-neon' : runtime.selectedModel,
            messages: [{ role: 'user', text: userPrompt }],
            systemPrompt,
          }),
        });
        if (resp.ok) {
          return await runtime.readSseText(resp);
        }
        return '';
      }

      if (authMode === 'guest') {
        const guestAtts = hasImages
          ? images
              .filter((img) => img?.dataBase64 && img?.mimeType && img.dataBase64.length <= 2.5 * 1024 * 1024)
              .map((img) => ({ name: img.name || 'reference.webp', mimeType: img.mimeType, dataBase64: img.dataBase64 }))
          : [];
        const resp = await fetch('/api/guest/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            showThinking: false,
            systemPrompt,
            messages: [{ role: 'user', text: userPrompt, attachments: guestAtts }],
          }),
        });
        if (resp.ok) {
          return await runtime.readSseText(resp);
        }
      }
    } catch {
      return '';
    }
    return '';
  }

  async function tryRasterImageGeneration({ imagePrompt, styleMode, attachment, runtime }) {
    const attPayload =
      attachment?.isImage && attachment.dataBase64 && attachment.mimeType
        ? { mimeType: attachment.mimeType, dataBase64: attachment.dataBase64 }
        : null;

    try {
      if (runtime.authMode === 'apikey' || runtime.authMode === 'google') {
        for (const imgModel of RASTER_IMAGE_MODELS) {
          const endpoint = `${runtime.GEMINI_API_BASE}/models/${encodeURIComponent(imgModel)}:generateContent`;
          const { url, headers } = runtime.buildGeminiRequest(endpoint);
          const parts = [];
          if (attPayload) parts.push({ inlineData: attPayload });
          parts.push({ text: imagePrompt });

          const resp = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              contents: [{ role: 'user', parts }],
              generationConfig: { responseModalities: ['IMAGE', 'TEXT'] },
            }),
          });
          if (!resp.ok) continue;
          const data = await resp.json();
          const resParts = data.candidates?.[0]?.content?.parts || [];
          const imgPart = resParts.find((p) => p.inlineData?.data || p.inline_data?.data);
          const blob = imgPart?.inlineData || imgPart?.inline_data;
          if (blob?.data) {
            const mime = blob.mimeType || blob.mime_type || 'image/png';
            const rawDataUrl = `data:${mime};base64,${blob.data}`;
            const processed = await runtime.analyzeImageAttachment(rawDataUrl, true, true);
            if (processed?.spriteDataUrl) {
              return { spriteDataUrl: processed.spriteDataUrl, extractedColors: processed.extractedColors, modelUsed: imgModel };
            }
          }
        }
      } else if (runtime.authMode === 'guest' && runtime.guestLive) {
        const resp = await fetch('/api/guest/pet-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: imagePrompt,
            styleMode,
            attachment: attPayload,
          }),
        });
        if (resp.ok) {
          const data = await resp.json();
          if (data.imageDataUrl) {
            const processed = await runtime.analyzeImageAttachment(data.imageDataUrl, true, true);
            if (processed?.spriteDataUrl) {
              return { spriteDataUrl: processed.spriteDataUrl, extractedColors: processed.extractedColors, modelUsed: data.model || 'guest-image' };
            }
          }
        }
      }
    } catch {
      // Fall through to SVG artist
    }
    return null;
  }

  function verifyImageOnCanvas(dataUrl) {
    return new Promise((resolve) => {
      if (!dataUrl) {
        resolve({ ok: false, reason: 'Empty image source' });
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = 128;
          c.height = 128;
          const ctx = c.getContext('2d', { willReadFrequently: true });
          ctx.clearRect(0, 0, 128, 128);
          ctx.drawImage(img, 0, 0, 128, 128);
          const data = ctx.getImageData(0, 0, 128, 128).data;
          let opaque = 0;
          const colors = new Set();
          for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] >= 32) {
              opaque++;
              const qr = data[i] >> 4;
              const qg = data[i + 1] >> 4;
              const qb = data[i + 2] >> 4;
              colors.add((qr << 8) | (qg << 4) | qb);
            }
          }
          const coverage = opaque / (128 * 128);
          if (coverage < 0.05) {
            resolve({ ok: false, reason: `Artwork is nearly blank (${Math.round(coverage * 100)}% coverage)` });
            return;
          }
          if (coverage > 0.94) {
            resolve({ ok: false, reason: `Artwork fills the entire frame (${Math.round(coverage * 100)}% coverage, missing transparent silhouette)` });
            return;
          }
          if (colors.size < 3) {
            resolve({ ok: false, reason: `Artwork has too little detail (only ${colors.size} distinct colors)` });
            return;
          }
          resolve({ ok: true, coverage, colorCount: colors.size });
        } catch (err) {
          resolve({ ok: false, reason: err.message || 'Canvas verification error' });
        }
      };
      img.onerror = () => resolve({ ok: false, reason: 'SVG or image failed to parse/render' });
      img.src = dataUrl;
    });
  }

  function svgToDataUrl(svgMarkup) {
    try {
      return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgMarkup)));
    } catch {
      return '';
    }
  }

  async function inspectReferenceImage({ attachment, prompt, runtime }) {
    if (!attachment?.isImage || !attachment.dataBase64) return null;
    if (runtime.authMode === 'antigravity') {
      // Local Antigravity CLI/SDK stream is text-only; pass extracted color & filename metadata
      return {
        subjectType: attachment.name?.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') || 'reference subject',
        silhouette: 'preserve subject silhouette from user description',
        distinctiveFeatures: [],
        exactColors: {
          primary: attachment.extractedColors?.[0] || '#60a5fa',
          secondary: attachment.extractedColors?.[1] || '#c4b5fd',
          accent: attachment.extractedColors?.[2] || '#f472b6',
          eyes: '#1e1b4b',
        },
        expression: 'friendly',
        clothingOrAccessories: 'none',
        backgroundType: 'photo',
      };
    }

    const systemPrompt =
      'You are a Forensic Vision Analyst for an AI Character Studio. ' +
      'Inspect the attached reference image carefully and return ONLY a valid JSON object (no markdown commentary) describing the exact subject so a character artist can recreate it faithfully:\n' +
      '{\n' +
      '  "subjectType": "exact species, object, or character type (e.g. Pembroke Welsh Corgi, calico cat, person with curly hair, vintage camera)",\n' +
      '  "silhouette": "body shape, posture, ear/tail/limb proportions",\n' +
      '  "distinctiveFeatures": ["specific markings, patterns, fur patches, glasses, collar, props, etc."],\n' +
      '  "exactColors": { "primary": "#hex", "secondary": "#hex", "accent": "#hex", "eyes": "#hex" },\n' +
      '  "expression": "current facial expression and pose",\n' +
      '  "clothingOrAccessories": "any clothes, hat, collar, or accessories visible",\n' +
      '  "backgroundType": "solid | transparent | complex photo"\n' +
      '}';

    const userPrompt = prompt
      ? `Analyze this reference image in the context of the user's request: "${prompt}"`
      : 'Analyze the main subject in this reference image in full visual detail.';

    const raw = await callAgentLlm({
      systemPrompt,
      userPrompt,
      images: [attachment],
      temperature: 0.2,
      maxTokens: 900,
      runtime,
    });
    return extractJsonBlock(raw);
  }

  async function designCharacterBlueprint({
    prompt,
    styleMode,
    visionBrief,
    attachment,
    previousSpec,
    refinementNote,
    runtime,
  }) {
    const styleDesc = STYLE_DESCRIPTIONS[styleMode] || STYLE_DESCRIPTIONS.pixel;
    const systemPrompt =
      'You are the Lead Character Architect for PrismChat Dots (matching ChatGPT/Codex Desktop Pets). ' +
      'Design a compact, readable desktop companion with clean silhouette, simple distinct details that read well at 64–192px, and faithful subject traits. ' +
      'Given the user request, optional reference-image vision brief, and target visual style, output ONLY a valid JSON object with:\n' +
      '{\n' +
      '  "name": "short fitting 1-2 word name",\n' +
      '  "species": "accurate concise label (e.g. silver wolf, corgi knight, sleepy jellyfish)",\n' +
      '  "styleMode": "' + styleMode + '",\n' +
      '  "primaryColor": "#hex",\n' +
      '  "secondaryColor": "#hex",\n' +
      '  "accentColor": "#hex",\n' +
      '  "eyeStyle": "cute | starry | happy | visor | sleepy",\n' +
      '  "accessory": "none | crown | hat | headphones | bow | halo | glasses",\n' +
      '  "personality": "concise 1-sentence companion personality",\n' +
      '  "voiceStyle": "short speaking tone",\n' +
      '  "visualPlan": "exact anatomical layout, pose, markings, and proportions to draw in a 128x128 canvas",\n' +
      '  "imagePrompt": "ChatGPT Dots prompt formula: cute, clean digital desktop pet companion, front-facing or 3/4 neutral upright pose, readable silhouette, exact coat/colors/markings, soft studio lighting, isolated on solid pure white #FFFFFF background, no text, no border"\n' +
      '}';

    const parts = [`Target Style: ${styleMode} (${styleDesc})`];
    if (prompt) parts.push(`User Prompt: ${prompt}`);
    if (visionBrief) parts.push(`Reference Image Vision Brief:\n${JSON.stringify(visionBrief, null, 2)}`);
    else if (attachment?.extractedColors) {
      parts.push(`Reference Colors: ${attachment.extractedColors.join(', ')} (file: ${attachment.name})`);
    } else if (attachment?.textContent) {
      parts.push(`Reference Text ("${attachment.name}"):\n${attachment.textContent.slice(0, 1200)}`);
    }
    if (previousSpec && refinementNote) {
      parts.push(
        `Refinement Request: "${refinementNote}"\nPrevious Character Spec:\n${JSON.stringify({
          name: previousSpec.name,
          species: previousSpec.species,
          primaryColor: previousSpec.primaryColor,
          secondaryColor: previousSpec.secondaryColor,
          accentColor: previousSpec.accentColor,
          accessory: previousSpec.accessory,
          personality: previousSpec.personality,
        })}`
      );
    }

    const raw = await callAgentLlm({
      systemPrompt,
      userPrompt: parts.join('\n\n'),
      temperature: 0.45,
      maxTokens: 1200,
      runtime,
    });
    return extractJsonBlock(raw);
  }

  function buildSvgArtistSystemPrompt(styleMode) {
    const styleRules = {
      pixel:
        'STYLE: Crisp 32-bit Pixel Sprite. Use a 32x32 or 64x64 grid mapped onto viewBox="0 0 128 128" (multiples of 4px or 2px <rect> blocks with shape-rendering="crispEdges") for a genuine, detailed pixel-art silhouette with shading and highlights.',
      illustrated:
        'STYLE: High-detail Anime/Digital Illustration. Use clean expressive outlines, layered cel-shading paths, specular eye highlights, and rich gradients.',
      render3d:
        'STYLE: Stylized 3D Render. Use soft <radialGradient> volumes, ambient occlusion shadows, specular highlights, and subtle rim lighting.',
      accurate:
        'STYLE: Realistic/Faithful Illustration. Use accurate anatomical proportions, layered fur/feather/material gradients, and natural lighting.',
      stylized:
        'STYLE: Expressive Cartoon Mascot. Use bold, clean vector shapes, lively proportions, and distinct subject-specific features.',
    };

    return (
      'You are a Master SVG Character Artist. Create a clean, centered, full-body 128x128 SVG character with transparent background (NO background rectangle, NO text, NO watermark).\n' +
      (styleRules[styleMode] || styleRules.stylized) + '\n\n' +
      'ARTICULATED RIGGING REQUIREMENT:\n' +
      'Organize the character into semantic `<g data-part="...">` groups so PrismChat can animate each limb/part independently:\n' +
      '- `<g data-part="tail">` (or `<g data-part="wings">` if applicable)\n' +
      '- `<g data-part="legs">` (feet/paws/legs near y=96..118)\n' +
      '- `<g data-part="body">` (torso/main body)\n' +
      '- `<g data-part="arms">` (arms/front paws if applicable)\n' +
      '- `<g data-part="head">` (head, ears, muzzle, face, eyes)\n' +
      '- `<g data-part="accessory">` (hat/crown/glasses/collar if applicable)\n\n' +
      'TECHNICAL RULES:\n' +
      '- Use `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">`.\n' +
      '- Keep the character centered around (64, 66) with generous 10px padding from edges (x in 12..116, y in 10..118).\n' +
      '- Put gradients in `<defs>` with unique IDs.\n' +
      '- Escape any ampersands as `&amp;`. Do NOT include `<script>`, `<image>`, or external URLs.\n' +
      '- Return ONLY the raw `<svg ...>...</svg>` markup (or a ```svg fenced block) with no extra prose.'
    );
  }

  async function generateSvgArtwork({ blueprint, visionBrief, prompt, styleMode, attachment, previousSpec, refinementNote, runtime }) {
    const systemPrompt = buildSvgArtistSystemPrompt(styleMode);
    const parts = [
      `Design Blueprint:\n${JSON.stringify(blueprint, null, 2)}`,
    ];
    if (visionBrief) {
      parts.push(`Reference Image Vision Brief:\n${JSON.stringify(visionBrief, null, 2)}`);
    }
    if (prompt) {
      parts.push(`Original User Request: ${prompt}`);
    }
    if (previousSpec?.svgMarkup && refinementNote) {
      parts.push(`Refinement Instruction: ${refinementNote}\nPrevious SVG to improve:\n${previousSpec.svgMarkup.slice(0, 6000)}`);
    }

    const images = attachment?.isImage && runtime.authMode !== 'antigravity' ? [attachment] : [];
    const raw = await callAgentLlm({
      systemPrompt,
      userPrompt: parts.join('\n\n'),
      images,
      temperature: 0.45,
      maxTokens: 4096,
      runtime,
    });
    return extractSvgMarkup(raw);
  }

  async function repairSvgArtwork({ brokenSvg, failureReason, blueprint, styleMode, runtime }) {
    const systemPrompt = buildSvgArtistSystemPrompt(styleMode);
    const userPrompt =
      `Your previous SVG failed automated canvas verification: "${failureReason}".\n` +
      `Fix the SVG so it renders a clear, centered, multi-colored character on a transparent background (no full-frame background rect, valid XML, proper viewBox="0 0 128 128").\n\n` +
      `Blueprint:\n${JSON.stringify(blueprint, null, 2)}\n\n` +
      `Broken SVG:\n${brokenSvg.slice(0, 6000)}`;

    const raw = await callAgentLlm({
      systemPrompt,
      userPrompt,
      temperature: 0.3,
      maxTokens: 4096,
      runtime,
    });
    return extractSvgMarkup(raw);
  }

  async function runPetAgent({
    prompt = '',
    styleMode = 'pixel',
    pictureMode = 'transform',
    attachment = null,
    previousSpec = null,
    refinementNote = '',
    runtime,
    onStep = () => {},
  }) {
    const isOffline = runtime.authMode === 'guest' && !runtime.guestLive;
    const effectivePrompt = refinementNote
      ? `${prompt ? prompt + ' — ' : ''}Refine: ${refinementNote}`
      : prompt;

    // ------------------------------------------------------------------
    // Stage 1: Brief & Vision Setup
    // ------------------------------------------------------------------
    onStep('brief', 'running', attachment?.isImage ? 'Inspecting photo & designing brief...' : 'Designing character brief...');
    let visionBrief = null;
    if (attachment?.isImage && !isOffline) {
      visionBrief = await inspectReferenceImage({ attachment, prompt: effectivePrompt, runtime });
    }

    if (attachment?.isImage && pictureMode === 'photo' && attachment.spriteDataUrl) {
      onStep('brief', 'done', visionBrief ? `Detected ${visionBrief.subjectType || 'photo subject'}` : 'Photo cutout brief ready');
      onStep('concept', 'done', 'Using original photo cutout');
      onStep('snap', 'running', styleMode === 'pixel' ? 'Pixel-snapping sprite...' : 'Aligning sprite...');
      const stem = attachment.name ? attachment.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() : 'Companion';
      const fallback = window.PrismPet.parsePetFromPrompt(effectivePrompt || stem);
      let snappedUrl = attachment.spriteDataUrl;
      if (styleMode === 'pixel' && window.PrismPet.pixelSnapDataUrl) {
        snappedUrl = await window.PrismPet.pixelSnapDataUrl(snappedUrl, 36);
      }
      const spec = window.PrismPet.normalizePetSpec({
        ...fallback,
        name: previousSpec?.name || fallback.name || stem.slice(0, 20) || 'Companion',
        species: visionBrief?.subjectType || fallback.species || stem.slice(0, 28) || 'photo companion',
        styleMode,
        spriteDataUrl: snappedUrl,
        svgMarkup: '',
        shapes: [],
        addFace: false,
        primaryColor: visionBrief?.exactColors?.primary || attachment.extractedColors?.[0] || fallback.primaryColor,
        secondaryColor: visionBrief?.exactColors?.secondary || attachment.extractedColors?.[1] || fallback.secondaryColor,
        accentColor: visionBrief?.exactColors?.accent || attachment.extractedColors?.[2] || fallback.accentColor,
      });
      await window.PrismPet.preloadPetSprite(spec);
      onStep('snap', 'done', 'Sprite aligned');

      onStep('atlas', 'running', 'Building 8×11 V2 sprite sheet (73 frames)...');
      const atlas = window.PrismPet.buildCodexSpriteSheet(spec, { encodeDataUrl: false });
      onStep('atlas', 'done', `${atlas.qa.nonEmptyActive}/${atlas.qa.activeCells} frames (${atlas.qa.width}×${atlas.qa.height})`);

      onStep('qa', 'running', 'Running pet_check QA & packaging...');
      onStep('qa', atlas.qa.passed ? 'done' : 'error', atlas.qa.passed ? 'QA passed · pet.json ready' : 'Partial atlas QA');
      return { spec, visionBrief, blueprint: null, sourceLabel: 'Dots Photo Cutout', atlas };
    }

    let blueprint = null;
    if (!isOffline) {
      blueprint = await designCharacterBlueprint({
        prompt: effectivePrompt,
        styleMode,
        visionBrief,
        attachment,
        previousSpec,
        refinementNote,
        runtime,
      });
    }

    if (!blueprint) {
      const stem = attachment?.name ? attachment.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() : '';
      const combined = [effectivePrompt, attachment?.textContent?.slice(0, 300) || '', stem].filter(Boolean).join(' ');
      const parsed = window.PrismPet.parsePetFromPrompt(
        combined.toLowerCase().includes('pet') ? combined : `make a ${combined || 'custom'} pet`
      );
      blueprint = {
        ...parsed,
        styleMode,
        visualPlan: combined || parsed.species,
        imagePrompt:
          `Cute digital desktop pet companion, upright front-facing pose, readable silhouette, isolated on solid pure white #FFFFFF background, no text. ` +
          `Style: ${STYLE_DESCRIPTIONS[styleMode] || STYLE_DESCRIPTIONS.pixel}. Request: ${effectivePrompt || parsed.species}.`,
      };
    }
    onStep(
      'brief',
      'done',
      `${blueprint.name || 'Character'} (${blueprint.species || 'custom'})`
    );

    // ------------------------------------------------------------------
    // Stage 2: Base Character Generation
    // ------------------------------------------------------------------
    onStep('concept', 'running', 'Generating base character...');
    let sourceLabel = 'Dots Pet Agent';
    let spriteDataUrl = '';
    let svgMarkup = '';

    if (!isOffline && !refinementNote) {
      const rasterPrompt =
        blueprint.imagePrompt ||
        `Cute digital desktop pet companion on solid pure white #FFFFFF background, clean edges, no text. Style: ${
          STYLE_DESCRIPTIONS[styleMode] || STYLE_DESCRIPTIONS.pixel
        }. Character: ${blueprint.species} (${blueprint.visualPlan || effectivePrompt}).`;

      const raster = await tryRasterImageGeneration({
        imagePrompt: rasterPrompt,
        styleMode,
        attachment,
        runtime,
      });
      if (raster?.spriteDataUrl) {
        spriteDataUrl = raster.spriteDataUrl;
        sourceLabel = `Dots Image (${raster.modelUsed})`;
        if (raster.extractedColors?.length === 3) {
          blueprint.primaryColor = blueprint.primaryColor || raster.extractedColors[0];
          blueprint.secondaryColor = blueprint.secondaryColor || raster.extractedColors[1];
          blueprint.accentColor = blueprint.accentColor || raster.extractedColors[2];
        }
      }
    }

    if (!spriteDataUrl && !isOffline) {
      svgMarkup = await generateSvgArtwork({
        blueprint,
        visionBrief,
        prompt: effectivePrompt,
        styleMode,
        attachment,
        previousSpec,
        refinementNote,
        runtime,
      });
      if (svgMarkup) {
        sourceLabel = 'Dots SVG Artist';
      }
    }

    if (!spriteDataUrl && !svgMarkup && attachment?.spriteDataUrl) {
      spriteDataUrl = attachment.spriteDataUrl;
      sourceLabel = 'Dots Photo Cutout';
    }
    onStep('concept', spriteDataUrl || svgMarkup ? 'done' : 'skipped', sourceLabel);

    // ------------------------------------------------------------------
    // Stage 3: Pixel-Snapping & Alignment
    // ------------------------------------------------------------------
    onStep('snap', 'running', styleMode === 'pixel' ? 'Pixel-snapping & aligning...' : 'Sanitizing & aligning...');
    if (spriteDataUrl && styleMode === 'pixel' && window.PrismPet.pixelSnapDataUrl) {
      spriteDataUrl = await window.PrismPet.pixelSnapDataUrl(spriteDataUrl, 36);
    }
    if (svgMarkup && !spriteDataUrl) {
      svgMarkup = window.PrismPet.sanitizeSvgMarkup(svgMarkup);
      let check = svgMarkup ? await verifyImageOnCanvas(svgToDataUrl(svgMarkup)) : { ok: false, reason: 'SVG failed sanitization' };
      if (!check.ok && !isOffline) {
        onStep('snap', 'running', `Self-repairing SVG (${check.reason})...`);
        const repairedRaw = await repairSvgArtwork({
          brokenSvg: svgMarkup || '<svg></svg>',
          failureReason: check.reason,
          blueprint,
          styleMode,
          runtime,
        });
        const repairedClean = window.PrismPet.sanitizeSvgMarkup(repairedRaw);
        if (repairedClean) {
          const recheck = await verifyImageOnCanvas(svgToDataUrl(repairedClean));
          if (recheck.ok) {
            svgMarkup = repairedClean;
            sourceLabel = 'Dots SVG Artist (repaired)';
          } else {
            svgMarkup = '';
          }
        } else {
          svgMarkup = '';
        }
      }
    }

    if (!spriteDataUrl && !svgMarkup) {
      sourceLabel = 'Dots Procedural Engine';
    }

    const finalSpec = window.PrismPet.normalizePetSpec({
      ...blueprint,
      styleMode,
      spriteDataUrl,
      svgMarkup,
      addFace: !(spriteDataUrl || svgMarkup),
    });

    if (attachment?.isImage && attachment.extractedColors?.length === 3 && !visionBrief) {
      finalSpec.primaryColor = attachment.extractedColors[0];
      finalSpec.secondaryColor = attachment.extractedColors[1];
      finalSpec.accentColor = attachment.extractedColors[2];
    }

    await window.PrismPet.preloadPetSprite(finalSpec);
    onStep('snap', 'done', 'Aligned & preloaded');

    // ------------------------------------------------------------------
    // Stage 4: Assemble 8x11 V2 Sprite Sheet (1536x2288, 73 frames)
    // ------------------------------------------------------------------
    onStep('atlas', 'running', 'Building 8×11 V2 sprite sheet (73 frames)...');
    const atlas = window.PrismPet.buildCodexSpriteSheet(finalSpec, { encodeDataUrl: false });
    onStep('atlas', 'done', `${atlas.qa.nonEmptyActive}/${atlas.qa.activeCells} frames (${atlas.qa.width}×${atlas.qa.height})`);

    // ------------------------------------------------------------------
    // Stage 5: Visual QA (pet_check) & Packaging
    // ------------------------------------------------------------------
    onStep('qa', 'running', 'Running pet_check QA & packaging...');
    onStep('qa', atlas.qa.passed ? 'done' : 'error', atlas.qa.passed ? 'QA passed · pet.json ready' : 'Partial atlas QA');

    return { spec: finalSpec, visionBrief, blueprint, sourceLabel, atlas };
  }

  window.PrismPetAgent = {
    runPetAgent,
    extractJsonBlock,
    extractSvgMarkup,
  };
})();
