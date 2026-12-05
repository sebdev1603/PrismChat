/* ==========================================================================
   PrismChat — Pet Character Engine & Pure-JS GIF89a Animator
   Generates real looping transparent animated GIFs (idle, walk, talk, think, happy)
   for premade, user-created, and AI-generated Pet characters.
   ========================================================================== */

(() => {
  'use strict';

  const SIZE = 128;
  const FRAME_COUNT = 10;
  const ANIM_STATES = ['idle', 'runRight', 'runLeft', 'wave', 'jump', 'waiting', 'running', 'review', 'failed'];
  const LEGACY_STATE_ALIASES = {
    walk: 'runRight',
    talk: 'running',
    think: 'waiting',
    happy: 'jump',
  };
  const CODEX_V2_SPEC = {
    cellWidth: 192,
    cellHeight: 208,
    cols: 8,
    rows: 11,
    width: 1536,
    height: 2288,
  };
  const CODEX_V2_ROWS = [
    { row: 0, state: 'idle', frames: 6 },
    { row: 1, state: 'runRight', frames: 8 },
    { row: 2, state: 'runLeft', frames: 8 },
    { row: 3, state: 'wave', frames: 4 },
    { row: 4, state: 'jump', frames: 5 },
    { row: 5, state: 'failed', frames: 8 },
    { row: 6, state: 'waiting', frames: 6 },
    { row: 7, state: 'running', frames: 6 },
    { row: 8, state: 'review', frames: 6 },
    { row: 9, state: 'look1', frames: 8 },
    { row: 10, state: 'look2', frames: 8 },
  ];

  function resolveAnimState(name) {
    const raw = String(name || 'idle');
    if (ANIM_STATES.includes(raw)) return raw;
    return LEGACY_STATE_ALIASES[raw] || 'idle';
  }

  const VALID_SPECIES = ['cat', 'robot', 'slime', 'owl', 'fox', 'ghost', 'alien', 'dragon'];
  const VALID_EYES = ['cute', 'happy', 'visor', 'starry', 'sleepy'];
  const VALID_ACCESSORIES = ['none', 'hat', 'headphones', 'crown', 'bow', 'halo', 'glasses'];
  const VALID_STYLE_MODES = ['accurate', 'illustrated', 'render3d', 'pixel', 'stylized'];

  const PREMADE_PETS = [
    {
      id: 'premade_mochi',
      name: 'Mochi',
      species: 'cat',
      primaryColor: '#f472b6',
      secondaryColor: '#fbcfe8',
      accentColor: '#60a5fa',
      eyeStyle: 'cute',
      accessory: 'bow',
      personality: 'Cozy, playful, and encouraging cat companion who keeps replies warm and clear.',
      premade: true,
    },
    {
      id: 'premade_bit',
      name: 'Bit',
      species: 'robot',
      primaryColor: '#38bdf8',
      secondaryColor: '#818cf8',
      accentColor: '#34d399',
      eyeStyle: 'visor',
      accessory: 'headphones',
      personality: 'Crisp, witty tech companion who loves clean code, shortcuts, and clever solutions.',
      premade: true,
    },
    {
      id: 'premade_puddle',
      name: 'Puddle',
      species: 'slime',
      primaryColor: '#34d399',
      secondaryColor: '#a7f3d0',
      accentColor: '#60a5fa',
      eyeStyle: 'starry',
      accessory: 'halo',
      personality: 'Chill, curious, wholesome slime buddy who explains things gently and enthusiastically.',
      premade: true,
    },
    {
      id: 'premade_pip',
      name: 'Pip',
      species: 'owl',
      primaryColor: '#f59e0b',
      secondaryColor: '#fde68a',
      accentColor: '#a78bfa',
      eyeStyle: 'cute',
      accessory: 'glasses',
      personality: 'Wise, concise study and research partner who organizes ideas neatly.',
      premade: true,
    },
    {
      id: 'premade_ember',
      name: 'Ember',
      species: 'dragon',
      primaryColor: '#fb7185',
      secondaryColor: '#c084fc',
      accentColor: '#facc15',
      eyeStyle: 'starry',
      accessory: 'crown',
      personality: 'Bold, imaginative brainstormer who brings big creative energy to every project.',
      premade: true,
    },
  ];

  const gifCache = new Map();
  const spriteImageCache = new Map();
  let scratchCanvas = null;
  let scratchCtx = null;

  function ensureCanvas() {
    if (!scratchCanvas) {
      scratchCanvas = document.createElement('canvas');
      scratchCanvas.width = SIZE;
      scratchCanvas.height = SIZE;
      scratchCtx = scratchCanvas.getContext('2d', { willReadFrequently: true });
    }
    return scratchCtx;
  }

  function isValidHex(val) {
    return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
  }

  function clampNum(v, min, max, fallback = 0) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function sanitizeShape(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const type = String(raw.type || '').toLowerCase();
    if (!['circle', 'ellipse', 'rect', 'polygon', 'line'].includes(type)) return null;
    const part = String(raw.part || 'body').toLowerCase();
    const validParts = ['body', 'head', 'leftarm', 'rightarm', 'leftleg', 'rightleg', 'accessory', 'detail'];
    const normPart = validParts.includes(part) ? part : 'body';

    const shape = {
      type,
      part: normPart,
      fill: typeof raw.fill === 'string' && raw.fill.trim() ? raw.fill.trim().slice(0, 32) : '',
      stroke: typeof raw.stroke === 'string' && raw.stroke.trim() ? raw.stroke.trim().slice(0, 32) : '',
      lineWidth: clampNum(raw.lineWidth, 0.5, 10, 2),
    };

    if (type === 'circle') {
      shape.x = clampNum(raw.x, -10, 74, 32);
      shape.y = clampNum(raw.y, -10, 74, 32);
      shape.r = clampNum(raw.r, 1, 36, 10);
    } else if (type === 'ellipse') {
      shape.x = clampNum(raw.x, -10, 74, 32);
      shape.y = clampNum(raw.y, -10, 74, 32);
      shape.rx = clampNum(raw.rx, 1, 36, 12);
      shape.ry = clampNum(raw.ry, 1, 36, 10);
    } else if (type === 'rect') {
      shape.x = clampNum(raw.x, -10, 74, 16);
      shape.y = clampNum(raw.y, -10, 74, 16);
      shape.w = clampNum(raw.w, 1, 64, 24);
      shape.h = clampNum(raw.h, 1, 64, 24);
      shape.r = clampNum(raw.r, 0, 24, 4);
    } else if (type === 'line') {
      shape.x1 = clampNum(raw.x1, -10, 74, 16);
      shape.y1 = clampNum(raw.y1, -10, 74, 32);
      shape.x2 = clampNum(raw.x2, -10, 74, 48);
      shape.y2 = clampNum(raw.y2, -10, 74, 32);
    } else if (type === 'polygon') {
      if (!Array.isArray(raw.points) || raw.points.length < 3) return null;
      shape.points = raw.points
        .slice(0, 16)
        .map((pt) =>
          Array.isArray(pt)
            ? [clampNum(pt[0], -10, 74, 32), clampNum(pt[1], -10, 74, 32)]
            : [clampNum(pt?.x, -10, 74, 32), clampNum(pt?.y, -10, 74, 32)]
        );
    }
    return shape;
  }

  function sanitizeSvgMarkup(rawSvg) {
    if (typeof rawSvg !== 'string') return '';
    const trimmed = rawSvg.trim();
    if (!trimmed || !/<svg[\s>]/i.test(trimmed) || trimmed.length > 40000) return '';
    let clean = trimmed
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
      .replace(/<iframe[\s\S]*?(?:\/>|<\/iframe>)/gi, '')
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript\s*:/gi, '')
      .replace(/(?:xlink:)?href\s*=\s*(?:"https?:\/\/[^"]*"|'https?:\/\/[^']*')/gi, '')
      .replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;');
    if (!/<svg[\s>]/i.test(clean) || !/<\/svg>/i.test(clean)) return '';
    clean = clean.replace(/<svg\b([^>]*)>/i, (_, attrs) => {
      let nextAttrs = attrs || '';
      if (!/\bxmlns\s*=/i.test(nextAttrs)) nextAttrs += ' xmlns="http://www.w3.org/2000/svg"';
      if (!/\bviewBox\s*=/i.test(nextAttrs)) nextAttrs += ' viewBox="0 0 128 128"';
      return `<svg${nextAttrs}>`;
    });
    return clean;
  }

  function svgToDataUrl(svgMarkup) {
    if (!svgMarkup) return '';
    try {
      return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgMarkup)));
    } catch {
      return '';
    }
  }

  function normalizePetSpec(raw = {}) {
    const rawSpecies = String(raw.species || '').trim();
    const lowerSpecies = rawSpecies.toLowerCase();
    const species = VALID_SPECIES.includes(lowerSpecies)
      ? lowerSpecies
      : (rawSpecies.slice(0, 32) || 'custom');

    const eyeStyle = VALID_EYES.includes(String(raw.eyeStyle || '').toLowerCase())
      ? String(raw.eyeStyle).toLowerCase()
      : 'cute';
    const accessory = VALID_ACCESSORIES.includes(String(raw.accessory || '').toLowerCase())
      ? String(raw.accessory).toLowerCase()
      : 'none';

    const shapes = Array.isArray(raw.shapes)
      ? raw.shapes.slice(0, 40).map(sanitizeShape).filter(Boolean)
      : [];

    const spriteDataUrl =
      typeof raw.spriteDataUrl === 'string' &&
      raw.spriteDataUrl.startsWith('data:image/') &&
      raw.spriteDataUrl.length <= 350000
        ? raw.spriteDataUrl
        : '';
    const svgMarkup = sanitizeSvgMarkup(raw.svgMarkup || '');
    const rawStyle = String(raw.styleMode || '').toLowerCase();
    const mappedStyle = rawStyle === 'realistic' ? 'accurate' : rawStyle;
    const styleMode = VALID_STYLE_MODES.includes(mappedStyle)
      ? mappedStyle
      : spriteDataUrl || svgMarkup
        ? 'accurate'
        : 'stylized';

    return {
      id: raw.id || `pet_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: String(raw.name || 'Sprout').trim().slice(0, 28) || 'Sprout',
      species,
      emoji: typeof raw.emoji === 'string' ? raw.emoji.trim().slice(0, 8) : '',
      shapes,
      svgMarkup,
      styleMode,
      addFace: raw.addFace !== false,
      faceY: clampNum(raw.faceY, 16, 48, 33),
      primaryColor: isValidHex(raw.primaryColor) ? raw.primaryColor.trim() : '#60a5fa',
      secondaryColor: isValidHex(raw.secondaryColor) ? raw.secondaryColor.trim() : '#c4b5fd',
      accentColor: isValidHex(raw.accentColor) ? raw.accentColor.trim() : '#f472b6',
      eyeStyle,
      accessory,
      voiceStyle: String(raw.voiceStyle || '').slice(0, 120),
      personality:
        String(raw.personality || 'Friendly, helpful animated companion.').trim().slice(0, 240) ||
        'Friendly, helpful animated companion.',
      customGifUrl: typeof raw.customGifUrl === 'string' ? raw.customGifUrl : '',
      spriteDataUrl,
      premade: Boolean(raw.premade),
    };
  }

  function exportPetSpec(raw) {
    const { id, premade, ...pet } = normalizePetSpec(raw);
    return JSON.stringify({ format: 'prismchat-pet', version: 1, pet }, null, 2);
  }

  function importPetSpec(text) {
    const data = JSON.parse(text);
    if (data?.format !== 'prismchat-pet' || data.version !== 1) {
      throw new Error('Choose a PrismChat pet JSON export.');
    }
    const pet = data.pet;
    if (!pet || typeof pet.name !== 'string' || !pet.name.trim() ||
        typeof pet.species !== 'string' || !pet.species.trim()) {
      throw new Error('This pet file is missing a name or species.');
    }
    for (const artwork of [pet.customGifUrl, pet.spriteDataUrl]) {
      if (artwork && (typeof artwork !== 'string' || !/^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/]+=*$/i.test(artwork))) {
        throw new Error('Pet artwork must be embedded in the file.');
      }
    }
    const spec = normalizePetSpec({ ...pet, id: undefined, premade: false });
    if ((pet.spriteDataUrl && !spec.spriteDataUrl) || (pet.svgMarkup && !spec.svgMarkup)) {
      throw new Error('This pet contains invalid or oversized artwork.');
    }
    return spec;
  }

  function specSignature(spec) {
    if (spec.customGifUrl) return `custom:${spec.customGifUrl}`;
    return [
      SIZE,
      spec.styleMode,
      spec.species,
      spec.emoji,
      spec.addFace,
      spec.faceY,
      spec.primaryColor,
      spec.secondaryColor,
      spec.accentColor,
      spec.eyeStyle,
      spec.accessory,
      spec.spriteDataUrl,
      spec.svgMarkup,
      JSON.stringify(spec.shapes || []),
    ].join('|');
  }

  function resolveSpriteSource(spec) {
    if (!spec) return '';
    if (spec.spriteDataUrl) return spec.spriteDataUrl;
    if (spec.svgMarkup) return svgToDataUrl(spec.svgMarkup);
    return '';
  }

  function extractArticulatedLayers(svgMarkup) {
    if (!svgMarkup || !/data-part\s*=\s*["']/i.test(svgMarkup)) return null;
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
      const root = doc.documentElement;
      if (!root || root.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) {
        return null;
      }
      const partGroups = Array.from(root.children).filter(
        (el) => el.nodeType === 1 && el.getAttribute('data-part')
      );
      if (partGroups.length < 2) return null;

      const viewBox = root.getAttribute('viewBox') || '0 0 128 128';
      const defsNodes = Array.from(root.children).filter(
        (el) => el.nodeType === 1 && el.nodeName.toLowerCase() === 'defs'
      );
      const defsMarkup = defsNodes.map((d) => new XMLSerializer().serializeToString(d)).join('');

      const buckets = { back: [], legs: [], body: [], head: [] };
      const serializer = new XMLSerializer();
      Array.from(root.children).forEach((el) => {
        if (el.nodeType !== 1 || el.nodeName.toLowerCase() === 'defs') return;
        const part = (el.getAttribute('data-part') || 'body').toLowerCase();
        const xml = serializer.serializeToString(el);
        if (part === 'tail' || part === 'wings') buckets.back.push(xml);
        else if (part === 'legs') buckets.legs.push(xml);
        else if (part === 'head' || part === 'eyes' || part === 'accessory') buckets.head.push(xml);
        else buckets.body.push(xml);
      });

      const layerUrls = {};
      Object.entries(buckets).forEach(([k, items]) => {
        if (items.length > 0) {
          const layerSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${defsMarkup}${items.join('')}</svg>`;
          layerUrls[k] = svgToDataUrl(layerSvg);
        }
      });
      return Object.keys(layerUrls).length >= 2 ? layerUrls : null;
    } catch {
      return null;
    }
  }

  function loadImageUrl(url) {
    return new Promise((resolve) => {
      if (!url) {
        resolve(null);
        return;
      }
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  function preloadPetSprite(spec) {
    const url = resolveSpriteSource(spec);
    if (!url || spriteImageCache.has(url)) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = async () => {
        try {
          const probe = document.createElement('canvas');
          probe.width = 16;
          probe.height = 16;
          const pCtx = probe.getContext('2d');
          pCtx.drawImage(img, 0, 0, 16, 16);
          const d = pCtx.getImageData(0, 0, 16, 16).data;
          const cornerOffsets = [0, 15 * 4, 15 * 16 * 4, (15 * 16 + 15) * 4];
          img._hasTransparentBg = cornerOffsets.some((off) => d[off + 3] < 220);
        } catch {
          img._hasTransparentBg = true;
        }
        if (spec.svgMarkup && !spec.spriteDataUrl) {
          const layerUrls = extractArticulatedLayers(spec.svgMarkup);
          if (layerUrls) {
            const loaded = {};
            await Promise.all(
              Object.entries(layerUrls).map(async ([k, u]) => {
                const lImg = await loadImageUrl(u);
                if (lImg) loaded[k] = lImg;
              })
            );
            if (Object.keys(loaded).length >= 2) {
              img._layers = loaded;
            }
          }
        }
        spriteImageCache.set(url, img);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = url;
    });
  }

  function buildObjectShapes(kind, p, s, a) {
    if (kind === 'pizza') {
      return {
        species: 'pizza slice',
        name: 'Pepperoni',
        primaryColor: '#fbbf24',
        secondaryColor: '#d97706',
        accentColor: '#ef4444',
        faceY: 36,
        shapes: [
          { type: 'rect', part: 'leftleg', x: 23, y: 49, w: 6, h: 7, r: 3, fill: '#d97706' },
          { type: 'rect', part: 'rightleg', x: 35, y: 49, w: 6, h: 7, r: 3, fill: '#d97706' },
          { type: 'polygon', part: 'body', points: [[14, 22], [50, 22], [32, 52]], fill: '#fbbf24', stroke: '#d97706', lineWidth: 2 },
          { type: 'rect', part: 'head', x: 12, y: 16, w: 40, h: 8, r: 4, fill: '#d97706' },
          { type: 'circle', part: 'detail', x: 23, y: 29, r: 3.2, fill: '#ef4444' },
          { type: 'circle', part: 'detail', x: 40, y: 31, r: 3, fill: '#ef4444' },
          { type: 'circle', part: 'detail', x: 32, y: 44, r: 2.6, fill: '#ef4444' },
        ],
      };
    }
    if (kind === 'cactus') {
      return {
        species: 'cactus',
        name: 'Prickles',
        primaryColor: '#22c55e',
        secondaryColor: '#b45309',
        accentColor: '#f472b6',
        faceY: 31,
        shapes: [
          { type: 'rect', part: 'leftleg', x: 24, y: 50, w: 6, h: 6, r: 2.5, fill: '#b45309' },
          { type: 'rect', part: 'rightleg', x: 34, y: 50, w: 6, h: 6, r: 2.5, fill: '#b45309' },
          { type: 'rect', part: 'leftarm', x: 10, y: 24, w: 8, h: 13, r: 4, fill: '#16a34a' },
          { type: 'rect', part: 'rightarm', x: 46, y: 22, w: 8, h: 14, r: 4, fill: '#16a34a' },
          { type: 'rect', part: 'body', x: 21, y: 15, w: 22, h: 29, r: 11, fill: '#22c55e' },
          { type: 'polygon', part: 'body', points: [[19, 41], [45, 41], [41, 52], [23, 52]], fill: '#d97706' },
          { type: 'circle', part: 'accessory', x: 32, y: 14, r: 3.5, fill: '#f472b6' },
        ],
      };
    }
    if (kind === 'boba' || kind === 'coffee') {
      return {
        species: kind === 'boba' ? 'boba tea' : 'coffee cup',
        name: kind === 'boba' ? 'Boba' : 'Mocha',
        primaryColor: p,
        secondaryColor: s,
        accentColor: a,
        faceY: 35,
        shapes: [
          { type: 'rect', part: 'leftleg', x: 24, y: 50, w: 6, h: 6, r: 3, fill: p },
          { type: 'rect', part: 'rightleg', x: 34, y: 50, w: 6, h: 6, r: 3, fill: p },
          { type: 'rect', part: 'accessory', x: 36, y: 9, w: 4, h: 14, r: 1.5, fill: a },
          { type: 'polygon', part: 'body', points: [[18, 22], [46, 22], [42, 51], [22, 51]], fill: s, stroke: p, lineWidth: 2 },
          { type: 'rect', part: 'head', x: 16, y: 19, w: 32, h: 5, r: 2.5, fill: p },
          { type: 'circle', part: 'detail', x: 26, y: 47, r: 2.3, fill: '#1e1b4b' },
          { type: 'circle', part: 'detail', x: 32, y: 48, r: 2.3, fill: '#1e1b4b' },
          { type: 'circle', part: 'detail', x: 38, y: 47, r: 2.3, fill: '#1e1b4b' },
        ],
      };
    }
    if (kind === 'mushroom') {
      return {
        species: 'mushroom',
        name: 'Toady',
        primaryColor: '#ef4444',
        secondaryColor: '#fef3c7',
        accentColor: '#ffffff',
        faceY: 39,
        shapes: [
          { type: 'rect', part: 'leftleg', x: 24, y: 50, w: 6, h: 6, r: 3, fill: '#fde68a' },
          { type: 'rect', part: 'rightleg', x: 34, y: 50, w: 6, h: 6, r: 3, fill: '#fde68a' },
          { type: 'rect', part: 'body', x: 21, y: 31, w: 22, h: 20, r: 9, fill: '#fef3c7' },
          { type: 'ellipse', part: 'head', x: 32, y: 26, rx: 19, ry: 12, fill: p === '#60a5fa' ? '#ef4444' : p },
          { type: 'circle', part: 'detail', x: 23, y: 22, r: 3, fill: '#ffffff' },
          { type: 'circle', part: 'detail', x: 39, y: 21, r: 3.4, fill: '#ffffff' },
          { type: 'circle', part: 'detail', x: 31, y: 17, r: 2.4, fill: '#ffffff' },
        ],
      };
    }
    if (kind === 'star') {
      return {
        species: 'star',
        name: 'Nova',
        primaryColor: '#facc15',
        secondaryColor: '#fef08a',
        accentColor: '#f472b6',
        faceY: 34,
        shapes: [
          { type: 'rect', part: 'leftleg', x: 24, y: 49, w: 6, h: 6, r: 3, fill: '#eab308' },
          { type: 'rect', part: 'rightleg', x: 34, y: 49, w: 6, h: 6, r: 3, fill: '#eab308' },
          {
            type: 'polygon',
            part: 'body',
            points: [[32, 11], [38, 25], [53, 26], [42, 36], [45, 50], [32, 43], [19, 50], [22, 36], [11, 26], [26, 25]],
            fill: '#facc15',
            stroke: '#eab308',
            lineWidth: 2,
          },
        ],
      };
    }
    if (kind === 'cloud') {
      return {
        species: 'cloud',
        name: 'Nimbus',
        primaryColor: '#e0f2fe',
        secondaryColor: '#bae6fd',
        accentColor: '#60a5fa',
        faceY: 35,
        shapes: [
          { type: 'circle', part: 'body', x: 22, y: 34, r: 11, fill: '#e0f2fe' },
          { type: 'circle', part: 'body', x: 42, y: 34, r: 11, fill: '#e0f2fe' },
          { type: 'circle', part: 'head', x: 32, y: 27, r: 13, fill: '#f0f9ff' },
          { type: 'rect', part: 'body', x: 18, y: 32, w: 28, h: 13, r: 6, fill: '#e0f2fe' },
        ],
      };
    }
    return null;
  }

  function parsePetFromPrompt(promptText = '') {
    const lower = promptText.toLowerCase();

    const colorMap = [
      [/\b(pink|rose|magenta)\b/i, '#f472b6', '#fbcfe8', '#fde047'],
      [/\b(blue|cyan|sky|azure|ocean)\b/i, '#38bdf8', '#bae6fd', '#a78bfa'],
      [/\b(purple|violet|lavender)\b/i, '#a78bfa', '#ddd6fe', '#f472b6'],
      [/\b(green|mint|emerald|lime)\b/i, '#34d399', '#a7f3d0', '#60a5fa'],
      [/\b(red|crimson|fire|flame)\b/i, '#fb7185', '#fecdd3', '#facc15'],
      [/\b(orange|amber|gold|yellow)\b/i, '#f59e0b', '#fde68a', '#60a5fa'],
      [/\b(dark|shadow|black|midnight)\b/i, '#64748b', '#cbd5e1', '#38bdf8'],
    ];

    let primaryColor = '#60a5fa';
    let secondaryColor = '#bfdbfe';
    let accentColor = '#f472b6';
    for (const [regex, p, s, a] of colorMap) {
      if (regex.test(lower)) {
        primaryColor = p;
        secondaryColor = s;
        accentColor = a;
        break;
      }
    }

    const accessory =
      VALID_ACCESSORIES.find((a) => a !== 'none' && new RegExp(`\\b${a}\\b`, 'i').test(lower)) ||
      (/\bsunglasses|shades\b/i.test(lower) ? 'glasses' : /\bwizard|witch|cap\b/i.test(lower) ? 'hat' : 'none');

    let eyeStyle =
      VALID_EYES.find((e) => new RegExp(`\\b${e}\\b`, 'i').test(lower)) || 'cute';

    const nameMatch = promptText.match(/(?:named|called)\s+["']?([A-Za-z0-9_-]{2,20})["']?/i);

    // Check object/shape presets first (anything beyond the 8 base animals)
    const objectKeywords = [
      ['pizza', /\bpizza\b/i],
      ['cactus', /\bcactus\b/i],
      ['boba', /\bboba|bubble tea\b/i],
      ['coffee', /\bcoffee|latte|espresso|mug\b/i],
      ['mushroom', /\bmushroom|toadstool|shroom\b/i],
      ['star', /\bstar\b/i],
      ['cloud', /\bcloud\b/i],
    ];
    for (const [kind, rx] of objectKeywords) {
      if (rx.test(lower)) {
        const obj = buildObjectShapes(kind, primaryColor, secondaryColor, accentColor);
        return normalizePetSpec({
          ...obj,
          name: nameMatch ? nameMatch[1] : obj.name,
          eyeStyle,
          accessory,
          personality: `Playful ${obj.species} companion created from your prompt: "${promptText.slice(0, 90)}".`,
        });
      }
    }

    // Check if an emoji is directly present in the prompt
    const emojiMatch = promptText.match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
    const presetSpecies = VALID_SPECIES.find((s) => new RegExp(`\\b${s}\\b`, 'i').test(lower));

    const creatures = {
      dog: '🐕', puppy: '🐶', wolf: '🐺', rabbit: '🐇', bunny: '🐇', frog: '🐸',
      turtle: '🐢', shark: '🦈', octopus: '🐙', jellyfish: '🪼', whale: '🐋',
      penguin: '🐧', canary: '🐤', parrot: '🦜', bee: '🐝', butterfly: '🦋',
      snail: '🐌', crab: '🦀', bat: '🦇', hedgehog: '🦔', otter: '🦦',
      dinosaur: '🦕', unicorn: '🦄', raccoon: '🦝', panda: '🐼', peach: '🍑',
      strawberry: '🍓', teapot: '🫖', rocket: '🚀', satellite: '🛰️', planet: '🪐',
    };
    const creature = lower.split(/[^a-z]+/).find(word => Object.hasOwn(creatures, word));
    let species = presetSpecies || creature || '';
    if (!species) {
      const p1 = promptText.match(
        /\b(?:turn|convert|transform)\s+(?:a|an|my|the|this|that)?\s*([a-zA-Z0-9 -]{2,32}?)\s+into\s+(?:a|an)?\s*(?:pet|character|avatar|mascot)\b/i
      );
      const p2 = promptText.match(
        /\b(?:pet|character|avatar|mascot)\s*(?:of|like|as|based on|that is|that looks like|:)\s*(?:a|an|the)?\s*([a-zA-Z0-9 -]{2,32}?)(?:\s+(?:with|named|called|and|for|from)\b|[,.!?\n]|$)/i
      );
      const p3 = promptText.match(
        /\b(?:make|create|design|build|generate|draw|give|want|new|animate)\s+(?:me\s+)?(?:a|an|the)?\s*([a-zA-Z0-9 -]{2,32}?)\s+(?:pet|character|avatar|mascot)\b/i
      );
      let candidate = (p1 || p2 || p3)?.[1]?.trim() || '';
      const fillerRx = /^(?:realistic|accurate|lifelike|detailed|real|stylized|cartoon|cute|silver|custom|cool|new|an animated|animated|this|that|it|my|the|a|an|attached|photo|image|pic|picture)\b\s*/i;
      while (fillerRx.test(candidate)) {
        candidate = candidate.replace(fillerRx, '').trim();
      }
      species =
        candidate && !/^(pet|character|avatar|mascot|something|anything|one)$/i.test(candidate)
          ? candidate.slice(0, 32)
          : 'custom buddy';
    }

    if (species === 'robot' && eyeStyle === 'cute') eyeStyle = 'visor';

    const defaultNames = {
      cat: 'Luna', robot: 'Spark', slime: 'Bloop', owl: 'Hoot',
      fox: 'Rusty', ghost: 'Boo', alien: 'Zorp', dragon: 'Pyro',
    };
    const fallbackName = species.split(/\s+/)[0];
    const name = nameMatch
      ? nameMatch[1]
      : defaultNames[species] || (fallbackName.charAt(0).toUpperCase() + fallbackName.slice(1, 14));

    return normalizePetSpec({
      name,
      species,
      emoji: emojiMatch?.[0] || creatures[species] || '',
      primaryColor,
      secondaryColor,
      accentColor,
      eyeStyle,
      accessory,
      personality: `Custom ${species} companion created from your prompt: "${promptText.slice(0, 90)}".`,
    });
  }

  // -------------------- Procedural 128x128 Character Renderer --------------------
  function renderPetFrame(ctx, spec, rawAnimState, frameIdx, totalFrames, lookDirIdx = null) {
    ctx.clearRect(0, 0, SIZE, SIZE);
    const animState = resolveAnimState(rawAnimState);
    const legacyState =
      animState === 'runRight' || animState === 'runLeft'
        ? 'walk'
        : animState === 'running'
          ? 'talk'
          : animState === 'waiting'
            ? 'think'
            : animState === 'jump' || animState === 'wave' || animState === 'review'
              ? 'happy'
              : animState;
    const isLook = Number.isInteger(lookDirIdx) && lookDirIdx >= 0 && lookDirIdx < 16;
    const lookAngle = isLook ? (lookDirIdx / 16) * Math.PI * 2 - Math.PI / 2 : 0;
    const lookX = isLook ? Math.cos(lookAngle) * 3.2 : 0;
    const lookY = isLook ? Math.sin(lookAngle) * 2.2 : 0;

    const t = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
    const SCALE = SIZE / 64;
    const isAccurate = spec.styleMode !== 'stylized';
    const spriteKey = resolveSpriteSource(spec);
    const hasSprite = Boolean(spriteKey && spriteImageCache.has(spriteKey));

    let bobY = 0;
    let shiftX = 0;
    let scaleX = 1;
    let scaleY = 1;
    let tilt = 0;
    let mirrorX = animState === 'runLeft';

    if (isLook) {
      shiftX = lookX * 0.6;
      bobY = lookY * 0.45;
      tilt = lookX * 0.02;
    } else if (isAccurate) {
      if (animState === 'idle') {
        bobY = Math.sin(t) * 1.4;
        scaleY = 1 + Math.sin(t) * 0.015;
        scaleX = 1 - Math.sin(t) * 0.01;
      } else if (animState === 'runRight' || animState === 'runLeft') {
        bobY = -Math.abs(Math.sin(t * 2)) * 3.8;
        shiftX = Math.sin(t) * 3.0;
        tilt = Math.sin(t * 2) * 0.055;
      } else if (animState === 'wave') {
        bobY = -Math.abs(Math.sin(t)) * 1.8;
        tilt = Math.sin(t * 2) * 0.08;
      } else if (animState === 'jump') {
        bobY = -Math.abs(Math.sin(t)) * 8.5;
        scaleX = 1 - Math.sin(t * 2) * 0.04;
        scaleY = 1 + Math.sin(t * 2) * 0.05;
      } else if (animState === 'failed') {
        bobY = 2.2 + Math.sin(t) * 0.6;
        shiftX = Math.sin(t * 3) * 1.8;
        tilt = -0.06 + Math.sin(t * 2) * 0.03;
      } else if (animState === 'waiting') {
        bobY = Math.sin(t) * 0.9;
        tilt = -0.04 + Math.sin(t) * 0.015;
      } else if (animState === 'running') {
        bobY = -Math.abs(Math.sin(t * 2)) * 1.8;
        scaleY = 1 + Math.sin(t * 2) * 0.025;
      } else if (animState === 'review') {
        bobY = -Math.abs(Math.sin(t * 2)) * 3.4;
        scaleX = 1 + Math.sin(t * 2) * 0.025;
        scaleY = 1 - Math.sin(t * 2) * 0.02;
      }
    } else {
      if (animState === 'idle') {
        bobY = Math.sin(t) * 1.4;
        scaleX = 1 + Math.sin(t) * 0.03;
        scaleY = 1 - Math.sin(t) * 0.03;
      } else if (animState === 'runRight' || animState === 'runLeft') {
        bobY = -Math.abs(Math.sin(t * 2)) * 4.4;
        shiftX = Math.sin(t) * 2.4;
        tilt = Math.sin(t) * 0.1;
        scaleY = 1 + Math.cos(t * 2) * 0.05;
        scaleX = 1 - Math.cos(t * 2) * 0.04;
      } else if (animState === 'wave') {
        bobY = -Math.abs(Math.sin(t)) * 2.0;
        tilt = Math.sin(t * 2) * 0.11;
      } else if (animState === 'jump') {
        bobY = -Math.abs(Math.sin(t)) * 9.5;
        scaleX = 1 - Math.sin(t * 2) * 0.06;
        scaleY = 1 + Math.sin(t * 2) * 0.07;
      } else if (animState === 'failed') {
        bobY = 2.6 + Math.sin(t) * 0.6;
        shiftX = Math.sin(t * 3) * 2.1;
        tilt = -0.08 + Math.sin(t * 2) * 0.04;
      } else if (animState === 'waiting') {
        bobY = Math.sin(t) * 1.1;
        tilt = -0.07 + Math.sin(t) * 0.03;
      } else if (animState === 'running') {
        bobY = -Math.abs(Math.sin(t * 2)) * 2.2;
        tilt = Math.sin(t) * 0.04;
        scaleY = 1 + Math.sin(t * 2) * 0.04;
      } else if (animState === 'review') {
        bobY = -Math.abs(Math.sin(t * 2)) * 4.8;
        scaleX = 1 + Math.sin(t * 2) * 0.06;
        scaleY = 1 - Math.sin(t * 2) * 0.05;
      }
    }

    // Ground shadow
    const shadowScale = Math.max(0.55, 1 + (bobY / (isAccurate ? 2.5 : 1)) * 0.035);
    ctx.fillStyle = isAccurate ? 'rgba(0, 0, 0, 0.20)' : 'rgba(0, 0, 0, 0.24)';
    ctx.beginPath();
    ctx.ellipse(
      (32 + (isAccurate ? shiftX / SCALE : shiftX)) * SCALE,
      57 * SCALE,
      15 * SCALE * shadowScale,
      3.4 * SCALE * shadowScale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Dust puffs when running (cartoon/stylized only)
    if ((animState === 'runRight' || animState === 'runLeft') && !isAccurate) {
      const dustAlpha = (1 - ((frameIdx % 4) / 4)) * 0.5;
      ctx.fillStyle = `rgba(220, 230, 255, ${dustAlpha.toFixed(2)})`;
      const dustBase = animState === 'runLeft' ? 48 + (frameIdx % 4) * 2.5 : 16 - (frameIdx % 4) * 2.5;
      const dustDir = animState === 'runLeft' ? 4 : -4;
      ctx.beginPath();
      ctx.arc(dustBase * SCALE, 55 * SCALE, 2.4 * SCALE, 0, Math.PI * 2);
      ctx.arc((dustBase + dustDir) * SCALE, 56 * SCALE, 1.6 * SCALE, 0, Math.PI * 2);
      ctx.fill();
    }

    const tx = 32 * SCALE + (isAccurate ? shiftX : shiftX * SCALE);
    const ty = 38 * SCALE + (isAccurate ? bobY : bobY * SCALE);

    ctx.save();
    if (mirrorX) {
      ctx.translate(SIZE, 0);
      ctx.scale(-1, 1);
    }
    ctx.translate(tx, ty);
    ctx.rotate(tilt);
    ctx.scale(scaleX, scaleY);
    ctx.translate(-32 * SCALE, -38 * SCALE);

    if (hasSprite) {
      const spriteImg = spriteImageCache.get(spriteKey);
      if (spriteImg._layers) {
        drawArticulatedSpriteLayers(ctx, spriteImg._layers, spec, animState, t, lookX, lookY);
      } else {
        drawSpriteBody(ctx, spriteImg, spec);
      }
      if (spec.accessory && spec.accessory !== 'none') {
        ctx.save();
        ctx.scale(SCALE, SCALE);
        drawAccessory(ctx, spec, t);
        ctx.restore();
      }
    } else {
      ctx.save();
      ctx.scale(SCALE, SCALE);
      if (spec.shapes && spec.shapes.length > 0) {
        drawFreeformShapes(ctx, spec, legacyState, t);
        if (spec.addFace !== false) {
          drawEyesAndMouth(ctx, spec, legacyState, frameIdx, t, lookX, lookY);
        }
        drawAccessory(ctx, spec, t);
      } else if (spec.emoji) {
        drawEmojiBody(ctx, spec, legacyState, t);
        drawAccessory(ctx, spec, t);
      } else if (VALID_SPECIES.includes(spec.species)) {
        drawSpeciesBody(ctx, spec, legacyState, frameIdx, t);
        drawEyesAndMouth(ctx, spec, legacyState, frameIdx, t, lookX, lookY);
        drawAccessory(ctx, spec, t);
      } else {
        drawCustomMascotBody(ctx, spec, legacyState, t);
        drawEyesAndMouth(ctx, spec, legacyState, frameIdx, t, lookX, lookY);
        drawAccessory(ctx, spec, t);
      }
      ctx.restore();
    }

    ctx.restore();

    // Floating overlays
    if (!isLook) {
      drawStateEffects(ctx, spec, animState, frameIdx, t);
    }
  }

  function drawArticulatedSpriteLayers(ctx, layers, spec, animState, t, lookX = 0, lookY = 0) {
    const drawLayer = (img, dx = 0, dy = 0, rot = 0) => {
      if (!img) return;
      ctx.save();
      ctx.translate(64 + dx, 64 + dy);
      if (rot) ctx.rotate(rot);
      ctx.translate(-64, -64);
      drawSpriteBody(ctx, img, spec);
      ctx.restore();
    };

    const isRun = animState === 'runRight' || animState === 'runLeft';
    const backWag =
      animState === 'jump' || animState === 'review'
        ? Math.sin(t * 2) * 0.16
        : animState === 'failed'
          ? -0.08
          : Math.sin(t) * 0.06;
    const legLift = isRun ? Math.sin(t * 2) * 3.8 : animState === 'jump' ? -3 : 0;
    const headNod =
      lookY !== 0
        ? lookY * 0.7
        : animState === 'running'
          ? Math.sin(t * 2) * 2.2
          : animState === 'waiting'
            ? 1.2
            : animState === 'failed'
              ? 2.4
              : 0;
    const headShiftX = lookX !== 0 ? lookX * 0.9 : 0;
    const headTilt =
      animState === 'waiting'
        ? -0.07
        : animState === 'wave'
          ? Math.sin(t * 2) * 0.08
          : animState === 'review' || animState === 'jump'
            ? Math.sin(t * 2) * 0.05
            : animState === 'failed'
              ? -0.06
              : 0;

    drawLayer(layers.back, 0, Math.sin(t) * 0.8, backWag);
    drawLayer(layers.legs, isRun ? Math.cos(t * 2) * 1.8 : 0, Math.min(0, legLift), 0);
    drawLayer(layers.body, 0, Math.sin(t) * 0.6, 0);
    drawLayer(layers.head, headShiftX, headNod, headTilt);
  }

  function drawSpriteBody(ctx, img, spec) {
    const isPixel = spec.styleMode === 'pixel';
    ctx.save();
    ctx.imageSmoothingEnabled = !isPixel;
    if (!isPixel) ctx.imageSmoothingQuality = 'high';
    const boxSize = 112;
    const boxX = (SIZE - boxSize) / 2;
    const boxY = 58 - boxSize / 2;
    const iw = img.naturalWidth || img.width || boxSize;
    const ih = img.naturalHeight || img.height || boxSize;
    const scale = Math.min(boxSize / iw, boxSize / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = boxX + (boxSize - dw) / 2;
    const dy = boxY + (boxSize - dh) / 2;

    if (!img._hasTransparentBg) {
      roundRect(ctx, dx, dy, dw, dh, Math.min(18, dw * 0.18, dh * 0.18));
      ctx.clip();
    }
    if (isPixel && !img._pixelSprite) {
      const small = document.createElement('canvas');
      small.width = Math.max(1, Math.round(dw / 3));
      small.height = Math.max(1, Math.round(dh / 3));
      small.getContext('2d').drawImage(img, 0, 0, small.width, small.height);
      img._pixelSprite = small;
    }
    ctx.drawImage(isPixel ? img._pixelSprite : img, dx, dy, dw, dh);
    ctx.restore();
  }

  function drawFreeformShapes(ctx, spec, animState, t) {
    spec.shapes.forEach((sh) => {
      let dx = 0;
      let dy = 0;
      if (sh.part === 'leftleg' && animState === 'walk') dy = Math.sin(t * 2) * 3.5;
      else if (sh.part === 'rightleg' && animState === 'walk') dy = -Math.sin(t * 2) * 3.5;
      else if (sh.part === 'leftarm' && (animState === 'happy' || animState === 'talk')) dy = Math.sin(t * 2) * 3;
      else if (sh.part === 'rightarm' && (animState === 'happy' || animState === 'talk')) dy = -Math.sin(t * 2) * 3;
      else if (sh.part === 'accessory') dy = Math.sin(t) * 1.1;

      ctx.save();
      ctx.translate(dx, dy);
      if (sh.fill) ctx.fillStyle = sh.fill;
      if (sh.stroke) {
        ctx.strokeStyle = sh.stroke;
        ctx.lineWidth = sh.lineWidth || 2;
      }

      if (sh.type === 'circle') {
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, sh.r, 0, Math.PI * 2);
        if (sh.fill) ctx.fill();
        if (sh.stroke) ctx.stroke();
      } else if (sh.type === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(sh.x, sh.y, sh.rx, sh.ry, 0, 0, Math.PI * 2);
        if (sh.fill) ctx.fill();
        if (sh.stroke) ctx.stroke();
      } else if (sh.type === 'rect') {
        roundRect(ctx, sh.x, sh.y, sh.w, sh.h, sh.r || 0);
        if (sh.fill) ctx.fill();
        if (sh.stroke) ctx.stroke();
      } else if (sh.type === 'line') {
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sh.x1, sh.y1);
        ctx.lineTo(sh.x2, sh.y2);
        ctx.stroke();
      } else if (sh.type === 'polygon' && sh.points?.length >= 3) {
        ctx.beginPath();
        ctx.moveTo(sh.points[0][0], sh.points[0][1]);
        for (let i = 1; i < sh.points.length; i++) {
          ctx.lineTo(sh.points[i][0], sh.points[i][1]);
        }
        ctx.closePath();
        if (sh.fill) ctx.fill();
        if (sh.stroke) ctx.stroke();
      }
      ctx.restore();
    });
  }

  function drawEmojiBody(ctx, spec, animState, t) {
    const leftStep = animState === 'walk' ? Math.sin(t * 2) * 3.5 : 0;
    const rightStep = animState === 'walk' ? -Math.sin(t * 2) * 3.5 : 0;
    ctx.fillStyle = spec.primaryColor;
    roundRect(ctx, 22, 48 + leftStep, 7, 7, 3);
    ctx.fill();
    roundRect(ctx, 35, 48 + rightStep, 7, 7, 3);
    ctx.fill();

    ctx.font = '34px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(spec.emoji, 32, 34);
  }

  function drawCustomMascotBody(ctx, spec, animState, t) {
    const leftStep = animState === 'walk' ? Math.sin(t * 2) * 3.5 : 0;
    const rightStep = animState === 'walk' ? -Math.sin(t * 2) * 3.5 : 0;
    ctx.fillStyle = spec.primaryColor;
    roundRect(ctx, 22, 48 + leftStep, 7, 7, 3);
    ctx.fill();
    roundRect(ctx, 35, 48 + rightStep, 7, 7, 3);
    ctx.fill();

    // Rounded expressive mascot silhouette
    ctx.fillStyle = spec.primaryColor;
    roundRect(ctx, 14, 18, 36, 33, 16);
    ctx.fill();
    ctx.fillStyle = spec.secondaryColor;
    ctx.beginPath();
    ctx.ellipse(32, 42, 11, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = spec.accentColor;
    ctx.beginPath();
    ctx.arc(32, 16, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSpeciesBody(ctx, spec, animState, frameIdx, t) {
    const p = spec.primaryColor;
    const s = spec.secondaryColor;
    const a = spec.accentColor;
    const sp = spec.species;

    // Feet / legs (skip for slime and ghost)
    if (sp !== 'slime' && sp !== 'ghost') {
      const leftStep = animState === 'walk' ? Math.sin(t * 2) * 3.5 : 0;
      const rightStep = animState === 'walk' ? -Math.sin(t * 2) * 3.5 : 0;
      ctx.fillStyle = p;
      roundRect(ctx, 22, 48 + leftStep, 7, 7, 3);
      ctx.fill();
      roundRect(ctx, 35, 48 + rightStep, 7, 7, 3);
      ctx.fill();
    }

    // Tail for cat / fox / dragon
    if (sp === 'cat' || sp === 'fox' || sp === 'dragon') {
      ctx.save();
      ctx.strokeStyle = sp === 'fox' ? s : p;
      ctx.lineWidth = sp === 'fox' ? 5 : 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(46, 44);
      const wag = Math.sin(t + (animState === 'happy' ? t : 0)) * 5;
      ctx.quadraticCurveTo(56, 39 + wag, 54, 29 + wag);
      ctx.stroke();
      ctx.restore();
    }

    if (sp === 'robot') {
      // Antenna
      ctx.strokeStyle = s;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(32, 18);
      ctx.lineTo(32, 10);
      ctx.stroke();
      ctx.fillStyle = a;
      ctx.beginPath();
      ctx.arc(32, 9, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Head/body chassis
      ctx.fillStyle = p;
      roundRect(ctx, 14, 18, 36, 32, 9);
      ctx.fill();
      // Face screen
      ctx.fillStyle = '#0f172a';
      roundRect(ctx, 18, 23, 28, 19, 5);
      ctx.fill();
      // Chest panel
      ctx.fillStyle = s;
      roundRect(ctx, 24, 44, 16, 4, 2);
      ctx.fill();
      return;
    }

    if (sp === 'slime') {
      ctx.fillStyle = p;
      ctx.beginPath();
      ctx.moveTo(14, 47);
      ctx.quadraticCurveTo(14, 20, 32, 20);
      ctx.quadraticCurveTo(50, 20, 50, 47);
      ctx.quadraticCurveTo(50, 53, 32, 53);
      ctx.quadraticCurveTo(14, 53, 14, 47);
      ctx.fill();
      // Glossy highlight
      ctx.fillStyle = s;
      ctx.beginPath();
      ctx.ellipse(24, 29, 4.5, 2.5, -0.5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (sp === 'ghost') {
      ctx.fillStyle = p;
      ctx.beginPath();
      ctx.arc(32, 32, 17, Math.PI, 0);
      ctx.lineTo(49, 49);
      for (let i = 0; i < 3; i++) {
        const wx = 49 - i * 11.3;
        const wave = Math.sin(t + i) * 2;
        ctx.quadraticCurveTo(wx - 5.6, 54 + wave, wx - 11.3, 49);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = s;
      ctx.beginPath();
      ctx.ellipse(32, 41, 10, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (sp === 'alien') {
      // Twin antennae
      ctx.strokeStyle = p;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(24, 21);
      ctx.lineTo(19, 11);
      ctx.moveTo(40, 21);
      ctx.lineTo(45, 11);
      ctx.stroke();
      ctx.fillStyle = a;
      ctx.beginPath();
      ctx.arc(19, 11, 3, 0, Math.PI * 2);
      ctx.arc(45, 11, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    if (sp === 'cat' || sp === 'fox' || sp === 'owl') {
      // Pointed ears / tufts
      ctx.fillStyle = p;
      ctx.beginPath();
      ctx.moveTo(17, 26);
      ctx.lineTo(19, 12);
      ctx.lineTo(29, 20);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(47, 26);
      ctx.lineTo(45, 12);
      ctx.lineTo(35, 20);
      ctx.closePath();
      ctx.fill();

      // Inner ears
      ctx.fillStyle = s;
      ctx.beginPath();
      ctx.moveTo(20, 24);
      ctx.lineTo(21, 16);
      ctx.lineTo(26, 21);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(44, 24);
      ctx.lineTo(43, 16);
      ctx.lineTo(38, 21);
      ctx.closePath();
      ctx.fill();
    }

    if (sp === 'dragon') {
      // Little wings
      const flap = Math.sin(t * 2) * 3;
      ctx.fillStyle = a;
      ctx.beginPath();
      ctx.moveTo(15, 34);
      ctx.lineTo(6, 25 + flap);
      ctx.lineTo(14, 42);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(49, 34);
      ctx.lineTo(58, 25 + flap);
      ctx.lineTo(50, 42);
      ctx.closePath();
      ctx.fill();

      // Horns
      ctx.fillStyle = s;
      ctx.beginPath();
      ctx.moveTo(21, 21);
      ctx.lineTo(18, 10);
      ctx.lineTo(26, 18);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(43, 21);
      ctx.lineTo(46, 10);
      ctx.lineTo(38, 18);
      ctx.closePath();
      ctx.fill();
    }

    // Main rounded chubby body
    ctx.fillStyle = p;
    roundRect(ctx, 15, 19, 34, 32, 15);
    ctx.fill();

    // Belly patch
    ctx.fillStyle = s;
    ctx.beginPath();
    ctx.ellipse(32, 42, 10, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawEyesAndMouth(ctx, spec, animState, frameIdx, t, lookX = 0, lookY = 0) {
    const isBlink = animState === 'idle' && frameIdx === 6;
    const isRobot = spec.species === 'robot';
    const eyeY = spec.shapes?.length ? spec.faceY : (isRobot ? 31 : 32);
    const eyeLookY = lookY !== 0 ? lookY * 0.6 : animState === 'think' ? -1.5 : 0;
    const eyeLookX = lookX !== 0 ? lookX * 0.65 : animState === 'think' ? 1.5 : animState === 'walk' ? 1 : 0;

    // Cheeks
    if (!isRobot) {
      ctx.fillStyle = 'rgba(255, 130, 170, 0.45)';
      ctx.beginPath();
      ctx.ellipse(21, eyeY + 5, 3.2, 2, 0, 0, Math.PI * 2);
      ctx.ellipse(43, eyeY + 5, 3.2, 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const effectiveEye = animState === 'happy' ? 'happy' : spec.eyeStyle;

    if (effectiveEye === 'visor' || isRobot) {
      ctx.fillStyle = spec.accentColor;
      if (isBlink) {
        ctx.fillRect(22, eyeY, 7, 1.5);
        ctx.fillRect(35, eyeY, 7, 1.5);
      } else if (effectiveEye === 'happy') {
        ctx.strokeStyle = spec.accentColor;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(25.5, eyeY + 1, 3.5, Math.PI, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(38.5, eyeY + 1, 3.5, Math.PI, 0);
        ctx.stroke();
      } else {
        roundRect(ctx, 22 + eyeLookX, eyeY - 2 + eyeLookY, 6, 5, 2);
        ctx.fill();
        roundRect(ctx, 36 + eyeLookX, eyeY - 2 + eyeLookY, 6, 5, 2);
        ctx.fill();
      }
    } else if (effectiveEye === 'happy') {
      ctx.strokeStyle = '#1e1b4b';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(25, eyeY + 1, 3.3, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(39, eyeY + 1, 3.3, Math.PI, 0);
      ctx.stroke();
    } else if (effectiveEye === 'sleepy' || isBlink) {
      ctx.strokeStyle = '#1e1b4b';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(22, eyeY);
      ctx.lineTo(28, eyeY);
      ctx.moveTo(36, eyeY);
      ctx.lineTo(42, eyeY);
      ctx.stroke();
    } else {
      // Cute / starry eyes
      ctx.fillStyle = '#1e1b4b';
      ctx.beginPath();
      ctx.arc(25 + eyeLookX, eyeY + eyeLookY, 3.4, 0, Math.PI * 2);
      ctx.arc(39 + eyeLookX, eyeY + eyeLookY, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(24 + eyeLookX, eyeY - 1.1 + eyeLookY, 1.3, 0, Math.PI * 2);
      ctx.arc(38 + eyeLookX, eyeY - 1.1 + eyeLookY, 1.3, 0, Math.PI * 2);
      ctx.fill();
      if (effectiveEye === 'starry') {
        ctx.fillStyle = spec.accentColor;
        ctx.beginPath();
        ctx.arc(26.2 + eyeLookX, eyeY + 1.1 + eyeLookY, 0.9, 0, Math.PI * 2);
        ctx.arc(40.2 + eyeLookX, eyeY + 1.1 + eyeLookY, 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Mouth / Beak
    if (spec.species === 'owl') {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(30, 35);
      ctx.lineTo(34, 35);
      ctx.lineTo(32, animState === 'talk' && frameIdx % 2 === 0 ? 40 : 38);
      ctx.closePath();
      ctx.fill();
      return;
    }

    const mouthColor = isRobot ? spec.accentColor : '#1e1b4b';
    ctx.strokeStyle = mouthColor;
    ctx.fillStyle = mouthColor;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';

    if (animState === 'talk') {
      const openAmt = 1.5 + Math.abs(Math.sin(t * 2)) * 2.5;
      ctx.beginPath();
      ctx.ellipse(32, eyeY + 6, 3.2, openAmt, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (animState === 'think') {
      ctx.beginPath();
      ctx.arc(33, eyeY + 6, 1.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (animState === 'happy') {
      ctx.beginPath();
      ctx.arc(32, eyeY + 4.5, 4, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(30.2, eyeY + 5, 2, 0.1 * Math.PI, 0.95 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(33.8, eyeY + 5, 2, 0.05 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    }
  }

  function drawAccessory(ctx, spec, t) {
    const acc = spec.accessory;
    if (!acc || acc === 'none') return;

    if (acc === 'crown') {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(23, 19);
      ctx.lineTo(24, 10);
      ctx.lineTo(28, 15);
      ctx.lineTo(32, 8);
      ctx.lineTo(36, 15);
      ctx.lineTo(40, 10);
      ctx.lineTo(41, 19);
      ctx.closePath();
      ctx.fill();
    } else if (acc === 'hat') {
      ctx.fillStyle = spec.accentColor;
      roundRect(ctx, 20, 16, 24, 4, 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(24, 16);
      ctx.lineTo(33, 5);
      ctx.lineTo(40, 16);
      ctx.closePath();
      ctx.fill();
    } else if (acc === 'headphones') {
      ctx.strokeStyle = spec.accentColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(32, 30, 19, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.fillStyle = spec.accentColor;
      roundRect(ctx, 10, 27, 5, 11, 2.5);
      ctx.fill();
      roundRect(ctx, 49, 27, 5, 11, 2.5);
      ctx.fill();
    } else if (acc === 'bow') {
      ctx.fillStyle = spec.accentColor;
      ctx.beginPath();
      ctx.moveTo(32, 18);
      ctx.lineTo(24, 13);
      ctx.lineTo(24, 22);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(32, 18);
      ctx.lineTo(40, 13);
      ctx.lineTo(40, 22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(32, 17.5, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (acc === 'halo') {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(32, 10 + Math.sin(t) * 1.2, 10, 3.2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (acc === 'glasses') {
      const gy = spec.shapes?.length ? spec.faceY : 32;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(25, gy, 5.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(39, gy, 5.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(30.2, gy);
      ctx.lineTo(33.8, gy);
      ctx.stroke();
    }
  }

  function drawStateEffects(ctx, spec, animState, frameIdx, t) {
    const SCALE = SIZE / 64;
    ctx.save();
    ctx.scale(SCALE, SCALE);
    if (animState === 'waiting') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      roundRect(ctx, 41, 4, 19, 8.5, 4.2);
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        const activeDot = frameIdx % 3 === i;
        ctx.fillStyle = activeDot ? '#ffffff' : 'rgba(255, 255, 255, 0.42)';
        ctx.beginPath();
        ctx.arc(46 + i * 4.5, 8.2, activeDot ? 1.4 : 1.0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (animState === 'running') {
      ctx.fillStyle = spec.accentColor;
      for (let i = 0; i < 3; i++) {
        const h = 2.6 + Math.abs(Math.sin(t * 2 + i * 1.1)) * 4.5;
        roundRect(ctx, 48 + i * 3.5, 13 - h, 2.2, h, 1);
        ctx.fill();
      }
    } else if (animState === 'review') {
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(51, 11, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(48.3, 11.2);
      ctx.lineTo(50.3, 13.2);
      ctx.lineTo(54, 9);
      ctx.stroke();
    } else if (animState === 'failed') {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(51, 11, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(48.8, 8.8);
      ctx.lineTo(53.2, 13.2);
      ctx.moveTo(53.2, 8.8);
      ctx.lineTo(48.8, 13.2);
      ctx.stroke();
    } else if (animState === 'jump' || animState === 'wave') {
      const sparkleY = 12 + Math.sin(t * 2) * 2.2;
      ctx.fillStyle = '#facc15';
      drawStar(ctx, 12, sparkleY, 3.6);
      drawStar(ctx, 52, sparkleY + 2, 3.2);
    }
    ctx.restore();
  }

  function drawStar(ctx, cx, cy, r) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.35, cy - r * 0.35);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx + r * 0.35, cy + r * 0.35);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r * 0.35, cy + r * 0.35);
    ctx.lineTo(cx - r, cy);
    ctx.lineTo(cx - r * 0.35, cy - r * 0.35);
    ctx.closePath();
    ctx.fill();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // -------------------- Pure-JS GIF89a Encoder --------------------
  function encodeAnimatedGif(frames, width, height, delayCs = 12) {
    // Pass 1: Build popularity-weighted global palette (index 0 = transparent, up to 255 colors)
    const colorCounts = new Map();
    for (const imgData of frames) {
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 96) continue;
        const r = data[i] & 0xf8;
        const g = data[i + 1] & 0xf8;
        const b = data[i + 2] & 0xf8;
        const key = (r << 16) | (g << 8) | b;
        colorCounts.set(key, (colorCounts.get(key) || 0) + 1);
      }
    }

    const palette = [0, 0, 0]; // 0th color = transparent placeholder
    const colorToIndex = new Map();
    const topColors = Array.from(colorCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 255);
    for (const [key] of topColors) {
      const idx = palette.length / 3;
      palette.push((key >> 16) & 0xff, (key >> 8) & 0xff, key & 0xff);
      colorToIndex.set(key, idx);
    }
    const activePaletteCount = palette.length / 3;

    // Pass 2: Map pixels to palette index (caching nearest-color lookups per quantized key)
    const indexedFrames = frames.map((imgData) => {
      const data = imgData.data;
      const pixels = new Uint8Array(width * height);
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        if (data[i + 3] < 96) {
          pixels[p] = 0;
          continue;
        }
        const r = data[i] & 0xf8;
        const g = data[i + 1] & 0xf8;
        const b = data[i + 2] & 0xf8;
        const key = (r << 16) | (g << 8) | b;
        let idx = colorToIndex.get(key);
        if (idx === undefined) {
          idx = findNearestColor(palette, r, g, b, activePaletteCount);
          colorToIndex.set(key, idx);
        }
        pixels[p] = idx;
      }
      return pixels;
    });

    // Pad palette to 256 entries (8-bit color table)
    const colorTableSize = 256;
    while (palette.length < colorTableSize * 3) {
      palette.push(0, 0, 0);
    }

    const out = [];
    const writeStr = (str) => {
      for (let i = 0; i < str.length; i++) out.push(str.charCodeAt(i));
    };
    const writeShort = (v) => {
      out.push(v & 0xff, (v >> 8) & 0xff);
    };

    // Header + Logical Screen Descriptor
    writeStr('GIF89a');
    writeShort(width);
    writeShort(height);
    out.push(0xf7, 0x00, 0x00); // Global Color Table flag (1), 8-bit, size=7 (256 colors)
    for (let i = 0; i < palette.length; i++) out.push(palette[i]);

    // Netscape 2.0 Application Extension (infinite loop)
    out.push(0x21, 0xff, 0x0b);
    writeStr('NETSCAPE2.0');
    out.push(0x03, 0x01, 0x00, 0x00, 0x00);

    // Frames
    for (const pixels of indexedFrames) {
      // Graphic Control Extension: disposal=2 (restore bg), transparency=1, index=0
      out.push(0x21, 0xf9, 0x04, 0x09);
      writeShort(delayCs);
      out.push(0x00, 0x00);

      // Image Descriptor
      out.push(0x2c);
      writeShort(0);
      writeShort(0);
      writeShort(width);
      writeShort(height);
      out.push(0x00); // No local color table

      // LZW compressed pixel stream
      lzwEncode(pixels, 8, out);
    }

    out.push(0x3b); // GIF Trailer

    const bytes = new Uint8Array(out);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return 'data:image/gif;base64,' + btoa(binary);
  }

  function findNearestColor(palette, r, g, b, count) {
    let bestIdx = 1;
    let bestDist = Infinity;
    const limit = count || palette.length / 3;
    for (let idx = 1; idx < limit; idx++) {
      const dr = palette[idx * 3] - r;
      const dg = palette[idx * 3 + 1] - g;
      const db = palette[idx * 3 + 2] - b;
      const dist = dr * dr + dg * dg + db * db;
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    }
    return bestIdx;
  }

  function lzwEncode(pixels, minCodeSize, out) {
    out.push(minCodeSize);
    const clearCode = 1 << minCodeSize;
    const eoiCode = clearCode + 1;

    let codeSize = minCodeSize + 1;
    let nextCode = eoiCode + 1;
    let dict = new Map();

    const resetDict = () => {
      dict = new Map();
      codeSize = minCodeSize + 1;
      nextCode = eoiCode + 1;
    };

    let bitBuf = 0;
    let bitCount = 0;
    const subBlock = [];

    const flushSubBlock = () => {
      if (subBlock.length > 0) {
        out.push(subBlock.length);
        for (let i = 0; i < subBlock.length; i++) out.push(subBlock[i]);
        subBlock.length = 0;
      }
    };

    const writeCode = (code) => {
      bitBuf |= code << bitCount;
      bitCount += codeSize;
      while (bitCount >= 8) {
        subBlock.push(bitBuf & 0xff);
        bitBuf >>= 8;
        bitCount -= 8;
        if (subBlock.length === 255) flushSubBlock();
      }
    };

    resetDict();
    writeCode(clearCode);

    let prefix = pixels[0];
    for (let i = 1; i < pixels.length; i++) {
      const k = pixels[i];
      const key = (prefix << 8) | k;
      const hit = dict.get(key);
      if (hit !== undefined) {
        prefix = hit;
      } else {
        writeCode(prefix);
        if (nextCode < 4096) {
          dict.set(key, nextCode++);
          if (nextCode > 1 << codeSize && codeSize < 12) {
            codeSize++;
          }
        } else {
          writeCode(clearCode);
          resetDict();
        }
        prefix = k;
      }
    }

    writeCode(prefix);
    writeCode(eoiCode);
    if (bitCount > 0) {
      subBlock.push(bitBuf & 0xff);
    }
    flushSubBlock();
    out.push(0x00); // Block Terminator
  }

  function pixelSnapDataUrl(dataUrl, gridSize = 36) {
    return new Promise((resolve) => {
      if (!dataUrl) {
        resolve('');
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const small = document.createElement('canvas');
          small.width = gridSize;
          small.height = gridSize;
          const sCtx = small.getContext('2d', { willReadFrequently: true });
          sCtx.imageSmoothingEnabled = false;
          sCtx.drawImage(img, 0, 0, gridSize, gridSize);
          const sData = sCtx.getImageData(0, 0, gridSize, gridSize);
          for (let i = 0; i < sData.data.length; i += 4) {
            sData.data[i + 3] = sData.data[i + 3] >= 128 ? 255 : 0;
          }
          sCtx.putImageData(sData, 0, 0);

          const out = document.createElement('canvas');
          out.width = SIZE;
          out.height = SIZE;
          const oCtx = out.getContext('2d');
          oCtx.imageSmoothingEnabled = false;
          oCtx.drawImage(small, 0, 0, SIZE, SIZE);
          resolve(out.toDataURL('image/png'));
        } catch {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  function buildCodexSpriteSheet(rawSpec, { encodeDataUrl = false } = {}) {
    const spec = normalizePetSpec(rawSpec);
    const { cellWidth, cellHeight, cols, rows, width, height } = CODEX_V2_SPEC;
    const sheet = document.createElement('canvas');
    sheet.width = width;
    sheet.height = height;
    const sCtx = sheet.getContext('2d');
    const frameCtx = ensureCanvas();
    const drawScale = 1.25;
    const drawSize = SIZE * drawScale; // 160x160 centered inside 192x208 cell
    const padX = Math.floor((cellWidth - drawSize) / 2);
    const padY = Math.floor((cellHeight - drawSize) / 2) + 8;

    let activeCells = 0;
    let nonEmptyActive = 0;
    let unusedCells = 0;

    CODEX_V2_ROWS.forEach((rowDef) => {
      for (let col = 0; col < cols; col++) {
        if (col >= rowDef.frames) {
          unusedCells++;
          continue;
        }
        activeCells++;
        if (rowDef.state === 'look1') {
          renderPetFrame(frameCtx, spec, 'idle', 0, FRAME_COUNT, col);
        } else if (rowDef.state === 'look2') {
          renderPetFrame(frameCtx, spec, 'idle', 0, FRAME_COUNT, 8 + col);
        } else {
          renderPetFrame(frameCtx, spec, rowDef.state, col, rowDef.frames);
        }
        const cellData = frameCtx.getImageData(0, 0, SIZE, SIZE).data;
        let hasPixel = false;
        for (let i = 3; i < cellData.length; i += 4) {
          if (cellData[i] >= 32) {
            hasPixel = true;
            break;
          }
        }
        if (hasPixel) nonEmptyActive++;

        sCtx.imageSmoothingEnabled = spec.styleMode !== 'pixel';
        sCtx.drawImage(scratchCanvas, col * cellWidth + padX, rowDef.row * cellHeight + padY, drawSize, drawSize);
      }
    });

    const slug = spec.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom-pet';
    const manifest = {
      id: slug,
      displayName: spec.name,
      description: spec.personality,
      spriteVersionNumber: 2,
      spritesheetPath: 'spritesheet.png',
    };

    return {
      canvas: sheet,
      dataUrl: encodeDataUrl ? sheet.toDataURL('image/png') : '',
      manifest,
      qa: {
        width,
        height,
        rows,
        cols,
        activeCells,
        nonEmptyActive,
        unusedCells,
        passed: nonEmptyActive === activeCells && width === 1536 && height === 2288,
      },
    };
  }

  const lookFrameCache = new Map();
  function renderLookFrameDataUrl(rawSpec, dirIdx) {
    const spec = normalizePetSpec(rawSpec);
    const source = resolveSpriteSource(spec);
    const clampedDir = ((dirIdx % 16) + 16) % 16;
    const key = `${specSignature(spec)}|${spriteImageCache.has(source) ? 'loaded' : 'raw'}|look:${clampedDir}`;
    if (lookFrameCache.has(key)) return lookFrameCache.get(key);
    const ctx = ensureCanvas();
    renderPetFrame(ctx, spec, 'idle', 0, FRAME_COUNT, clampedDir);
    const url = scratchCanvas.toDataURL('image/png');
    if (lookFrameCache.size >= 128) lookFrameCache.delete(lookFrameCache.keys().next().value);
    lookFrameCache.set(key, url);
    return url;
  }

  function generatePetGifs(rawSpec) {
    const spec = normalizePetSpec(rawSpec);
    const source = resolveSpriteSource(spec);
    const key = specSignature(spec) + (spriteImageCache.has(source) ? '|loaded' : '');
    if (gifCache.has(key)) return gifCache.get(key);
    const result = {};
    const allKeys = [...ANIM_STATES, ...Object.keys(LEGACY_STATE_ALIASES), 'still'];
    for (const motion of allKeys) {
      const canonical = resolveAnimState(motion);
      Object.defineProperty(result, motion, { configurable: true, get() {
        const ctx = ensureCanvas();
        let url = spec.customGifUrl;
        if (!url && motion === 'still') {
          renderPetFrame(ctx, spec, 'idle', 0, FRAME_COUNT);
          url = scratchCanvas.toDataURL();
        } else if (!url) {
          const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
          const rowInfo = CODEX_V2_ROWS.find((r) => r.state === canonical);
          const count = isMobile ? 6 : (rowInfo ? Math.max(FRAME_COUNT, rowInfo.frames) : FRAME_COUNT);
          const frames = [];
          for (let f = 0; f < count; f++) {
            renderPetFrame(ctx, spec, canonical, f, count);
            frames.push(ctx.getImageData(0, 0, SIZE, SIZE));
          }
          const fast = ['runRight', 'runLeft', 'jump', 'running', 'review'].includes(canonical);
          const delayCs = isMobile ? (fast ? 11 : 14) : (fast ? 9 : 11);
          url = encodeAnimatedGif(frames, SIZE, SIZE, delayCs);
        }
        Object.defineProperty(result, motion, { value: url });
        return url;
      }});
    }
    if (gifCache.size >= 64) gifCache.delete(gifCache.keys().next().value);
    gifCache.set(key, result);
    return result;
  }

  window.PrismPet = {
    ANIM_STATES,
    CODEX_V2_SPEC,
    CODEX_V2_ROWS,
    VALID_SPECIES,
    VALID_EYES,
    VALID_ACCESSORIES,
    VALID_STYLE_MODES,
    PREMADE_PETS,
    resolveAnimState,
    normalizePetSpec,
    exportPetSpec,
    importPetSpec,
    sanitizeSvgMarkup,
    parsePetFromPrompt,
    preloadPetSprite,
    pixelSnapDataUrl,
    buildCodexSpriteSheet,
    renderLookFrameDataUrl,
    generatePetGifs,
  };
})();
