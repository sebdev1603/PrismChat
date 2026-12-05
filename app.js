/* ==========================================================================
   PrismChat — Google Account Sign-In + Gemini ChatGPT-Style Client
   ========================================================================== */

(() => {
  'use strict';

  const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

  const DEFAULT_MODELS = [
    {
      id: 'auto',
      label: 'Auto',
      description: 'Automatically picks the best model for your request',
      tier: 'auto',
    },
    {
      id: 'prismbot',
      label: 'PrismBot 2.0',
      description: 'Independent built-in AI model — deep data/file reasoning, charts, tools & optional Internet',
      tier: 'agent',
    },
    {
      id: 'gemini-3.5-flash-lite',
      label: 'Fast (Flash-Lite)',
      description: 'Quick everyday answers — works even without signing in',
      tier: 'free',
    },
    {
      id: 'gemini-4-hydrogen',
      label: 'Hydrogen',
      description: 'Capable free-tier model for everyday chat, writing & code',
      tier: 'free',
    },
    {
      id: 'gemini-4-neon',
      label: 'Thinking (Neon)',
      description: 'Balanced frontier reasoning for complex tasks & coding',
      tier: 'local',
    },
    {
      id: 'gemini-4-carbon',
      label: 'Pro (Carbon)',
      description: 'Deepest reasoning for advanced engineering, math & research',
      tier: 'local',
    },
  ];

  const FREE_FALLBACK_ORDER = [
    'gemini-3.5-flash-lite',
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-3.6-flash',
  ];

  const OPENAI_PROVIDERS = {
    openrouter: {
      label: 'OpenRouter',
      baseUrl: 'https://openrouter.ai/api/v1',
      keyPlaceholder: 'sk-or-v1-...',
      keyUrl: 'https://openrouter.ai/keys',
      keyLinkText: 'Get free OpenRouter key ↗',
      requiresKey: true,
      models: [
        {
          id: 'openrouter/free',
          label: 'OpenRouter Free (Auto)',
          description: 'Automatically routes to the best currently available free model',
          tier: 'free',
          provider: 'openai',
          reasoning: true,
        },
        {
          id: 'nvidia/nemotron-3-ultra-550b-a55b:free',
          label: 'Nemotron 3 Ultra 550B (Free)',
          description: '550B MoE deep reasoning & 1M context powerhouse',
          tier: 'free',
          provider: 'openai',
          reasoning: true,
        },
        {
          id: 'nvidia/nemotron-3.5-super-vl:free',
          label: 'Nemotron 3.5 Super VL (Free)',
          description: 'Multimodal text & image reasoning with 1M context',
          tier: 'free',
          provider: 'openai',
          reasoning: true,
          vision: true,
        },
        {
          id: 'google/gemma-4-31b-it:free',
          label: 'Gemma 4 31B (Free)',
          description: 'Reliable Google all-rounder supporting text & images (262K)',
          tier: 'free',
          provider: 'openai',
          reasoning: false,
          vision: true,
        },
        {
          id: 'cohere/north-mini-code:free',
          label: 'Cohere North Code (Free)',
          description: 'Specialized agentic coding model (256K context)',
          tier: 'free',
          provider: 'openai',
          reasoning: false,
          coding: true,
        },
        {
          id: 'nvidia/nemotron-3.5-lightning:free',
          label: 'Nemotron 3.5 Lightning (Free)',
          description: 'Ultra-fast 1M context model for instant replies',
          tier: 'free',
          provider: 'openai',
          reasoning: false,
        },
      ],
    },
    deepseek: {
      label: 'DeepSeek',
      baseUrl: 'https://api.deepseek.com/v1',
      keyPlaceholder: 'sk-...',
      keyUrl: 'https://platform.deepseek.com/api_keys',
      keyLinkText: 'Get DeepSeek key ↗',
      requiresKey: true,
      models: [
        {
          id: 'deepseek-chat',
          label: 'DeepSeek Flash / Chat',
          description: 'Fast DeepSeek chat model via DeepSeek Direct API',
          tier: 'openai',
          provider: 'openai',
          reasoning: false,
        },
        {
          id: 'deepseek-reasoner',
          label: 'DeepSeek Pro / Reasoner',
          description: 'DeepSeek R1 / Reasoner with step-by-step thinking',
          tier: 'openai',
          provider: 'openai',
          reasoning: true,
        },
      ],
    },
    openai: {
      label: 'OpenAI',
      baseUrl: 'https://api.openai.com/v1',
      keyPlaceholder: 'sk-proj-...',
      keyUrl: 'https://platform.openai.com/api-keys',
      keyLinkText: 'Get OpenAI key ↗',
      requiresKey: true,
      models: [
        {
          id: 'gpt-6.2-sol',
          label: 'GPT-6.2 Sol',
          description: 'OpenAI workhorse model via ChatGPT API',
          tier: 'openai',
          provider: 'openai',
          reasoning: true,
        },
        {
          id: 'gpt-4o-mini',
          label: 'GPT-4o Mini',
          description: 'Fast, lightweight OpenAI chat & vision model',
          tier: 'openai',
          provider: 'openai',
          reasoning: false,
        },
      ],
    },
    groq: {
      label: 'Groq',
      baseUrl: 'https://api.groq.com/openai/v1',
      keyPlaceholder: 'gsk_...',
      keyUrl: 'https://console.groq.com/keys',
      keyLinkText: 'Get free Groq key ↗',
      requiresKey: true,
      models: [
        {
          id: 'llama-3.3-70b-versatile',
          label: 'Llama 3.3 70B (Groq Free)',
          description: 'Ultra-fast free Llama 3.3 inference on Groq',
          tier: 'free',
          provider: 'openai',
          reasoning: false,
        },
        {
          id: 'deepseek-r1-distill-llama-70b',
          label: 'DeepSeek R1 70B (Groq Free)',
          description: 'Fast free DeepSeek R1 distilled reasoning on Groq',
          tier: 'free',
          provider: 'openai',
          reasoning: true,
        },
      ],
    },
    ollama: {
      label: 'Ollama',
      baseUrl: 'http://localhost:11434/v1',
      keyPlaceholder: '(no API key needed)',
      keyUrl: '',
      keyLinkText: '',
      requiresKey: false,
      models: [
        {
          id: 'deepseek-r1:8b',
          label: 'DeepSeek R1 8B (Local)',
          description: '100% free & private local DeepSeek model via Ollama',
          tier: 'free',
          provider: 'openai',
          reasoning: true,
        },
        {
          id: 'llama3.2',
          label: 'Llama 3.2 (Local)',
          description: 'Fast 100% free local model via Ollama',
          tier: 'free',
          provider: 'openai',
          reasoning: false,
        },
      ],
    },
  };

  // -------------------- Application State --------------------
  const state = {
    authMode: null, // 'guest' | 'google' | 'apikey' | 'antigravity' | 'demo'
    isLocalApp: false,
    guestLive: false,
    antigravityStatus: null,
    unlockedPaidWeb: false,
    accessToken: null,
    apiKey: '',
    googleClientId: '',
    gcpProjectId: '',
    includeCloudScope: false,
    openaiProvider: 'openrouter',
    openaiBaseUrl: 'https://openrouter.ai/api/v1',
    openaiApiKey: '',
    user: {
      id: 'local',
      name: 'Google User',
      email: '',
      picture: '',
    },
    models: [...DEFAULT_MODELS],
    liveModelIds: [],
    selectedModel: 'auto',
    pendingModelId: null,
    chats: [],
    activeChatId: null,
    attachments: [], // { name, mimeType, dataBase64, previewUrl }
    useSearchGrounding: false,
    showThinking: true,
    isStreaming: false,
    abortController: null,
    settings: {
      systemPrompt: '',
      prismbotTraining: '',
      prismbotThinkingMode: 'balanced',
      prismbotWebGpu: false,
      prismbotWebGpuModel: 'auto',
      temperature: 0.7,
      autoFallback: true,
    },
    dot: {
      open: false,
      activeTab: 'tasks',
      tasks: [],
      approvals: [],
      memory: [],
      activity: [],
      pollTimer: null,
      webTickTimer: null,
      lastApprovalCount: 0,
    },
    pet: {
      customPets: [],
      activePetId: null,
      currentAnim: 'idle',
      walkTimer: null,
      happyTimer: null,
      strollInterval: null,
      bubbleTimer: null,
      studioAnim: 'idle',
      uploadedGifUrl: '',
      studioAttachment: null,
      pictureMode: 'transform',
      studioGenerated: null,
      editingPetId: null,
      studioBeforeEdit: null,
      lastAgentSpec: null,
      isGeneratingPet: false,
    },
    theme: localStorage.getItem('prismchat_theme') || 'dark',
  };

  let tokenClient = null;
  let toastTimer = null;

  // -------------------- DOM References --------------------
  const $ = (id) => document.getElementById(id);

  const els = {
    authScreen: $('auth-screen'),
    authCloseBtn: $('auth-close-btn'),
    appShell: $('app-shell'),
    authTabs: document.querySelectorAll('.auth-tab'),
    tabGoogle: $('tab-google'),
    tabApiKey: $('tab-apikey'),
    tabAntigravity: $('tab-antigravity'),
    tabOpenai: $('tab-openai'),
    openaiProviderSelect: $('openai-provider-select'),
    openaiKeyLink: $('openai-key-link'),
    openaiApiKey: $('openai-api-key'),
    openaiBaseUrl: $('openai-base-url'),
    openaiSigninBtn: $('openai-signin-btn'),
    agLocalReady: $('ag-local-ready'),
    agWebDownload: $('ag-web-download'),
    agStatusText: $('ag-status-text'),
    agAuthUrlBox: $('ag-auth-url-box'),
    agSigninBtn: $('ag-signin-btn'),
    agEnterBtn: $('ag-enter-btn'),
    oauthClientId: $('oauth-client-id'),
    oauthGcpProject: $('oauth-gcp-project'),
    oauthFallbackKey: $('oauth-fallback-key'),
    oauthCloudScope: $('oauth-cloud-scope'),
    googleSigninBtn: $('google-signin-btn'),
    directApiKey: $('direct-api-key'),
    apikeySigninBtn: $('apikey-signin-btn'),
    demoModeBtn: $('demo-mode-btn'),
    authError: $('auth-error'),
    openSetupGuideBtn: $('open-setup-guide-btn'),
    currentOriginCode: $('current-origin-code'),

    sidebar: $('sidebar'),
    sidebarBackdrop: $('sidebar-backdrop'),
    sidebarCloseBtn: $('sidebar-close-btn'),
    sidebarOpenBtn: $('sidebar-open-btn'),
    newChatBtn: $('new-chat-btn'),
    chatSearchInput: $('chat-search-input'),
    chatList: $('chat-list'),

    accountMenuBtn: $('account-menu-btn'),
    accountPopover: $('account-popover'),
    authModeBadge: $('auth-mode-badge'),
    userAvatar: $('user-avatar'),
    userName: $('user-name'),
    userEmail: $('user-email'),
    openSettingsMenuBtn: $('open-settings-menu-btn'),
    refreshTokenBtn: $('refresh-token-btn'),
    signoutBtn: $('signout-btn'),
    signoutBtnLabel: $('signout-btn-label'),

    modelPickerBtn: $('model-picker-btn'),
    activeModelLabel: $('active-model-label'),
    modelDropdown: $('model-dropdown'),
    downloadLocalBtn: $('download-local-btn'),
    localModeBadge: $('local-mode-badge'),
    dotToggleBtn: $('dot-toggle-btn'),
    dotPulse: $('dot-pulse'),
    dotBadge: $('dot-badge'),
    dotDrawer: $('dot-drawer'),
    dotNotifyBtn: $('dot-notify-btn'),
    dotCloseBtn: $('dot-close-btn'),
    dotModeHint: $('dot-mode-hint'),
    dotTabs: document.querySelectorAll('.dot-tab'),
    dotApprovalsCount: $('dot-approvals-count'),
    dotPanelTasks: $('dot-panel-tasks'),
    dotPanelApprovals: $('dot-panel-approvals'),
    dotPanelMemory: $('dot-panel-memory'),
    dotPanelActivity: $('dot-panel-activity'),
    dotTaskTitle: $('dot-task-title'),
    dotTaskPrompt: $('dot-task-prompt'),
    dotTaskSchedule: $('dot-task-schedule'),
    dotTaskApproval: $('dot-task-approval'),
    dotAddTaskBtn: $('dot-add-task-btn'),
    dotTasksList: $('dot-tasks-list'),
    dotApprovalsList: $('dot-approvals-list'),
    dotMemoryInput: $('dot-memory-input'),
    dotAddMemoryBtn: $('dot-add-memory-btn'),
    dotMemoryList: $('dot-memory-list'),
    dotActivityList: $('dot-activity-list'),
    petToggleBtn: $('pet-toggle-btn'),
    petToggleLabel: $('pet-toggle-label'),
    petStage: $('pet-stage'),
    petBubble: $('pet-bubble'),
    petStageGif: $('pet-stage-gif'),
    petStageName: $('pet-stage-name'),
    petStageState: $('pet-stage-state'),
    petWalkBtn: $('pet-walk-btn'),
    petOpenStudioBtn: $('pet-open-studio-btn'),
    petModal: $('pet-modal'),
    petTabs: document.querySelectorAll('.pet-tab'),
    petTabGallery: $('pet-tab-gallery'),
    petTabStudio: $('pet-tab-studio'),
    petGalleryGrid: $('pet-gallery-grid'),
    petImportBtn: $('pet-import-btn'),
    petImportInput: $('pet-import-input'),
    petCancelEditBtn: $('pet-cancel-edit-btn'),
    petAiPromptInput: $('pet-ai-prompt-input'),
    petAiStyleSelect: $('pet-ai-style-select'),
    petPicDropzone: $('pet-pic-dropzone'),
    petAiAttachmentInput: $('pet-ai-attachment-input'),
    petAiAttachBtn: $('pet-ai-attach-btn'),
    petAiGenerateBtn: $('pet-ai-generate-btn'),
    petAiAttachmentPreview: $('pet-ai-attachment-preview'),
    petAiStatus: $('pet-ai-status'),
    petAgentSteps: $('pet-agent-steps'),
    petRefineRow: $('pet-refine-row'),
    petRefineInput: $('pet-refine-input'),
    petRefineBtn: $('pet-refine-btn'),
    petPreviewGif: $('pet-preview-gif'),
    petStudioAnimPills: $('pet-studio-anim-pills'),
    petDownloadGifBtn: $('pet-download-gif-btn'),
    petDownloadSheetBtn: $('pet-download-sheet-btn'),
    petDownloadManifestBtn: $('pet-download-manifest-btn'),
    petNameInput: $('pet-name-input'),
    petSpeciesSelect: $('pet-species-select'),
    petCustomRow: $('pet-custom-row'),
    petCustomTypeInput: $('pet-custom-type-input'),
    petCustomEmojiInput: $('pet-custom-emoji-input'),
    petEyeSelect: $('pet-eye-select'),
    petAccessorySelect: $('pet-accessory-select'),
    petColorPrimary: $('pet-color-primary'),
    petColorSecondary: $('pet-color-secondary'),
    petColorAccent: $('pet-color-accent'),
    petPersonalityInput: $('pet-personality-input'),
    petGifUpload: $('pet-gif-upload'),
    petSaveBtn: $('pet-save-btn'),
    topbarSigninBtn: $('topbar-signin-btn'),
    themeToggleBtn: $('theme-toggle-btn'),
    themeIconSun: $('theme-icon-sun'),
    themeIconMoon: $('theme-icon-moon'),
    hljsTheme: $('hljs-theme'),
    settingsBtn: $('settings-btn'),
    demoBanner: $('demo-banner'),
    demoBannerText: $('demo-banner-text'),
    demoConnectBtn: $('demo-connect-btn'),

    messagesScroll: $('messages-scroll'),
    welcomeScreen: $('welcome-screen'),
    welcomeHeading: $('welcome-heading'),
    messagesContainer: $('messages-container'),

    dropOverlay: $('drop-overlay'),
    attachmentsPreview: $('attachments-preview'),
    promptInput: $('prompt-input'),
    fileInput: $('file-input'),
    attachBtn: $('attach-btn'),
    searchGroundingBtn: $('search-grounding-btn'),
    internetAccessCheckbox: $('internet-access-checkbox'),
    thinkingToggleBtn: $('thinking-toggle-btn'),
    sendBtn: $('send-btn'),
    stopBtn: $('stop-btn'),

    settingsModal: $('settings-modal'),
    systemPromptInput: $('system-prompt-input'),
    prismbotTrainingInput: $('prismbot-training-input'),
    prismbotThinkingMode: $('prismbot-thinking-mode'),
    prismbotServerStatus: $('prismbot-server-status'),
    prismbotMemoryList: $('prismbot-memory-list'),
    prismbotMemoryClearBtn: $('prismbot-memory-clear-btn'),
    prismbotMemorySearch: $('prismbot-memory-search'),
    prismbotMemoryAddInput: $('prismbot-memory-add-input'),
    prismbotMemoryAddBtn: $('prismbot-memory-add-btn'),
    prismbotWebGpuGroup: $('prismbot-webgpu-group'),
    prismbotWebGpuCheckbox: $('prismbot-webgpu-checkbox'),
    prismbotWebGpuModel: $('prismbot-webgpu-model'),
    prismbotWebGpuProgressWrap: $('prismbot-webgpu-progress-wrap'),
    prismbotWebGpuProgressFill: $('prismbot-webgpu-progress-fill'),
    prismbotWebGpuStatusText: $('prismbot-webgpu-status-text'),
    prismbotWebGpuUnloadBtn: $('prismbot-webgpu-unload-btn'),
    prismbotCapabilitySummary: $('prismbot-capability-summary'),
    temperatureRange: $('temperature-range'),
    temperatureValue: $('temperature-value'),
    temperatureBadge: $('temperature-badge'),
    temperatureMode: $('temperature-mode'),
    temperatureHint: $('temperature-hint'),
    settingsAutoFallback: $('settings-auto-fallback'),
    settingsGcpProject: $('settings-gcp-project'),
    settingsApiKey: $('settings-api-key'),
    settingsOpenaiProvider: $('settings-openai-provider'),
    settingsOpenaiKey: $('settings-openai-key'),
    settingsOpenaiBaseUrl: $('settings-openai-base-url'),
    settingsPaidUnlockRow: $('settings-paid-unlock-row'),
    relockPaidWebBtn: $('relock-paid-web-btn'),
    clearAllChatsBtn: $('clear-all-chats-btn'),
    saveSettingsBtn: $('save-settings-btn'),

    setupGuideModal: $('setup-guide-modal'),
    localAppModal: $('local-app-modal'),
    localModalModelName: $('local-modal-model-name'),
    unlockPaidWebBtn: $('unlock-paid-web-btn'),
    paidVerifyStatus: $('paid-verify-status'),
    toast: $('toast'),
  };

  // -------------------- Initialization --------------------
  async function init() {
    applyTheme(state.theme);
    els.currentOriginCode.textContent = window.location.origin;

    // Load saved config from localStorage
    state.googleClientId = localStorage.getItem('prismchat_google_client_id') || '';
    state.gcpProjectId = localStorage.getItem('prismchat_gcp_project') || '';
    state.apiKey = localStorage.getItem('prismchat_api_key') || '';
    state.includeCloudScope = localStorage.getItem('prismchat_cloud_scope') === 'true';
    state.openaiProvider = localStorage.getItem('prismchat_openai_provider') || 'openrouter';
    if (!OPENAI_PROVIDERS[state.openaiProvider]) state.openaiProvider = 'openrouter';
    state.openaiBaseUrl =
      localStorage.getItem('prismchat_openai_base_url') ||
      OPENAI_PROVIDERS[state.openaiProvider].baseUrl;
    state.openaiApiKey = localStorage.getItem('prismchat_openai_key') || '';

    // Load optional server-side config.json / env vars / localApp runtime flag
    try {
      const res = await fetch('/api/config');
      if (res.ok) {
        const cfg = await res.json();
        state.isLocalApp = Boolean(cfg.localApp);
        state.guestLive = Boolean(cfg.guestLive);
        state.antigravityStatus = cfg.antigravity || null;
        if (cfg.googleClientId && !state.googleClientId) {
          state.googleClientId = cfg.googleClientId;
        }
        if (cfg.gcpProjectId && !state.gcpProjectId) {
          state.gcpProjectId = cfg.gcpProjectId;
        }
      }
    } catch {
      // Running as pure static site without server.py — ignore
    }

    els.oauthClientId.value = state.googleClientId;
    els.oauthGcpProject.value = state.gcpProjectId;
    els.oauthFallbackKey.value = state.apiKey;
    els.oauthCloudScope.checked = state.includeCloudScope;
    els.directApiKey.value = state.apiKey;
    els.openaiProviderSelect.value = state.openaiProvider;
    els.openaiApiKey.value = state.openaiApiKey;
    syncOpenAiProviderUI(state.openaiProvider, false);
    if (state.openaiBaseUrl) {
      els.openaiBaseUrl.value = state.openaiBaseUrl;
    }

    syncModelsForProvider();
    if (state.openaiProvider === 'openrouter') {
      fetchOpenRouterFreeModels();
    }
    loadSettings();
    configureRuntimeUI();
    bindEvents();
    initFluidPrismLogo();
    initPets();
    renderModelDropdown();

    // Restore prior session if saved
    const savedSession = localStorage.getItem('prismchat_session');
    if (savedSession) {
      try {
        const parsed = JSON.parse(savedSession);
        if (parsed.authMode === 'antigravity' && state.isLocalApp) {
          state.selectedModel = 'auto';
          enterApp({
            authMode: 'antigravity',
            user: parsed.user || {
              id: 'antigravity-local',
              name: 'Antigravity User',
              email: 'Local Isolated Session',
              picture: '',
            },
          });
          return;
        }
        if (parsed.authMode === 'openai') {
          const prov = OPENAI_PROVIDERS[state.openaiProvider];
          if (!prov.requiresKey || state.openaiApiKey) {
            if (prov.models?.[0]) state.selectedModel = prov.models[0].id;
            enterApp({
              authMode: 'openai',
              user: parsed.user || {
                id: `openai-${state.openaiProvider}`,
                name: `${prov.label} User`,
                email: prov.baseUrl,
                picture: '',
              },
            });
            return;
          }
        }
        if (parsed.authMode === 'apikey' && state.apiKey) {
          enterApp({
            authMode: 'apikey',
            user: parsed.user || { id: 'apikey-user', name: 'Gemini User', email: 'AI Studio API Key', picture: '' },
          });
          return;
        }
        if (parsed.authMode === 'google' && parsed.accessToken && parsed.expiresAt > Date.now() + 60000) {
          state.accessToken = parsed.accessToken;
          enterApp({
            authMode: 'google',
            user: parsed.user,
          });
          return;
        }
      } catch {
        // Ignore malformed session
      }
    }

    // Default: let visitors use PrismChat immediately without logging in
    enterGuestMode();
  }

  function detectOpenAiProviderFromKey(key) {
    const k = (key || '').trim();
    if (k.startsWith('sk-or-')) return 'openrouter';
    if (k.startsWith('gsk_')) return 'groq';
    if (k.startsWith('sk-proj-')) return 'openai';
    return null;
  }

  function syncOpenAiProviderUI(providerKey, isSettings = false) {
    const cfg = OPENAI_PROVIDERS[providerKey] || OPENAI_PROVIDERS.openrouter;
    if (isSettings) {
      if (els.settingsOpenaiBaseUrl) els.settingsOpenaiBaseUrl.value = cfg.baseUrl;
      if (els.settingsOpenaiKey) els.settingsOpenaiKey.placeholder = cfg.keyPlaceholder;
      return;
    }
    if (els.openaiBaseUrl) els.openaiBaseUrl.value = cfg.baseUrl;
    if (els.openaiApiKey) els.openaiApiKey.placeholder = cfg.keyPlaceholder;
    if (els.openaiKeyLink) {
      if (cfg.keyUrl) {
        els.openaiKeyLink.href = cfg.keyUrl;
        els.openaiKeyLink.textContent = cfg.keyLinkText;
        els.openaiKeyLink.classList.remove('hidden');
      } else {
        els.openaiKeyLink.classList.add('hidden');
      }
    }
  }

  function selectAuthTab(target) {
    els.authTabs.forEach((t) => {
      const active = t.dataset.authTab === target;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    els.tabApiKey.classList.toggle('active', target === 'apikey');
    els.tabGoogle.classList.toggle('active', target === 'google');
    els.tabAntigravity.classList.toggle('active', target === 'antigravity');
    if (els.tabOpenai) els.tabOpenai.classList.toggle('active', target === 'openai');
    hideAuthError();
  }

  function configureRuntimeUI() {
    if (state.isLocalApp) {
      els.downloadLocalBtn.classList.add('hidden');
      els.localModeBadge.classList.remove('hidden');
      els.agLocalReady.classList.remove('hidden');
      els.agWebDownload.classList.add('hidden');
      updateAntigravityStatusUI(state.antigravityStatus);
      selectAuthTab('antigravity');
    } else {
      els.downloadLocalBtn.classList.remove('hidden');
      els.localModeBadge.classList.add('hidden');
      els.agLocalReady.classList.add('hidden');
      els.agWebDownload.classList.remove('hidden');
      selectAuthTab('apikey');
    }
  }

  function updateAntigravityStatusUI(status) {
    if (!status) {
      els.agStatusText.textContent = 'Local Antigravity runtime ready.';
      return;
    }
    const parts = [];
    parts.push(status.sdkInstalled ? 'SDK installed' : 'SDK not installed');
    parts.push(status.cliInstalled ? 'agy CLI ready' : 'agy CLI not found');
    parts.push(status.hasCredentials ? 'Google credentials detected' : 'Not signed in yet');
    els.agStatusText.textContent = parts.join(' • ');
  }

  // -------------------- Event Bindings --------------------
  function bindEvents() {
    // Auth tabs
    els.authTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        selectAuthTab(tab.dataset.authTab);
      });
    });

    // Sign-in modal open/close & actions
    els.topbarSigninBtn.addEventListener('click', openAuthModal);
    els.authCloseBtn.addEventListener('click', closeAuthModal);
    els.authScreen.addEventListener('click', (e) => {
      if (e.target === els.authScreen) closeAuthModal();
    });
    els.googleSigninBtn.addEventListener('click', handleGoogleSignIn);
    els.apikeySigninBtn.addEventListener('click', handleApiKeySignIn);
    els.openaiProviderSelect.addEventListener('change', () => {
      syncOpenAiProviderUI(els.openaiProviderSelect.value, false);
      if (els.openaiProviderSelect.value === 'openrouter') fetchOpenRouterFreeModels();
    });
    els.openaiApiKey.addEventListener('input', () => {
      const detected = detectOpenAiProviderFromKey(els.openaiApiKey.value);
      if (detected && detected !== els.openaiProviderSelect.value) {
        els.openaiProviderSelect.value = detected;
        syncOpenAiProviderUI(detected, false);
        if (detected === 'openrouter') fetchOpenRouterFreeModels();
      }
    });
    els.settingsOpenaiProvider.addEventListener('change', () => {
      syncOpenAiProviderUI(els.settingsOpenaiProvider.value, true);
      if (els.settingsOpenaiProvider.value === 'openrouter') fetchOpenRouterFreeModels();
    });
    els.settingsOpenaiKey.addEventListener('input', () => {
      const detected = detectOpenAiProviderFromKey(els.settingsOpenaiKey.value);
      if (detected && detected !== els.settingsOpenaiProvider.value) {
        els.settingsOpenaiProvider.value = detected;
        syncOpenAiProviderUI(detected, true);
      }
    });
    els.openaiSigninBtn.addEventListener('click', handleOpenAiSignIn);
    els.agSigninBtn.addEventListener('click', handleAntigravityLogin);
    els.agEnterBtn.addEventListener('click', enterAntigravityApp);
    els.demoModeBtn.addEventListener('click', handleDemoSignIn);
    els.openSetupGuideBtn.addEventListener('click', () => openModal('setup-guide-modal'));

    // Local app modal & paid web verification
    els.downloadLocalBtn.addEventListener('click', () => {
      els.localModalModelName.textContent = 'Download PrismChat Local App';
      els.paidVerifyStatus.classList.add('hidden');
      openModal('local-app-modal');
    });
    els.unlockPaidWebBtn.addEventListener('click', verifyAndUnlockPaidKey);
    els.relockPaidWebBtn.addEventListener('click', () => resetPaidWebUnlock(true));

    // Sidebar toggle & search
    const phone = matchMedia('(max-width: 768px)');
    const actionsButton = document.getElementById('mobile-actions-btn');
    const actions = document.getElementById('header-actions');
    function setActionsOpen(open) {
      actionsButton.setAttribute('aria-expanded', String(open));
    }
    actionsButton.addEventListener('click', () => {
      setActionsOpen(actionsButton.getAttribute('aria-expanded') !== 'true');
    });
    document.addEventListener('click', event => {
      if (!actionsButton.contains(event.target) && !actions.contains(event.target)) setActionsOpen(false);
    }, true);
    actions.addEventListener('click', () => setActionsOpen(false));
    actions.addEventListener('focusout', event => {
      if (!actions.contains(event.relatedTarget)) setActionsOpen(false);
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && actionsButton.getAttribute('aria-expanded') === 'true') {
        setActionsOpen(false);
        actionsButton.focus();
      }
    });
    function fitPhoneViewport() {
      const viewport = window.visualViewport;
      if (phone.matches && viewport && viewport.scale === 1) {
        document.documentElement.style.setProperty('--phone-height', viewport.height + 'px');
      } else {
        document.documentElement.style.removeProperty('--phone-height');
      }
    }
    fitPhoneViewport();
    window.visualViewport?.addEventListener('resize', fitPhoneViewport);
    phone.addEventListener('change', () => {
      setActionsOpen(false);
      setSidebarOpen(!phone.matches);
      fitPhoneViewport();
    });
    els.sidebarCloseBtn.addEventListener('click', () => setSidebarOpen(false));
    els.sidebarOpenBtn.addEventListener('click', () => setSidebarOpen(true));
    els.sidebarBackdrop.addEventListener('click', () => setSidebarOpen(false));
    els.newChatBtn.addEventListener('click', startNewChat);
    els.chatSearchInput.addEventListener('input', renderChatList);

    // Account popover
    els.accountMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isHidden = els.accountPopover.classList.toggle('hidden');
      els.accountMenuBtn.setAttribute('aria-expanded', String(!isHidden));
    });
    els.openSettingsMenuBtn.addEventListener('click', () => {
      els.accountPopover.classList.add('hidden');
      openSettingsModal();
    });
    els.refreshTokenBtn.addEventListener('click', () => {
      els.accountPopover.classList.add('hidden');
      requestGoogleAccessToken(false);
    });
    els.signoutBtn.addEventListener('click', () => {
      if (state.authMode === 'guest' || state.authMode === 'demo') {
        els.accountPopover.classList.add('hidden');
        openAuthModal();
      } else {
        handleSignOut();
      }
    });

    // Topbar
    els.modelPickerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isHidden = els.modelDropdown.classList.toggle('hidden');
      els.modelPickerBtn.setAttribute('aria-expanded', String(!isHidden));
    });
    els.themeToggleBtn.addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    });
    els.settingsBtn.addEventListener('click', openSettingsModal);
    els.demoConnectBtn.addEventListener('click', openAuthModal);
    if (els.prismbotMemoryClearBtn) {
      els.prismbotMemoryClearBtn.addEventListener('click', () => {
        window.PrismBot?.clearLearnedFacts?.();
        renderPrismbotMemoryList();
      });
    }
    if (els.prismbotMemorySearch) {
      els.prismbotMemorySearch.addEventListener('input', () => {
        renderPrismbotMemoryList();
      });
    }
    if (els.prismbotMemoryAddBtn) {
      els.prismbotMemoryAddBtn.addEventListener('click', () => {
        const val = els.prismbotMemoryAddInput?.value?.trim();
        if (!val) return;
        window.PrismBot?.addMemory?.(val, { priority: 4 });
        if (els.prismbotMemoryAddInput) els.prismbotMemoryAddInput.value = '';
        renderPrismbotMemoryList();
      });
    }
    if (els.prismbotWebGpuUnloadBtn) {
      els.prismbotWebGpuUnloadBtn.addEventListener('click', async () => {
        await window.PrismBot?.unloadDesktopWebGpu?.();
        updatePrismbotWebGpuStatusUI(window.PrismBot?.getDesktopWebGpuStatus?.());
        showToast('Local browser model unloaded');
      });
    }
    if (els.prismbotWebGpuModel) {
      els.prismbotWebGpuModel.addEventListener('change', () => {
        refreshPrismbotCapabilitySummary();
      });
    }
    window.addEventListener('prismbot:webgpu-progress', (ev) => {
      updatePrismbotWebGpuStatusUI(ev.detail);
    });
    window.addEventListener('prismbot:memory-ready', () => {
      if (els.prismbotMemoryList) renderPrismbotMemoryList();
    });
    window.addEventListener('prismbot:memory-error', (ev) => {
      const detail = ev.detail || {};
      showToast(`Memory save failed (${detail.operation || 'storage'}): ${detail.message || 'storage unavailable'}`);
      if (els.prismbotMemoryList) renderPrismbotMemoryList();
    });

    // Prism Dot drawer & actions
    els.dotToggleBtn.addEventListener('click', () => setDotDrawerOpen(!state.dot.open));
    els.dotCloseBtn.addEventListener('click', () => setDotDrawerOpen(false));
    els.dotNotifyBtn.addEventListener('click', requestDotNotifications);
    els.dotTabs.forEach((tab) => {
      tab.addEventListener('click', () => selectDotTab(tab.dataset.dotTab));
    });
    els.dotAddTaskBtn.addEventListener('click', createDotTaskFromUI);
    els.dotAddMemoryBtn.addEventListener('click', addDotMemoryFromUI);

    // Pet Studio & Stage events
    els.petToggleBtn.addEventListener('click', () => openPetModal('gallery'));
    els.petOpenStudioBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openPetModal('gallery');
    });
    els.petWalkBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerPetWalk(5000);
    });
    els.petStage.querySelector('.pet-stage-body').addEventListener('click', () => {
      triggerPetHappy();
    });
    els.petTabs.forEach((tab) => {
      tab.addEventListener('click', () => selectPetTab(tab.dataset.petTab));
    });
    els.petImportBtn.addEventListener('click', () => els.petImportInput.click());
    els.petImportInput.addEventListener('change', importPetFromFile);
    els.petCancelEditBtn.addEventListener('click', () => {
      finishPetEdit();
      selectPetTab('gallery');
      els.petGalleryGrid.querySelector('.pet-card.active button')?.focus();
    });
    els.petStudioAnimPills.querySelectorAll('.pet-anim-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        state.pet.studioAnim = pill.dataset.petAnim || 'idle';
        els.petStudioAnimPills.querySelectorAll('.pet-anim-pill').forEach((p) => {
          p.classList.toggle('active', p === pill);
        });
        updatePetStudioPreview();
      });
    });
    [els.petSpeciesSelect, els.petCustomTypeInput, els.petCustomEmojiInput].forEach((input) => {
      const onBodyChange = () => {
        if (!state.pet.editingPetId || input === els.petSpeciesSelect) {
          state.pet.uploadedGifUrl = '';
          state.pet.studioGenerated = null;
        }
        els.petCustomRow.classList.toggle('hidden', els.petSpeciesSelect.value !== 'custom');
        updatePetStudioPreview();
      };
      input.addEventListener('input', onBodyChange);
      input.addEventListener('change', onBodyChange);
    });
    [
      els.petNameInput,
      els.petEyeSelect,
      els.petAccessorySelect,
      els.petColorPrimary,
      els.petColorSecondary,
      els.petColorAccent,
    ].forEach((input) => {
      const onDetailChange = () => {
        if (!state.pet.editingPetId) state.pet.uploadedGifUrl = '';
        updatePetStudioPreview();
      };
      input.addEventListener('input', onDetailChange);
      input.addEventListener('change', onDetailChange);
    });
    els.petAiStyleSelect.addEventListener('change', updatePetStudioPreview);
    els.petAiAttachBtn.addEventListener('click', () => els.petAiAttachmentInput.click());
    if (els.petPicDropzone) {
      els.petPicDropzone.addEventListener('click', (e) => {
        if (e.target.closest('button, input, select, label')) return;
        els.petAiAttachmentInput.click();
      });
      els.petPicDropzone.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target === els.petPicDropzone) {
          e.preventDefault();
          els.petAiAttachmentInput.click();
        }
      });
      ['dragenter', 'dragover'].forEach((evt) => {
        els.petPicDropzone.addEventListener(evt, (e) => {
          e.preventDefault();
          e.stopPropagation();
          els.petPicDropzone.classList.add('dragover');
        });
      });
      ['dragleave', 'drop'].forEach((evt) => {
        els.petPicDropzone.addEventListener(evt, (e) => {
          e.preventDefault();
          e.stopPropagation();
          els.petPicDropzone.classList.remove('dragover');
        });
      });
      els.petPicDropzone.addEventListener('drop', (e) => {
        const file = e.dataTransfer?.files?.[0];
        if (file) handlePetStudioAttachment(file);
      });
    }
    if (els.petModal) {
      els.petModal.addEventListener('paste', (e) => {
        const items = e.clipboardData?.items;
        if (!items) return;
        for (const item of items) {
          if (item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) {
              e.preventDefault();
              handlePetStudioAttachment(file);
              break;
            }
          }
        }
      });
    }
    document.querySelectorAll('.pet-prompt-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        els.petAiPromptInput.value = chip.dataset.petPrompt || chip.textContent.trim();
        els.petAiPromptInput.focus();
      });
    });
    els.petAiAttachmentInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) handlePetStudioAttachment(file);
      e.target.value = '';
    });
    els.petAiGenerateBtn.addEventListener('click', () => generatePetFromStudioPrompt(''));
    els.petAiPromptInput.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        generatePetFromStudioPrompt('');
      }
    });
    if (els.petRefineBtn && els.petRefineInput) {
      els.petRefineBtn.addEventListener('click', () => {
        const note = els.petRefineInput.value.trim();
        if (!note) {
          showToast('Enter a refinement instruction first');
          els.petRefineInput.focus();
          return;
        }
        generatePetFromStudioPrompt(note);
      });
      els.petRefineInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          els.petRefineBtn.click();
        }
      });
    }
    els.petGifUpload.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 4 * 1024 * 1024) {
        showToast('GIF file must be under 4 MB');
        return;
      }
      try {
        const url = await readFileAsDataURL(file);
        if (e.target.files?.[0] !== file) return;
        if (!url.startsWith('data:image/')) {
          showToast('Choose an image file for your pet.');
          return;
        }
        state.pet.uploadedGifUrl = url;
        updatePetStudioPreview();
        showToast('Custom image loaded!');
      } catch {
        showToast('Could not read the pet image.');
      }
    });
    els.petSaveBtn.addEventListener('click', saveCustomPetFromStudio);
    if (els.petDownloadSheetBtn) {
      els.petDownloadSheetBtn.addEventListener('click', () => {
        if (!window.PrismPet?.buildCodexSpriteSheet) return;
        const spec = getStudioPetSpec();
        const atlas = window.PrismPet.buildCodexSpriteSheet(spec, { encodeDataUrl: true });
        const a = document.createElement('a');
        a.href = atlas.dataUrl;
        a.download = `${atlas.manifest.id}-spritesheet-v2.png`;
        a.click();
        showToast(`Exported ${atlas.qa.width}×${atlas.qa.height} V2 Sprite Sheet (${atlas.qa.nonEmptyActive} frames)`);
      });
    }
    if (els.petDownloadManifestBtn) {
      els.petDownloadManifestBtn.addEventListener('click', () => {
        if (!window.PrismPet?.buildCodexSpriteSheet) return;
        const spec = getStudioPetSpec();
        const atlas = window.PrismPet.buildCodexSpriteSheet(spec, { encodeDataUrl: false });
        downloadPetJson(JSON.stringify(atlas.manifest, null, 2), 'pet.json');
        showToast('Exported Dots V2 pet.json manifest');
      });
    }

    document.getElementById('welcome-studio').onclick = () => openPetModal('studio');

    // Starter prompt cards
    document.querySelectorAll('.starter-card').forEach((card) => {
      card.addEventListener('click', () => {
        const prompt = card.dataset.prompt;
        if (prompt) {
          els.promptInput.value = prompt;
          autoResizeTextarea();
          updateSendButtonState();
          sendMessage();
        }
      });
    });

    // Composer input
    els.promptInput.addEventListener('input', () => {
      autoResizeTextarea();
      updateSendButtonState();
    });

    els.promptInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && (!phone.matches || e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        if (!state.isStreaming && !els.sendBtn.disabled) {
          sendMessage();
        }
      }
    });

    els.promptInput.addEventListener('paste', (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const files = [];
      for (const item of items) {
        if (item.kind === 'file') {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length > 0) {
        handleFiles(files);
      }
    });

    els.sendBtn.addEventListener('click', sendMessage);
    els.stopBtn.addEventListener('click', stopStreaming);

    // Attachments & drag/drop
    els.attachBtn.addEventListener('click', () => els.fileInput.click());
    els.fileInput.addEventListener('change', (e) => {
      if (e.target.files?.length) {
        handleFiles(Array.from(e.target.files));
        e.target.value = '';
      }
    });

    const composerWrap = document.querySelector('.composer-wrap');
    composerWrap.addEventListener('dragover', (e) => {
      e.preventDefault();
      els.dropOverlay.classList.remove('hidden');
    });
    composerWrap.addEventListener('dragleave', (e) => {
      if (!composerWrap.contains(e.relatedTarget)) {
        els.dropOverlay.classList.add('hidden');
      }
    });
    composerWrap.addEventListener('drop', (e) => {
      e.preventDefault();
      els.dropOverlay.classList.add('hidden');
      if (e.dataTransfer?.files?.length) {
        handleFiles(Array.from(e.dataTransfer.files));
      }
    });

    // Internet access checkbox (used by PrismBot & Gemini Search grounding)
    if (els.internetAccessCheckbox) {
      els.internetAccessCheckbox.addEventListener('change', () => {
        state.useSearchGrounding = els.internetAccessCheckbox.checked;
        els.searchGroundingBtn.classList.toggle('active', state.useSearchGrounding);
        showToast(state.useSearchGrounding ? 'Internet access enabled' : 'Internet access disabled');
      });
    }

    document.querySelectorAll('.prismbot-train-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        if (!els.prismbotTrainingInput) return;
        const rule = chip.dataset.trainRule || '';
        const cur = els.prismbotTrainingInput.value.trim();
        els.prismbotTrainingInput.value = cur ? `${cur}\n${rule}` : rule;
        els.prismbotTrainingInput.focus();
      });
    });

    // AI Thinking / Reasoning toggle
    els.thinkingToggleBtn.addEventListener('click', () => {
      state.showThinking = !state.showThinking;
      els.thinkingToggleBtn.classList.toggle('active', state.showThinking);
      els.thinkingToggleBtn.setAttribute('aria-pressed', String(state.showThinking));
      showToast(state.showThinking ? 'AI thinking process visible' : 'AI thinking process hidden');
    });

    // Settings modal
    els.temperatureRange.addEventListener('input', () => {
      updateTemperatureUI(els.temperatureRange.value);
    });
    els.saveSettingsBtn.addEventListener('click', saveSettingsFromModal);
    els.clearAllChatsBtn.addEventListener('click', () => {
      if (confirm('Delete all conversations for this account? This cannot be undone.')) {
        state.chats = [];
        state.activeChatId = null;
        persistChats();
        renderChatList();
        renderActiveChat();
        closeModal('settings-modal');
        showToast('All chats deleted');
      }
    });

    // Close modals & popovers
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-overlay').forEach((overlay) => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.classList.add('hidden');
      });
    });

    document.addEventListener('click', () => {
      els.modelDropdown.classList.add('hidden');
      els.accountPopover.classList.add('hidden');
    });

    // Keyboard shortcut: Ctrl+Shift+O for new chat
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        if (!els.appShell.classList.contains('hidden')) {
          startNewChat();
        }
      }
    });
  }

  // -------------------- Authentication --------------------
  function showAuthError(msg) {
    els.authError.textContent = msg;
    els.authError.classList.remove('hidden');
  }

  function hideAuthError() {
    els.authError.classList.add('hidden');
  }

  function handleGoogleSignIn() {
    hideAuthError();
    const clientId = els.oauthClientId.value.trim();
    if (!clientId) {
      showAuthError('Please enter your Google OAuth Client ID first (click "How to get one?" for 1-minute setup).');
      return;
    }

    state.googleClientId = clientId;
    state.gcpProjectId = els.oauthGcpProject.value.trim();
    state.apiKey = els.oauthFallbackKey.value.trim();
    state.includeCloudScope = els.oauthCloudScope.checked;

    localStorage.setItem('prismchat_google_client_id', state.googleClientId);
    localStorage.setItem('prismchat_gcp_project', state.gcpProjectId);
    localStorage.setItem('prismchat_cloud_scope', String(state.includeCloudScope));
    if (state.apiKey) {
      localStorage.setItem('prismchat_api_key', state.apiKey);
    }

    if (!window.google?.accounts?.oauth2) {
      showAuthError('Google Identity Services script is still loading or blocked. Please check your internet connection and try again.');
      return;
    }

    requestGoogleAccessToken(true);
  }

  function requestGoogleAccessToken(promptSelectAccount) {
    const scopes = [
      'openid',
      'https://www.googleapis.com/auth/userinfo.profile',
      'https://www.googleapis.com/auth/userinfo.email',
      'https://www.googleapis.com/auth/generative-language.retriever',
    ];
    if (state.includeCloudScope) {
      scopes.push('https://www.googleapis.com/auth/cloud-platform');
    }

    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: state.googleClientId,
      scope: scopes.join(' '),
      callback: async (tokenResponse) => {
        if (tokenResponse.error) {
          showAuthError(`Google Sign-In failed: ${tokenResponse.error_description || tokenResponse.error}`);
          return;
        }
        state.accessToken = tokenResponse.access_token;
        const expiresAt = Date.now() + (Number(tokenResponse.expires_in) || 3500) * 1000;

        // Fetch Google profile info
        let user = { id: 'google-user', name: 'Google Account', email: '', picture: '' };
        try {
          const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${state.accessToken}` },
          });
          if (infoRes.ok) {
            const info = await infoRes.json();
            user = {
              id: info.sub || info.email || 'google-user',
              name: info.name || info.email || 'Google Account',
              email: info.email || '',
              picture: info.picture || '',
            };
          }
        } catch {
          // Proceed even if userinfo fetch fails
        }

        localStorage.setItem(
          'prismchat_session',
          JSON.stringify({ authMode: 'google', accessToken: state.accessToken, expiresAt, user })
        );

        enterApp({ authMode: 'google', user });
        showToast(`Signed in as ${user.name}`);
      },
    });

    tokenClient.requestAccessToken({ prompt: promptSelectAccount ? 'select_account' : '' });
  }

  function handleApiKeySignIn() {
    hideAuthError();
    const key = els.directApiKey.value.trim();
    if (!key) {
      showAuthError('Please enter your Google AI Studio API key.');
      return;
    }
    const keyChanged = key !== state.apiKey;
    state.apiKey = key;
    localStorage.setItem('prismchat_api_key', key);
    if (els.settingsApiKey) els.settingsApiKey.value = key;
    if (keyChanged) {
      resetPaidWebUnlock(false);
    }

    if (state.pendingModelId && !isOpenAiModelId(state.pendingModelId)) {
      state.selectedModel = state.pendingModelId;
    } else if (isOpenAiModelId(state.selectedModel)) {
      state.selectedModel = 'gemini-4-hydrogen';
    }
    state.pendingModelId = null;

    const user = {
      id: 'apikey-user',
      name: 'Gemini User',
      email: 'AI Studio API Key',
      picture: '',
    };
    localStorage.setItem('prismchat_session', JSON.stringify({ authMode: 'apikey', user }));
    enterApp({ authMode: 'apikey', user });
  }

  function handleOpenAiSignIn() {
    hideAuthError();
    const providerKey = els.openaiProviderSelect.value || 'openrouter';
    const cfg = OPENAI_PROVIDERS[providerKey] || OPENAI_PROVIDERS.openrouter;
    const key = els.openaiApiKey.value.trim();
    const baseUrl = (els.openaiBaseUrl.value.trim() || cfg.baseUrl).replace(/\/+$/, '');

    if (cfg.requiresKey && !key) {
      showAuthError(`Please enter your ${cfg.label} API key.`);
      return;
    }

    state.openaiProvider = providerKey;
    state.openaiBaseUrl = baseUrl;
    state.openaiApiKey = key;
    localStorage.setItem('prismchat_openai_provider', providerKey);
    localStorage.setItem('prismchat_openai_base_url', baseUrl);
    if (els.settingsOpenaiKey) els.settingsOpenaiKey.value = key;
    if (key) {
      localStorage.setItem('prismchat_openai_key', key);
    } else {
      localStorage.removeItem('prismchat_openai_key');
    }

    syncModelsForProvider();
    if (providerKey === 'openrouter') {
      fetchOpenRouterFreeModels();
    }
    if (state.pendingModelId && isOpenAiModelId(state.pendingModelId)) {
      state.selectedModel = state.pendingModelId;
    } else if (cfg.models?.[0]) {
      state.selectedModel = cfg.models[0].id;
    }
    state.pendingModelId = null;

    const user = {
      id: `openai-${providerKey}`,
      name: `${cfg.label} User`,
      email: cfg.models?.[0]?.label || cfg.baseUrl,
      picture: '',
    };
    localStorage.setItem('prismchat_session', JSON.stringify({ authMode: 'openai', user }));
    enterApp({ authMode: 'openai', user });
  }

  function handleDemoSignIn() {
    hideAuthError();
    const user = {
      id: 'demo-user',
      name: 'Demo User',
      email: 'demo@prismchat.local',
      picture: '',
    };
    enterApp({ authMode: 'demo', user });
  }

  async function handleAntigravityLogin() {
    hideAuthError();
    els.agAuthUrlBox.classList.add('hidden');
    els.agSigninBtn.disabled = true;
    try {
      const res = await fetch('/api/antigravity/login', { method: 'POST' });
      const data = await res.json();
      if (data.status) {
        state.antigravityStatus = data.status;
        updateAntigravityStatusUI(data.status);
      }
      if (data.authUrl) {
        els.agAuthUrlBox.innerHTML = '';
        const label = document.createElement('div');
        label.textContent = data.message || 'Open link to sign in:';
        label.style.marginBottom = '6px';
        const link = document.createElement('a');
        link.href = data.authUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = data.authUrl;
        els.agAuthUrlBox.appendChild(label);
        els.agAuthUrlBox.appendChild(link);
        els.agAuthUrlBox.classList.remove('hidden');
      } else if (!data.ok) {
        showAuthError(data.message || 'Could not start Antigravity login.');
      } else {
        showToast(data.message || 'Antigravity ready');
      }
    } catch (err) {
      showAuthError(`Local Antigravity login failed: ${err.message}`);
    } finally {
      els.agSigninBtn.disabled = false;
    }
  }

  function openAuthModal() {
    hideAuthError();
    if (els.directApiKey) els.directApiKey.value = state.apiKey || '';
    if (els.openaiApiKey) els.openaiApiKey.value = state.openaiApiKey || '';
    els.authScreen.classList.remove('hidden');
  }

  function closeAuthModal() {
    els.authScreen.classList.add('hidden');
  }

  function clearStoredApiKey() {
    state.apiKey = '';
    localStorage.removeItem('prismchat_api_key');
    els.directApiKey.value = '';
    els.oauthFallbackKey.value = '';
    els.settingsApiKey.value = '';
    state.openaiApiKey = '';
    localStorage.removeItem('prismchat_openai_key');
    els.openaiApiKey.value = '';
    els.settingsOpenaiKey.value = '';
  }

  function enterGuestMode() {
    clearStoredApiKey();
    state.selectedModel = 'auto';
    enterApp({
      authMode: 'guest',
      user: {
        id: 'guest',
        name: 'Guest',
        email: 'Sign in for Gemini 4 Hydrogen',
        picture: '',
      },
    });
  }

  function enterAntigravityApp() {
    hideAuthError();
    const user = {
      id: 'antigravity-local',
      name: 'Antigravity User',
      email: 'Local Isolated Session',
      picture: '',
    };
    state.selectedModel = 'auto';
    localStorage.setItem('prismchat_session', JSON.stringify({ authMode: 'antigravity', user }));
    enterApp({ authMode: 'antigravity', user });
  }

  function getCredentialSignature() {
    if (state.authMode === 'guest' || state.authMode === 'demo' || state.authMode === 'antigravity') {
      return '';
    }
    if (state.apiKey) {
      return `apikey:${state.apiKey.length}:${state.apiKey.slice(0, 6)}:${state.apiKey.slice(-4)}`;
    }
    if (state.authMode === 'google' && state.accessToken && state.user?.id) {
      return `google:${state.user.id}`;
    }
    return '';
  }

  function resetPaidWebUnlock(showFeedback = false) {
    state.unlockedPaidWeb = false;
    localStorage.removeItem('prismchat_unlocked_paid_web');
    localStorage.removeItem('prismchat_unlocked_paid_web_sig');

    if (!state.isLocalApp) {
      const currentModelObj = state.models.find((m) => m.id === state.selectedModel);
      if (currentModelObj && isModelLocked(currentModelObj)) {
        state.selectedModel = 'auto';
      }
    }

    if (els.settingsPaidUnlockRow) {
      els.settingsPaidUnlockRow.classList.add('hidden');
    }
    renderModelDropdown();

    if (showFeedback) {
      showToast('Pro models re-locked — returned to Free / Local App mode');
    }
  }

  async function verifyAndUnlockPaidKey() {
    els.paidVerifyStatus.classList.add('hidden');

    if (state.authMode === 'guest' || state.authMode === 'demo' || (!state.apiKey && !state.accessToken)) {
      els.paidVerifyStatus.textContent =
        'Please sign in with a paid Google AI Studio API key first before verifying Pro access.';
      els.paidVerifyStatus.classList.remove('hidden');
      return;
    }

    const originalLabel = els.unlockPaidWebBtn.textContent;
    els.unlockPaidWebBtn.disabled = true;
    els.unlockPaidWebBtn.textContent = 'Verifying API key with Google...';

    const probeModels = ['gemini-4-neon', 'gemini-4-argon', 'gemini-2.5-pro'];
    let lastError = 'No paid Pro model access';

    try {
      for (const probeModel of probeModels) {
        const endpoint = `${GEMINI_API_BASE}/models/${encodeURIComponent(probeModel)}:generateContent`;
        const { url, headers } = buildGeminiRequest(endpoint);
        const res = await fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: 'hi' }] }],
            generationConfig: { maxOutputTokens: 1 },
          }),
        });

        if (res.ok) {
          state.unlockedPaidWeb = true;
          const sig = getCredentialSignature();
          if (sig) {
            localStorage.setItem('prismchat_unlocked_paid_web_sig', sig);
          }
          renderModelDropdown();
          closeModal('local-app-modal');
          showToast('Verified! Paid/Pro models unlocked on web.');
          return;
        }

        let errMsg = `${res.status} ${res.statusText}`;
        try {
          const errJson = await res.json();
          if (errJson.error?.message) errMsg = errJson.error.message;
        } catch {
          // ignore
        }
        lastError = errMsg;

        if (res.status === 404) {
          continue;
        }
        break;
      }

      resetPaidWebUnlock(false);
      els.paidVerifyStatus.textContent =
        `Verification failed (${lastError}): This key does not have active Paid/Pro model access ` +
        `(Free Tier keys cannot run Pro models). Enable billing in Google AI Studio or download the free PrismChat Local App.`;
      els.paidVerifyStatus.classList.remove('hidden');
    } catch (err) {
      resetPaidWebUnlock(false);
      els.paidVerifyStatus.textContent = `Verification failed (${err.message}). Could not reach Gemini API.`;
      els.paidVerifyStatus.classList.remove('hidden');
    } finally {
      els.unlockPaidWebBtn.disabled = false;
      els.unlockPaidWebBtn.textContent = originalLabel;
    }
  }

  function enterApp({ authMode, user }) {
    state.authMode = authMode;
    state.user = user;

    // Only restore paid web unlock if it matches the currently verified credential signature
    localStorage.removeItem('prismchat_unlocked_paid_web');
    const sig = getCredentialSignature();
    const savedSig = localStorage.getItem('prismchat_unlocked_paid_web_sig') || '';
    state.unlockedPaidWeb = Boolean(!state.isLocalApp && sig && savedSig === sig);

    // Update UI profile
    els.userName.textContent = user.name || 'Google User';
    els.userEmail.textContent = user.email || (authMode === 'google' ? 'Google Account' : 'Signed in');
    els.welcomeHeading.textContent =
      user.name && authMode === 'google'
        ? `Hi ${user.name.split(' ')[0]}, what can I help with?`
        : 'What can I help with?';

    if (user.picture) {
      els.userAvatar.innerHTML = '';
      const img = document.createElement('img');
      img.src = user.picture;
      img.alt = user.name;
      els.userAvatar.appendChild(img);
    } else {
      els.userAvatar.textContent = (user.name || 'G').charAt(0).toUpperCase();
    }

    // Auth badges & controls
    if (authMode === 'guest') {
      els.authModeBadge.textContent = state.guestLive ? 'Guest · Flash-Lite (Live)' : 'Guest · Flash-Lite';
      els.refreshTokenBtn.classList.add('hidden');
      els.topbarSigninBtn.classList.remove('hidden');
      els.demoBannerText.innerHTML =
        'Chatting as <strong>Guest</strong> on <strong>Gemini 3.5 Flash-Lite</strong> — Sign in free for <strong>Gemini 4 Hydrogen</strong>.';
      els.demoConnectBtn.textContent = 'Sign in';
      els.demoBanner.classList.remove('hidden');
    } else if (authMode === 'google') {
      els.authModeBadge.textContent = state.apiKey ? 'Google Account + API Key' : 'Google OAuth 2.0';
      els.refreshTokenBtn.classList.remove('hidden');
      els.topbarSigninBtn.classList.add('hidden');
      els.demoBanner.classList.add('hidden');
    } else if (authMode === 'apikey') {
      els.authModeBadge.textContent = 'Google AI Studio Key';
      els.refreshTokenBtn.classList.add('hidden');
      els.topbarSigninBtn.classList.add('hidden');
      els.demoBanner.classList.add('hidden');
    } else if (authMode === 'antigravity') {
      els.authModeBadge.textContent = 'Google Antigravity (Local)';
      els.refreshTokenBtn.classList.add('hidden');
      els.topbarSigninBtn.classList.add('hidden');
      els.demoBanner.classList.add('hidden');
    } else if (authMode === 'openai') {
      const prov = OPENAI_PROVIDERS[state.openaiProvider] || OPENAI_PROVIDERS.openrouter;
      els.authModeBadge.textContent = `${prov.label} · ${state.openaiProvider === 'openrouter' ? 'DeepSeek Free' : 'OpenAI-Compat'}`;
      els.refreshTokenBtn.classList.add('hidden');
      els.topbarSigninBtn.classList.add('hidden');
      els.demoBanner.classList.add('hidden');
    } else {
      els.authModeBadge.textContent = 'Demo Mode';
      els.refreshTokenBtn.classList.add('hidden');
      els.topbarSigninBtn.classList.remove('hidden');
      els.demoBannerText.innerHTML = 'Previewing in <strong>Demo Mode</strong> — responses are simulated.';
      els.demoConnectBtn.textContent = 'Sign in';
      els.demoBanner.classList.remove('hidden');
    }

    syncModelsForProvider();

    const isLoggedOut = authMode === 'guest' || authMode === 'demo';
    els.signoutBtnLabel.textContent = isLoggedOut ? 'Log in' : 'Sign out';
    els.signoutBtn.classList.toggle('danger', !isLoggedOut);

    els.authScreen.classList.add('hidden');
    els.appShell.classList.remove('hidden');

    // Collapse sidebar by default on narrow screens
    if (window.innerWidth <= 768) {
      setSidebarOpen(false);
    }

    loadChats();
    renderChatList();
    renderActiveChat();
    renderModelDropdown();
    startDotSync();

    if (authMode !== 'demo' && authMode !== 'antigravity' && authMode !== 'guest' && (state.apiKey || state.accessToken)) {
      fetchAvailableModels();
    }
    if (!matchMedia('(max-width: 768px)').matches) els.promptInput.focus();
  }

  function handleSignOut() {
    if (state.isStreaming) stopStreaming();
    stopDotSync();
    setDotDrawerOpen(false);
    if (state.authMode === 'google' && state.accessToken && window.google?.accounts?.oauth2) {
      try {
        window.google.accounts.oauth2.revoke(state.accessToken, () => {});
      } catch {
        // Ignore
      }
    }
    state.authMode = null;
    state.accessToken = null;
    clearStoredApiKey();
    localStorage.removeItem('prismchat_session');
    resetPaidWebUnlock(false);
    els.accountPopover.classList.add('hidden');
    enterGuestMode();
    showToast('Signed out — continuing as Guest');
  }

  // -------------------- Dynamic Model Discovery --------------------
  function classifyModelTier(id) {
    const lower = id.toLowerCase();
    if (lower.includes('hydrogen') || lower.includes('flash')) {
      return 'free';
    }
    return 'local';
  }

  function isModelLocked(model) {
    return !state.isLocalApp && !state.unlockedPaidWeb && model.tier === 'local';
  }

  function selectAutoModel(promptText = '', attachments = []) {
    const text = (promptText || '').trim();
    const hasFiles = Array.isArray(attachments) && attachments.length > 0;

    const isDeepResearch =
      /prove|theorem|architecture|system design|research|comprehensive|in-depth|step by step|benchmark|scientific|calculus|physics/i.test(
        text
      ) || text.length > 450;
    const isComplex =
      hasFiles ||
      /```|code|debug|refactor|function|script|algorithm|optimize|sql|regex|compare|analyze|build|implement|fix|error|bug/i.test(
        text
      ) ||
      text.length > 140;
    const isSimple = !hasFiles && text.length < 80 && !isComplex && !isDeepResearch;

    if (state.authMode === 'openai') {
      const provModels = OPENAI_PROVIDERS[state.openaiProvider]?.models || [];
      const hasImages = Array.isArray(attachments) && attachments.some((a) => a.mimeType?.startsWith('image/'));
      const isCoding = /```|code|debug|refactor|function|script|algorithm|optimize|sql|regex|html|css|python|javascript|typescript|bug|fix/i.test(text);
      if (hasImages || hasFiles) {
        return (
          (provModels.find((m) => m.vision) || provModels.find((m) => m.reasoning) || provModels[0])?.id ||
          'openrouter/free'
        );
      }
      if (isCoding) {
        return (
          (provModels.find((m) => m.coding) || provModels.find((m) => m.reasoning) || provModels[0])?.id ||
          'openrouter/free'
        );
      }
      const reasoningModel =
        provModels.find((m) => m.reasoning && m.id !== 'openrouter/free') ||
        provModels.find((m) => m.reasoning) ||
        provModels[0];
      const fastModel =
        provModels.find((m) => !m.reasoning && !m.coding) ||
        provModels.find((m) => m.id === 'openrouter/free') ||
        provModels[0];
      return (isComplex || isDeepResearch ? reasoningModel : fastModel)?.id || 'openrouter/free';
    }

    if (state.authMode === 'guest') {
      return 'gemini-3.5-flash-lite';
    }

    if (state.isLocalApp || state.unlockedPaidWeb || state.authMode === 'antigravity') {
      if (isDeepResearch) return 'gemini-4-carbon';
      if (isComplex) return 'gemini-4-neon';
      if (isSimple) return 'gemini-3.5-flash-lite';
      return 'gemini-4-hydrogen';
    }

    if (isSimple) return 'gemini-3.5-flash-lite';
    return 'gemini-4-hydrogen';
  }

  async function fetchAvailableModels() {
    try {
      const { url, headers } = buildGeminiRequest(`${GEMINI_API_BASE}/models`);
      const res = await fetch(url, { headers });
      if (!res.ok) return;
      const data = await res.json();
      if (!Array.isArray(data.models)) return;

      // Record live model IDs for fallback awareness without bloating the Gemini-app picker
      state.liveModelIds = data.models
        .filter(
          (m) =>
            Array.isArray(m.supportedGenerationMethods) &&
            m.supportedGenerationMethods.includes('generateContent') &&
            m.name.includes('gemini')
        )
        .map((m) => m.name.replace(/^models\//, ''));
    } catch {
      // Keep curated defaults
    }
  }

  function formatModelName(id) {
    return id
      .split('-')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }

  async function fetchOpenRouterFreeModels() {
    try {
      const res = await fetch('https://openrouter.ai/api/v1/models');
      if (!res.ok) return;
      const json = await res.json();
      if (!Array.isArray(json.data)) return;

      const freeList = json.data.filter(
        (m) =>
          m?.id &&
          m.id !== 'openrouter/free' &&
          (m.id.endsWith(':free') ||
            (String(m.pricing?.prompt) === '0' && String(m.pricing?.completion) === '0'))
      );
      if (freeList.length === 0) return;

      const priorityPrefixes = [
        'nemotron-3-ultra',
        'nemotron-3.5-super',
        'deepseek',
        'gemma-4-31b',
        'cohere/north',
        'nemotron-3.5-lightning',
        'gemma-4',
        'qwen',
        'llama',
        'mistral',
      ];
      const scoreModel = (id) => {
        const lower = id.toLowerCase();
        const idx = priorityPrefixes.findIndex((p) => lower.includes(p));
        const prefixScore = idx === -1 ? 99 : idx;
        const reasoningBonus = /r1|reason|think|ultra|super/i.test(lower) ? -0.3 : 0;
        return prefixScore + reasoningBonus;
      };

      freeList.sort((a, b) => scoreModel(a.id) - scoreModel(b.id));
      const topFree = freeList.slice(0, 6).map((m) => {
        const modalities = m.architecture?.input_modalities || [];
        return {
          id: m.id,
          label: `${(m.name || m.id.split('/').pop().replace(/:free$/, '')).replace(/\s*\(free\)\s*/gi, '').trim()} (Free)`,
          description: `Live free model on OpenRouter (${m.id})`,
          tier: 'free',
          provider: 'openai',
          reasoning: /r1|reason|think|nemotron-3-ultra|nemotron-3\.5-super|nemotron-3-super/i.test(m.id),
          vision: modalities.includes('image') || /-vl\b|gemma-4|omni/i.test(m.id),
          coding: /code|coder/i.test(m.id),
        };
      });

      const autoFree = {
        id: 'openrouter/free',
        label: 'OpenRouter Free (Auto)',
        description: 'Automatically routes to the best currently available free model',
        tier: 'free',
        provider: 'openai',
        reasoning: true,
      };
      OPENAI_PROVIDERS.openrouter.models = [autoFree, ...topFree];
      if (state.openaiProvider === 'openrouter') {
        syncModelsForProvider();
        renderModelDropdown();
      }
    } catch {
      // Keep built-in defaults silently if offline
    }
  }

  function syncModelsForProvider() {
    const provModels = OPENAI_PROVIDERS[state.openaiProvider]?.models || [];
    state.models = [...DEFAULT_MODELS, ...provModels];
    if (!state.models.some((m) => m.id === state.selectedModel)) {
      state.selectedModel = state.authMode === 'openai' && provModels[0] ? provModels[0].id : 'auto';
    }
  }

  function renderModelDropdown() {
    const active = state.models.find((m) => m.id === state.selectedModel) || state.models[0];
    els.activeModelLabel.textContent = active ? active.label : state.selectedModel;

    els.modelDropdown.innerHTML = '';
    const providerCfg = OPENAI_PROVIDERS[state.openaiProvider] || OPENAI_PROVIDERS.openrouter;

    state.models.forEach((model) => {
      const isOpenAiModel = model.provider === 'openai';
      const lockedLocal = !isOpenAiModel && isModelLocked(model);
      const needsOpenAiKey = isOpenAiModel && Boolean(providerCfg.requiresKey && !state.openaiApiKey);
      const needsGeminiSignIn =
        !isOpenAiModel &&
        model.tier === 'free' &&
        ((state.authMode === 'guest' && model.id !== 'gemini-3.5-flash-lite') ||
          (state.authMode === 'openai' && !state.apiKey && !state.accessToken));
      const locked = lockedLocal || needsOpenAiKey || needsGeminiSignIn;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `model-option${model.id === state.selectedModel ? ' selected' : ''}${locked ? ' locked' : ''}`;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(model.id === state.selectedModel));

      const info = document.createElement('div');
      const head = document.createElement('div');
      head.className = 'model-option-head';

      const name = document.createElement('span');
      name.className = 'model-option-name';
      name.textContent = model.label;
      head.appendChild(name);

      const badge = document.createElement('span');
      if (model.id === 'auto') {
        badge.className = 'model-badge auto';
        badge.textContent = 'Auto';
      } else if (model.tier === 'agent') {
        badge.className = 'model-badge agent';
        badge.textContent = 'Own Model';
      } else if (isOpenAiModel) {
        if (needsOpenAiKey) {
          badge.className = 'model-badge signin';
          badge.textContent = 'Add Key';
        } else if (model.tier === 'free') {
          badge.className = 'model-badge free';
          badge.textContent = 'Free';
        } else {
          badge.className = 'model-badge free';
          badge.textContent = providerCfg.label;
        }
      } else if (lockedLocal) {
        badge.className = 'model-badge local';
        badge.textContent = '🔒 Local App';
      } else if (needsGeminiSignIn) {
        badge.className = 'model-badge signin';
        badge.textContent = 'Sign in';
      } else if (state.authMode === 'guest' && model.id === 'gemini-3.5-flash-lite') {
        badge.className = 'model-badge free';
        badge.textContent = 'Guest';
      } else if (model.tier === 'free') {
        badge.className = 'model-badge free';
        badge.textContent = 'Free';
      }
      if (badge.textContent) {
        head.appendChild(badge);
      }

      const desc = document.createElement('div');
      desc.className = 'model-option-desc';
      desc.textContent = model.description;
      info.appendChild(head);
      info.appendChild(desc);

      btn.appendChild(info);

      if (!locked && model.id === state.selectedModel) {
        const check = document.createElement('span');
        check.textContent = '✓';
        check.style.color = 'var(--accent)';
        check.style.fontWeight = '700';
        btn.appendChild(check);
      }

      btn.addEventListener('click', () => {
        if (lockedLocal) {
          els.modelDropdown.classList.add('hidden');
          els.localModalModelName.textContent = `${model.label} requires the PrismChat Local App`;
          els.paidVerifyStatus.classList.add('hidden');
          openModal('local-app-modal');
          return;
        }
        if (needsOpenAiKey) {
          state.pendingModelId = model.id;
          els.modelDropdown.classList.add('hidden');
          openAuthModal();
          selectAuthTab('openai');
          showToast(`Enter your ${providerCfg.label} API key to use ${model.label}`);
          return;
        }
        if (needsGeminiSignIn) {
          state.pendingModelId = model.id;
          els.modelDropdown.classList.add('hidden');
          openAuthModal();
          selectAuthTab('apikey');
          showToast(`Sign in to use ${model.label}`);
          return;
        }
        state.selectedModel = model.id;
        renderModelDropdown();
        els.modelDropdown.classList.add('hidden');
        showToast(`Switched to ${model.label}`);
      });

      els.modelDropdown.appendChild(btn);
    });
  }

  // -------------------- Chat Persistence & Sidebar --------------------
  function getChatStorageKey() {
    return `prismchat_chats_${state.user.id || 'local'}`;
  }

  function loadChats() {
    try {
      const raw = localStorage.getItem(getChatStorageKey());
      state.chats = raw ? JSON.parse(raw) : [];
    } catch {
      state.chats = [];
    }
    state.activeChatId = null;
  }

  function persistChats() {
    try {
      // Strip huge base64 payloads from persisted history to avoid localStorage quota errors
      const compact = state.chats.map((chat) => ({
        ...chat,
        messages: chat.messages.map((m) => {
          const isPrismbotMsg = m.model === 'prismbot' || Boolean(m.prismbotBrain);
          const cleanText =
            isPrismbotMsg && window.PrismBot?.sanitizePublicAnswer
              ? window.PrismBot.sanitizePublicAnswer(m.text || '')
              : m.text;
          const entry = {
            ...m,
            text: cleanText,
            attachments: m.attachments
              ? m.attachments.map((a) => ({
                  name: a.name,
                  mimeType: a.mimeType,
                  // Keep small thumbnails only
                  previewUrl: a.previewUrl && a.previewUrl.length < 150000 ? a.previewUrl : '',
                }))
              : undefined,
          };
          if (isPrismbotMsg) {
            delete entry.thought;
            delete entry.prismbotReasoning;
          }
          return entry;
        }),
      }));
      localStorage.setItem(getChatStorageKey(), JSON.stringify(compact));
    } catch {
      // If storage is full, silently ignore
    }
  }

  function getActiveChat() {
    return state.chats.find((c) => c.id === state.activeChatId) || null;
  }

  function startNewChat() {
    if (state.isStreaming) stopStreaming();
    state.activeChatId = null;
    state.attachments = [];
    renderAttachmentsPreview();
    renderChatList();
    renderActiveChat();
    if (window.innerWidth <= 768) setSidebarOpen(false);
    if (!matchMedia('(max-width: 768px)').matches) els.promptInput.focus();
  }

  function selectChat(chatId) {
    if (state.isStreaming) stopStreaming();
    state.activeChatId = chatId;
    renderChatList();
    renderActiveChat();
    if (window.innerWidth <= 768) setSidebarOpen(false);
  }

  function renameChat(chatId) {
    const chat = state.chats.find((c) => c.id === chatId);
    if (!chat) return;
    const next = prompt('Rename conversation:', chat.title);
    if (next && next.trim()) {
      chat.title = next.trim();
      persistChats();
      renderChatList();
    }
  }

  function deleteChat(chatId) {
    state.chats = state.chats.filter((c) => c.id !== chatId);
    if (window.PrismBotRAG?.clearChatDocuments) {
      window.PrismBotRAG.clearChatDocuments(chatId);
    }
    if (state.activeChatId === chatId) {
      state.activeChatId = null;
    }
    persistChats();
    renderChatList();
    renderActiveChat();
  }

  function renderChatList() {
    const query = els.chatSearchInput.value.trim().toLowerCase();
    const filtered = state.chats
      .filter((c) => !query || c.title.toLowerCase().includes(query))
      .sort((a, b) => b.updatedAt - a.updatedAt);

    els.chatList.innerHTML = '';

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'chat-list-empty';
      empty.textContent = query ? 'No matching chats' : 'No conversations yet';
      els.chatList.appendChild(empty);
      return;
    }

    const groups = groupChatsByDate(filtered);
    for (const [label, items] of Object.entries(groups)) {
      if (items.length === 0) continue;
      const heading = document.createElement('div');
      heading.className = 'chat-group-label';
      heading.textContent = label;
      els.chatList.appendChild(heading);

      items.forEach((chat) => {
        const row = document.createElement('div');
        row.className = `chat-item${chat.id === state.activeChatId ? ' active' : ''}`;
        row.addEventListener('click', () => selectChat(chat.id));

        const title = document.createElement('span');
        title.className = 'chat-item-title';
        title.textContent = chat.title;

        const actions = document.createElement('div');
        actions.className = 'chat-item-actions';

        const renameBtn = document.createElement('button');
        renameBtn.type = 'button';
        renameBtn.className = 'chat-mini-btn';
        renameBtn.title = 'Rename';
        renameBtn.textContent = '✎';
        renameBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          renameChat(chat.id);
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'chat-mini-btn danger';
        delBtn.title = 'Delete';
        delBtn.textContent = '✕';
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          deleteChat(chat.id);
        });

        actions.appendChild(renameBtn);
        actions.appendChild(delBtn);
        row.appendChild(title);
        row.appendChild(actions);
        els.chatList.appendChild(row);
      });
    }
  }

  function groupChatsByDate(chats) {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const oneDay = 86400000;
    const groups = {
      Today: [],
      Yesterday: [],
      'Previous 7 Days': [],
      Older: [],
    };
    chats.forEach((chat) => {
      const ts = chat.updatedAt || chat.createdAt || 0;
      if (ts >= startOfToday) groups.Today.push(chat);
      else if (ts >= startOfToday - oneDay) groups.Yesterday.push(chat);
      else if (ts >= startOfToday - 7 * oneDay) groups['Previous 7 Days'].push(chat);
      else groups.Older.push(chat);
    });
    return groups;
  }

  // -------------------- Rendering Messages --------------------
  function renderActiveChat() {
    const chat = getActiveChat();
    if (!chat || chat.messages.length === 0) {
      els.welcomeScreen.classList.remove('hidden');
      els.messagesContainer.classList.add('hidden');
      els.messagesContainer.innerHTML = '';
      return;
    }

    els.welcomeScreen.classList.add('hidden');
    els.messagesContainer.classList.remove('hidden');
    els.messagesContainer.innerHTML = '';

    chat.messages.forEach((msg, idx) => {
      els.messagesContainer.appendChild(createMessageElement(msg, idx));
    });

    scrollToBottom();
  }

  function createMessageElement(msg, index) {
    const row = document.createElement('div');
    row.className = `msg-row ${msg.role}${msg.isStreaming ? ' streaming' : ''}`;
    row.dataset.msgId = msg.id;

    if (msg.role === 'user') {
      const bubble = document.createElement('div');
      bubble.className = 'user-bubble';

      if (msg.attachments && msg.attachments.length > 0) {
        const attWrap = document.createElement('div');
        attWrap.className = 'msg-attachments';
        msg.attachments.forEach((att) => {
          if (att.mimeType?.startsWith('image/') && att.previewUrl) {
            const img = document.createElement('img');
            img.src = att.previewUrl;
            img.alt = att.name;
            attWrap.appendChild(img);
          } else {
            const chip = document.createElement('span');
            chip.className = 'msg-file-chip';
            chip.textContent = `📎 ${att.name}`;
            attWrap.appendChild(chip);
          }
        });
        bubble.appendChild(attWrap);
      }

      if (msg.text) {
        const textNode = document.createElement('div');
        textNode.textContent = msg.text;
        bubble.appendChild(textNode);
      }

      row.appendChild(bubble);
      return row;
    }

    // Assistant message
    const wrap = document.createElement('div');
    wrap.className = 'assistant-wrap';

    const icon = document.createElement('div');
    icon.className = 'assistant-icon';
    const activePet = getActivePet();
    if (activePet && window.PrismPet) {
      const gifs = window.PrismPet.generatePetGifs(activePet);
      const petImg = document.createElement('img');
      petImg.src = gifs.still;
      petImg.alt = activePet.name;
      icon.appendChild(petImg);
    } else {
      icon.innerHTML = `
        <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="msgGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#60A5FA" />
              <stop offset="50%" stop-color="#A78BFA" />
              <stop offset="100%" stop-color="#F472B6" />
            </linearGradient>
          </defs>
          <path d="M18 4L30 27H6L18 4Z" stroke="url(#msgGrad)" stroke-width="2.5" stroke-linejoin="round" fill="url(#msgGrad)" fill-opacity="0.18"/>
        </svg>
      `;
    }

    const body = document.createElement('div');
    body.className = 'assistant-body';

    // Optional thinking block
    if (msg.thought) {
      const details = document.createElement('details');
      const activelyThinking = Boolean(msg.isStreaming && !msg.thinkingDone);
      details.className = `thought-block${activelyThinking ? ' thinking' : ''}`;
      if (activelyThinking) {
        details.open = true;
      }
      const summary = document.createElement('summary');
      const secs = msg.thoughtDurationMs ? Math.max(0.1, msg.thoughtDurationMs / 1000).toFixed(1) : null;
      if (activelyThinking) {
        summary.textContent = secs ? `Thinking… ${secs}s` : 'Thinking…';
      } else {
        summary.textContent = secs ? `Thought for ${secs}s` : 'Thought process';
      }
      const content = document.createElement('div');
      content.className = 'thought-content';
      content.textContent = msg.thought;
      details.appendChild(summary);
      details.appendChild(content);
      body.appendChild(details);
    }

    const mdContainer = document.createElement('div');
    mdContainer.className = 'markdown-body';
    if (msg.isStreaming && !msg.text) {
      mdContainer.innerHTML = '<div class="typing-dots"><span></span><span></span><span></span></div>';
    } else {
      renderMarkdownInto(mdContainer, msg.text || '');
    }
    body.appendChild(mdContainer);

    // Render interactive animated GIF Pet card if AI generated a ```pet-character``` or Pet JSON block
    if (!msg.isStreaming && msg.text) {
      const chatObj = getActiveChat();
      const prevUserMsg = index > 0 && chatObj ? chatObj.messages[index - 1] : null;
      renderChatPetCards(body, msg.text, prevUserMsg);
    }

    // Grounding sources
    if (msg.sources && msg.sources.length > 0) {
      const srcWrap = document.createElement('div');
      srcWrap.className = 'grounding-sources';
      msg.sources.forEach((s) => {
        const a = document.createElement('a');
        a.className = 'source-chip';
        a.href = s.uri;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = `🌐 ${s.title || s.uri}`;
        srcWrap.appendChild(a);
      });
      body.appendChild(srcWrap);
    }

    // Action bar (hidden while streaming)
    if (!msg.isStreaming) {
      const actions = document.createElement('div');
      actions.className = 'msg-actions';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'msg-action-btn';
      copyBtn.textContent = 'Copy';
      copyBtn.addEventListener('click', () => {
        const isPrismbotMsg = msg.model === 'prismbot' || Boolean(msg.prismbotBrain);
        const textToCopy =
          isPrismbotMsg && window.PrismBot?.sanitizePublicAnswer
            ? window.PrismBot.sanitizePublicAnswer(msg.text || '')
            : (msg.text || '');
        navigator.clipboard.writeText(textToCopy);
        showToast('Copied to clipboard');
      });

      const regenBtn = document.createElement('button');
      regenBtn.type = 'button';
      regenBtn.className = 'msg-action-btn';
      regenBtn.textContent = 'Regenerate';
      regenBtn.addEventListener('click', () => regenerateFrom(index));

      const speakBtn = document.createElement('button');
      speakBtn.type = 'button';
      speakBtn.className = 'msg-action-btn';
      speakBtn.textContent = 'Read aloud';
      speakBtn.addEventListener('click', () => speakText(msg.text || ''));

      const rememberBtn = document.createElement('button');
      rememberBtn.type = 'button';
      rememberBtn.className = 'msg-action-btn';
      rememberBtn.textContent = 'Remember';
      rememberBtn.title = 'Save key takeaway to Dot persistent memory';
      rememberBtn.addEventListener('click', () => {
        const snippet = (msg.text || '').trim().slice(0, 260);
        if (snippet) {
          addDotMemory(snippet);
        }
      });

      actions.appendChild(copyBtn);
      actions.appendChild(regenBtn);
      actions.appendChild(speakBtn);
      actions.appendChild(rememberBtn);

      if (msg.prismbotBrain) {
        const brainLabels = {
          webgpu: 'WebGPU Local',
          server: 'Server AI',
          builtin: 'Built-in',
        };
        const brainBadge = document.createElement('span');
        brainBadge.className = 'prismbot-brain-badge';
        brainBadge.textContent = brainLabels[msg.prismbotBrain] || msg.prismbotBrain;
        if (msg.prismbotModel) brainBadge.title = msg.prismbotModel;
        actions.appendChild(brainBadge);
      }

      if (msg.model) {
        const modelTag = document.createElement('span');
        modelTag.style.fontSize = '11px';
        modelTag.style.color = 'var(--text-muted)';
        modelTag.style.marginLeft = '6px';
        modelTag.textContent = msg.autoRouted ? `Auto → ${msg.model}` : msg.model;
        actions.appendChild(modelTag);
      }

      body.appendChild(actions);

      if (msg.fallbackFrom && msg.model) {
        const notice = document.createElement('div');
        notice.className = 'fallback-notice';
        notice.textContent = `⚡ Auto-switched from ${msg.fallbackFrom} → ${msg.model} due to high demand`;
        body.appendChild(notice);
      }

      if (msg.spikeError) {
        const alts = getFallbackModels([msg.model || state.selectedModel]).slice(0, 3);
        if (alts.length > 0) {
          const retryBar = document.createElement('div');
          retryBar.className = 'fallback-retry-bar';
          alts.forEach((altId) => {
            const altModel = state.models.find((m) => m.id === altId);
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'fallback-retry-btn';
            btn.textContent = `↻ Retry with ${altModel ? altModel.label : altId}`;
            btn.addEventListener('click', () => {
              state.selectedModel = altId;
              renderModelDropdown();
              regenerateFrom(index);
            });
            retryBar.appendChild(btn);
          });
          body.appendChild(retryBar);
        }
      }
    }

    wrap.appendChild(icon);
    wrap.appendChild(body);
    row.appendChild(wrap);
    return row;
  }

  function renderMarkdownInto(container, text, skipHighlight = false) {
    if (window.marked) {
      window.marked.setOptions({
        breaks: true,
        gfm: true,
      });
      // Basic XSS protection: escape raw <script> or inline event handlers before marked
      const safeMd = text.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
      container.innerHTML = window.marked.parse(safeMd);

      // Enhance code blocks with header + Copy button + highlight.js (deferred during streaming)
      container.querySelectorAll('pre').forEach((pre) => {
        const codeEl = pre.querySelector('code');
        const langMatch = codeEl?.className.match(/language-([\w+-]+)/);
        const lang = langMatch ? langMatch[1] : 'code';

        if (!skipHighlight && window.hljs && codeEl) {
          try {
            window.hljs.highlightElement(codeEl);
          } catch {
            // Ignore unknown language
          }
        }

        const wrapper = document.createElement('div');
        wrapper.className = 'code-block-wrap';

        const header = document.createElement('div');
        header.className = 'code-block-header';

        const langSpan = document.createElement('span');
        langSpan.textContent = lang;

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'copy-code-btn';
        copyBtn.textContent = 'Copy code';
        copyBtn.addEventListener('click', () => {
          navigator.clipboard.writeText(codeEl ? codeEl.textContent : pre.textContent);
          copyBtn.textContent = 'Copied!';
          setTimeout(() => (copyBtn.textContent = 'Copy code'), 1500);
        });

        header.appendChild(langSpan);
        header.appendChild(copyBtn);

        pre.parentNode.insertBefore(wrapper, pre);
        wrapper.appendChild(header);
        wrapper.appendChild(pre);
      });

      // Open links safely in new tab
      container.querySelectorAll('a').forEach((a) => {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      });
    } else {
      container.style.whiteSpace = 'pre-wrap';
      container.textContent = text;
    }
  }

  // -------------------- Sending & Streaming Gemini Responses --------------------
  async function sendMessage() {
    const text = els.promptInput.value.trim();
    if (!text && state.attachments.length === 0) return;
    if (state.isStreaming) return;

    // Ensure active chat exists
    let chat = getActiveChat();
    if (!chat) {
      chat = {
        id: 'chat_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        title: (text || state.attachments[0]?.name || 'New chat').slice(0, 48),
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: [],
      };
      state.chats.unshift(chat);
      state.activeChatId = chat.id;
    }

    const userMsg = {
      id: 'msg_' + Date.now() + '_u',
      role: 'user',
      text,
      attachments: state.attachments.map((a) => ({ ...a })),
    };

    const isAuto = state.selectedModel === 'auto';
    const resolvedModel = isAuto ? selectAutoModel(text, state.attachments) : state.selectedModel;

    const assistantMsg = {
      id: 'msg_' + Date.now() + '_a',
      role: 'assistant',
      text: '',
      thought: '',
      thoughtDurationMs: 0,
      _thoughtStartTs: null,
      thinkingDone: false,
      sources: [],
      model: resolvedModel,
      autoRouted: isAuto,
      isStreaming: true,
    };

    chat.messages.push(userMsg, assistantMsg);
    chat.updatedAt = Date.now();

    // Reset composer
    els.promptInput.value = '';
    autoResizeTextarea();
    state.attachments = [];
    renderAttachmentsPreview();
    updateSendButtonState();

    persistChats();
    renderChatList();
    renderActiveChat();

    await streamGeminiReply(chat, assistantMsg);
  }

  async function regenerateFrom(assistantIndex) {
    const chat = getActiveChat();
    if (!chat || state.isStreaming) return;
    // Remove this assistant message and any following ones, then regenerate
    chat.messages = chat.messages.slice(0, assistantIndex);
    const prevUser = [...chat.messages].reverse().find((m) => m.role === 'user');
    const isAuto = state.selectedModel === 'auto';
    const resolvedModel = isAuto
      ? selectAutoModel(prevUser?.text || '', prevUser?.attachments || [])
      : state.selectedModel;

    const assistantMsg = {
      id: 'msg_' + Date.now() + '_a',
      role: 'assistant',
      text: '',
      thought: '',
      thoughtDurationMs: 0,
      _thoughtStartTs: null,
      thinkingDone: false,
      sources: [],
      model: resolvedModel,
      autoRouted: isAuto,
      isStreaming: true,
    };
    chat.messages.push(assistantMsg);
    chat.updatedAt = Date.now();
    renderActiveChat();
    await streamGeminiReply(chat, assistantMsg);
  }

  function isOpenAiModelId(id) {
    if (!id) return false;
    const found = state.models.find((m) => m.id === id);
    if (found) return found.provider === 'openai';
    return id.includes('/') || /^(?:deepseek-|gpt-|llama)/i.test(id);
  }

  function buildGeminiRequest(endpointUrl) {
    const headers = { 'Content-Type': 'application/json' };
    let url = endpointUrl;

    // Use saved Gemini API key or Google OAuth token regardless of which provider tab was used last
    if (state.apiKey) {
      const sep = url.includes('?') ? '&' : '?';
      url = `${url}${sep}key=${encodeURIComponent(state.apiKey)}`;
    } else if (state.accessToken) {
      headers['Authorization'] = `Bearer ${state.accessToken}`;
      if (state.gcpProjectId) {
        headers['x-goog-user-project'] = state.gcpProjectId;
      }
    }

    return { url, headers };
  }

  function isCapacityOrSpikeError(status, errDetail = '') {
    if (status === 429 || status === 503 || status === 404) return true;
    return /overloaded|high demand|spike|rate limit|quota|resource_exhausted|unavailable|capacity|no longer available|not found|deprecated/i.test(
      errDetail
    );
  }

  function getFallbackModels(excludeIds = []) {
    const excluded = new Set([...excludeIds, 'auto']);
    const unlockedIds = state.models
      .filter(
        (m) =>
          m.id !== 'auto' &&
          m.provider !== 'openai' &&
          !isModelLocked(m) &&
          (m.tier === 'free' || state.unlockedPaidWeb || state.isLocalApp)
      )
      .map((m) => m.id);

    const ordered = [];
    FREE_FALLBACK_ORDER.forEach((id) => {
      if (!excluded.has(id) && !ordered.includes(id)) {
        ordered.push(id);
      }
    });
    unlockedIds.forEach((id) => {
      if (!excluded.has(id) && !ordered.includes(id)) {
        ordered.push(id);
      }
    });
    return ordered;
  }

  function appendThoughtChunk(assistantMsg, chunkText) {
    if (!assistantMsg._thoughtStartTs) {
      assistantMsg._thoughtStartTs = Date.now();
    }
    assistantMsg.thought += chunkText;
    assistantMsg.thoughtDurationMs = Date.now() - assistantMsg._thoughtStartTs;
    setPetAnimState('waiting');
  }

  function markThinkingDone(assistantMsg) {
    if (assistantMsg._thoughtStartTs && !assistantMsg.thinkingDone) {
      assistantMsg.thoughtDurationMs = Date.now() - assistantMsg._thoughtStartTs;
      assistantMsg.thinkingDone = true;
    }
    setPetAnimState('running');
  }

  async function runOpenAiStream(chat, assistantMsg, signal, retriedFreeRouter = false) {
    const prov = OPENAI_PROVIDERS[state.openaiProvider] || OPENAI_PROVIDERS.openrouter;
    const resolvedModel = assistantMsg.model || prov.models?.[0]?.id || 'openrouter/free';
    const history = chat.messages.slice(0, -1).map((m) => {
      const entry = { role: m.role, text: m.text || '' };
      if (m.role === 'user' && Array.isArray(m.attachments) && m.attachments.length > 0) {
        entry.attachments = m.attachments.map((att) => {
          const isImage = Boolean(att.mimeType?.startsWith('image/'));
          const out = { name: att.name || 'attachment', mimeType: att.mimeType || 'application/octet-stream' };
          if (isImage && att.dataBase64 && att.dataBase64.length <= 2 * 1024 * 1024) {
            out.dataBase64 = att.dataBase64;
          } else if (!isImage && att.dataBase64 && att.mimeType?.startsWith('text/')) {
            try {
              const bytes = Uint8Array.from(atob(att.dataBase64), (c) => c.charCodeAt(0));
              out.textExcerpt = new TextDecoder('utf-8').decode(bytes).slice(0, 1800);
            } catch {
              // ignore
            }
          }
          return out;
        });
      }
      return entry;
    });

    const baseUrl = (state.openaiBaseUrl || prov.baseUrl).replace(/\/+$/, '');
    const apiKey = state.openaiApiKey || '';
    const systemPrompt = buildEffectiveSystemPrompt();
    const temperature = state.settings.temperature ?? 0.7;

    try {
      const response = await fetch('/api/openai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl,
          apiKey,
          model: resolvedModel,
          messages: history,
          systemPrompt,
          temperature,
          showThinking: state.showThinking,
        }),
        signal,
      });

      if (response.status === 404) {
        await runDirectOpenAiStream(
          { baseUrl, apiKey, model: resolvedModel, history, systemPrompt, temperature, showThinking: state.showThinking },
          assistantMsg,
          signal
        );
      } else if (!response.ok) {
        let errText = `${response.status} ${response.statusText}`;
        try {
          const errJson = await response.json();
          if (errJson.error) errText = errJson.error;
        } catch {
          // ignore
        }
        assistantMsg.text = `⚠️ **Provider Error (${response.status}):** ${errText}`;
      } else {
        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const payloadStr = line.slice(5).trim();
            if (!payloadStr || payloadStr === '[DONE]') continue;
            try {
              const chunk = JSON.parse(payloadStr);
              if (chunk.thought && state.showThinking) {
                appendThoughtChunk(assistantMsg, chunk.thought);
                updateStreamingMessageDOM(assistantMsg);
              }
              if (chunk.text) {
                markThinkingDone(assistantMsg);
                assistantMsg.text += chunk.text;
                updateStreamingMessageDOM(assistantMsg);
              }
            } catch {
              // ignore
            }
          }
        }

        if (!assistantMsg.text && !assistantMsg.thought) {
          assistantMsg.text = '_No response returned from provider._';
        }
      }

      if (
        !retriedFreeRouter &&
        !signal.aborted &&
        baseUrl.includes('openrouter.ai') &&
        resolvedModel !== 'openrouter/free' &&
        (assistantMsg.text.includes('Provider Error (404)') ||
          assistantMsg.text.includes('Provider Error (429)') ||
          /unavailable for free|not a valid model|no endpoints found|rate limit/i.test(assistantMsg.text))
      ) {
        assistantMsg.text = '';
        assistantMsg.thought = '';
        assistantMsg.thinkingDone = false;
        assistantMsg.model = 'openrouter/free';
        state.selectedModel = 'openrouter/free';
        renderModelDropdown();
        showToast('Switched to OpenRouter Free Auto-Router');
        await runOpenAiStream(chat, assistantMsg, signal, true);
        return;
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        if (!assistantMsg.text) assistantMsg.text = '_Generation stopped._';
      } else {
        assistantMsg.text = `⚠️ **Provider Network Error:** ${err.message}`;
      }
    }
  }

  async function runDirectOpenAiStream(opts, assistantMsg, signal) {
    const oaiMessages = [];
    if (opts.systemPrompt) {
      oaiMessages.push({ role: 'system', content: opts.systemPrompt });
    }
    opts.history.slice(-16).forEach((m) => {
      const role = m.role === 'assistant' ? 'assistant' : 'user';
      if (role === 'user' && Array.isArray(m.attachments) && m.attachments.length > 0) {
        const parts = [];
        m.attachments.forEach((att) => {
          if (att.dataBase64 && att.mimeType?.startsWith('image/')) {
            parts.push({ type: 'image_url', image_url: { url: `data:${att.mimeType};base64,${att.dataBase64}` } });
          } else if (att.textExcerpt) {
            parts.push({ type: 'text', text: `[Attachment ${att.name || 'file'}]:\n${att.textExcerpt}` });
          }
        });
        if (m.text) parts.push({ type: 'text', text: m.text });
        if (parts.length > 0) oaiMessages.push({ role: 'user', content: parts });
      } else if ((m.text || '').trim()) {
        oaiMessages.push({ role, content: m.text });
      }
    });
    if (!oaiMessages.some((m) => m.role === 'user')) {
      oaiMessages.push({ role: 'user', content: 'Hello' });
    }

    const headers = { 'Content-Type': 'application/json' };
    if (opts.apiKey) headers['Authorization'] = `Bearer ${opts.apiKey}`;
    if (opts.baseUrl.includes('openrouter.ai')) headers['X-Title'] = 'PrismChat';

    try {
      const resp = await fetch(`${opts.baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: opts.model,
          messages: oaiMessages,
          temperature: opts.temperature,
          max_tokens: 4096,
          stream: true,
        }),
        signal,
      });

      if (!resp.ok) {
        let errDetail = `${resp.status} ${resp.statusText}`;
        try {
          const errJson = await resp.json();
          if (errJson.error?.message) errDetail = errJson.error.message;
        } catch {
          // ignore
        }
        assistantMsg.text = `⚠️ **Provider Error (${resp.status}):** ${errDetail}`;
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let inThink = false;
      let pendingTag = '';

      const emitContent = (chunkText) => {
        let buf = pendingTag + chunkText;
        pendingTag = '';
        while (buf) {
          if (inThink) {
            const closeIdx = buf.indexOf('</think>');
            if (closeIdx !== -1) {
              const part = buf.slice(0, closeIdx);
              if (part && opts.showThinking) appendThoughtChunk(assistantMsg, part);
              inThink = false;
              buf = buf.slice(closeIdx + 8);
            } else {
              const lt = buf.lastIndexOf('<');
              if (lt !== -1 && '</think>'.startsWith(buf.slice(lt))) {
                if (lt > 0 && opts.showThinking) appendThoughtChunk(assistantMsg, buf.slice(0, lt));
                pendingTag = buf.slice(lt);
              } else if (opts.showThinking) {
                appendThoughtChunk(assistantMsg, buf);
              }
              buf = '';
            }
          } else {
            const openIdx = buf.indexOf('<think>');
            if (openIdx !== -1) {
              const part = buf.slice(0, openIdx);
              if (part) {
                markThinkingDone(assistantMsg);
                assistantMsg.text += part;
              }
              inThink = true;
              buf = buf.slice(openIdx + 7);
            } else {
              const lt = buf.lastIndexOf('<');
              if (lt !== -1 && '<think>'.startsWith(buf.slice(lt))) {
                if (lt > 0) {
                  markThinkingDone(assistantMsg);
                  assistantMsg.text += buf.slice(0, lt);
                }
                pendingTag = buf.slice(lt);
              } else {
                markThinkingDone(assistantMsg);
                assistantMsg.text += buf;
              }
              buf = '';
            }
          }
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payloadStr = line.slice(5).trim();
          if (!payloadStr || payloadStr === '[DONE]') continue;
          try {
            const chunk = JSON.parse(payloadStr);
            const delta = chunk.choices?.[0]?.delta || {};
            const reasoning = delta.reasoning_content || delta.reasoning;
            if (reasoning && opts.showThinking) {
              appendThoughtChunk(assistantMsg, reasoning);
            }
            if (delta.content) {
              emitContent(delta.content);
            }
            updateStreamingMessageDOM(assistantMsg);
          } catch {
            // ignore
          }
        }
      }

      if (pendingTag) {
        if (inThink && opts.showThinking) appendThoughtChunk(assistantMsg, pendingTag);
        else if (!inThink) assistantMsg.text += pendingTag;
      }
      if (!assistantMsg.text && !assistantMsg.thought) {
        assistantMsg.text = '_No response returned from provider._';
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        if (!assistantMsg.text) assistantMsg.text = '_Generation stopped._';
      } else {
        assistantMsg.text =
          `⚠️ **Direct connection failed (${err.message}).** Restart \`server.py\` (Ctrl+C then \`python server.py\`) to enable the local \`/api/openai/chat\` proxy.`;
      }
    }
  }

  async function streamGeminiReply(chat, assistantMsg, triedModels = [], disableThinking = false) {
    setStreamingUI(true);
    state.abortController = new AbortController();

    const targetModelId = assistantMsg.model || state.selectedModel;
    if (targetModelId === 'prismbot' && window.PrismBot) {
      await window.PrismBot.runChatStream({
        chat,
        assistantMsg,
        signal: state.abortController.signal,
        runtime: {
          useSearchGrounding: state.useSearchGrounding,
          showThinking: state.showThinking,
          settings: state.settings,
          dotMemory: state.dot.memory,
          appendThoughtChunk,
          markThinkingDone,
          updateStreamingMessageDOM,
        },
      });
      finishStream(chat, assistantMsg);
      return;
    }

    const targetModelObj = state.models.find((m) => m.id === targetModelId);
    if (
      isOpenAiModelId(targetModelId) ||
      (state.authMode === 'openai' && (!targetModelObj || targetModelObj.id === 'auto'))
    ) {
      await runOpenAiStream(chat, assistantMsg, state.abortController.signal);
      finishStream(chat, assistantMsg);
      return;
    }

    // Guest mode (no login required, lightweight Flash-Lite tier)
    if (state.authMode === 'guest') {
      await runGuestStream(chat, assistantMsg, state.abortController.signal);
      finishStream(chat, assistantMsg);
      return;
    }

    // Demo mode simulation
    if (state.authMode === 'demo') {
      await runDemoStream(chat, assistantMsg, state.abortController.signal);
      finishStream(chat, assistantMsg);
      return;
    }

    // Local Antigravity mode (isolated on user's machine)
    if (state.authMode === 'antigravity') {
      await runAntigravityStream(chat, assistantMsg, state.abortController.signal);
      finishStream(chat, assistantMsg);
      return;
    }

    if (!state.apiKey && !state.accessToken) {
      assistantMsg.text =
        '⚠️ **Gemini API key needed.** Click **Sign in** → **AI Studio Key** (or **Settings**) to add your free Gemini API key.';
      finishStream(chat, assistantMsg);
      return;
    }

    const currentModel = assistantMsg.model || state.selectedModel;

    // Build Gemini `contents` payload from history (excluding the empty placeholder assistantMsg)
    const history = chat.messages.slice(0, -1);
    const contents = history.map((m) => {
      const parts = [];
      if (m.attachments && m.attachments.length > 0) {
        m.attachments.forEach((att) => {
          if (att.dataBase64 && att.mimeType) {
            parts.push({
              inlineData: {
                mimeType: att.mimeType,
                data: att.dataBase64,
              },
            });
          }
        });
      }
      if (m.text) {
        parts.push({ text: m.text });
      }
      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: parts.length ? parts : [{ text: '' }],
      };
    });

    const generationConfig = {
      temperature: Number(state.settings.temperature) || 0.7,
    };
    if (state.showThinking && !disableThinking) {
      generationConfig.thinkingConfig = { includeThoughts: true };
    }

    const payload = {
      contents,
      generationConfig,
    };

    const effectiveSystem = buildEffectiveSystemPrompt();
    if (effectiveSystem) {
      payload.systemInstruction = {
        parts: [{ text: effectiveSystem }],
      };
    }

    if (state.useSearchGrounding) {
      payload.tools = [{ google_search: {} }];
    }

    const endpoint = `${GEMINI_API_BASE}/models/${encodeURIComponent(currentModel)}:streamGenerateContent?alt=sse`;
    const { url, headers } = buildGeminiRequest(endpoint);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: state.abortController.signal,
      });

      if (!response.ok) {
        let errDetail = `${response.status} ${response.statusText}`;
        try {
          const errJson = await response.json();
          if (errJson.error?.message) errDetail = errJson.error.message;
        } catch {
          // ignore
        }

        if (
          response.status === 400 &&
          state.showThinking &&
          !disableThinking &&
          /thinking|includethoughts|not supported|unknown name/i.test(errDetail)
        ) {
          await streamGeminiReply(chat, assistantMsg, triedModels, true);
          return;
        }

        if (isCapacityOrSpikeError(response.status, errDetail)) {
          const tried = [...triedModels, currentModel];
          if (state.settings.autoFallback !== false) {
            const nextModels = getFallbackModels(tried);
            if (nextModels.length > 0) {
              const nextModel = nextModels[0];
              assistantMsg.fallbackFrom = assistantMsg.fallbackFrom || currentModel;
              assistantMsg.model = nextModel;
              assistantMsg.text = '';
              assistantMsg.thought = '';
              showToast(`${currentModel} is busy — automatically switching to ${nextModel}`);
              await streamGeminiReply(chat, assistantMsg, tried);
              return;
            }
          }
          assistantMsg.spikeError = true;
          assistantMsg.text =
            `⚠️ **${currentModel} is experiencing a usage spike (${response.status}):** ${errDetail}\n\n` +
            `Pick another model below to retry immediately, or switch models in the top-left picker.`;
          finishStream(chat, assistantMsg);
          return;
        }

        if (response.status === 401 && state.authMode === 'google') {
          assistantMsg.text =
            `⚠️ **Google session expired (401).** Click your profile in the bottom-left and choose **Refresh Google Session**, then click Regenerate.`;
        } else if (response.status === 403 && state.authMode === 'google') {
          assistantMsg.text =
            `⚠️ **Permission / Quota Error (403):** ${errDetail}\n\n` +
            `Make sure the **Generative Language API** is enabled in your Google Cloud project, and if needed, add your **Google Cloud Project ID** (or an AI Studio API key) in **Settings**.`;
        } else {
          assistantMsg.text = `⚠️ **Gemini API Error:** ${errDetail}`;
        }
        finishStream(chat, assistantMsg);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;

          try {
            const chunk = JSON.parse(jsonStr);
            const candidate = chunk.candidates?.[0];
            const parts = candidate?.content?.parts || [];

            for (const part of parts) {
              if (part.thought && part.text) {
                if (state.showThinking) {
                  appendThoughtChunk(assistantMsg, part.text);
                }
              } else if (part.text) {
                markThinkingDone(assistantMsg);
                assistantMsg.text += part.text;
              }
            }

            // Extract Google Search grounding sources if present
            const chunks = candidate?.groundingMetadata?.groundingChunks;
            if (Array.isArray(chunks)) {
              chunks.forEach((c) => {
                if (c.web?.uri && !assistantMsg.sources.some((s) => s.uri === c.web.uri)) {
                  assistantMsg.sources.push({
                    title: c.web.title || c.web.uri,
                    uri: c.web.uri,
                  });
                }
              });
            }

            updateStreamingMessageDOM(assistantMsg);
          } catch {
            // Ignore partial/non-JSON SSE lines
          }
        }
      }

      if (!assistantMsg.text && !assistantMsg.thought) {
        assistantMsg.text = '_No response returned by Gemini._';
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        if (!assistantMsg.text) assistantMsg.text = '_Generation stopped._';
      } else {
        assistantMsg.text = `⚠️ **Network Error:** ${err.message}`;
      }
    }

    finishStream(chat, assistantMsg);
  }

  const pendingStreamPaints = new WeakSet();
  function updateStreamingMessageDOM(assistantMsg) {
    if (pendingStreamPaints.has(assistantMsg)) return;
    pendingStreamPaints.add(assistantMsg);
    const delay = window.innerWidth <= 768 ? 90 : 0;
    const schedule = () => {
      requestAnimationFrame(() => {
        pendingStreamPaints.delete(assistantMsg);
        if (assistantMsg.isStreaming) paintStreamingMessage(assistantMsg);
      });
    };
    if (delay > 0) setTimeout(schedule, delay);
    else schedule();
  }

  function paintStreamingMessage(assistantMsg) {
    const row = els.messagesContainer.querySelector(`[data-msg-id="${assistantMsg.id}"]`);
    if (!row) return;
    const body = row.querySelector('.assistant-body');
    if (!body) return;

    if (assistantMsg.thought) {
      let thoughtEl = body.querySelector('.thought-block');
      const activelyThinking = Boolean(assistantMsg.isStreaming && !assistantMsg.thinkingDone);
      if (!thoughtEl) {
        thoughtEl = document.createElement('details');
        thoughtEl.className = 'thought-block';
        thoughtEl.open = true;
        thoughtEl.innerHTML = '<summary>Thinking…</summary><div class="thought-content"></div>';
        body.prepend(thoughtEl);
      }

      const summaryEl = thoughtEl.querySelector('summary');
      const contentEl = thoughtEl.querySelector('.thought-content');
      const secs = assistantMsg.thoughtDurationMs
        ? Math.max(0.1, assistantMsg.thoughtDurationMs / 1000).toFixed(1)
        : null;

      if (activelyThinking) {
        thoughtEl.classList.add('thinking');
        thoughtEl.open = true;
        summaryEl.textContent = secs ? `Thinking… ${secs}s` : 'Thinking…';
      } else {
        thoughtEl.classList.remove('thinking');
        if (thoughtEl.dataset.autoCollapsed !== '1') {
          thoughtEl.open = false;
          thoughtEl.dataset.autoCollapsed = '1';
        }
        summaryEl.textContent = secs ? `Thought for ${secs}s` : 'Thought process';
      }
      contentEl.textContent = assistantMsg.thought;
    }

    const md = body.querySelector('.markdown-body');
    if (md) {
      renderMarkdownInto(md, assistantMsg.text, true);
    }

    // Keep pinned to bottom if user is already near bottom
    const distFromBottom =
      els.messagesScroll.scrollHeight - els.messagesScroll.scrollTop - els.messagesScroll.clientHeight;
    if (distFromBottom < 140) {
      scrollToBottom();
    }
  }

  function finishStream(chat, assistantMsg) {
    assistantMsg.isStreaming = false;
    state.abortController = null;
    setStreamingUI(false);
    chat.updatedAt = Date.now();
    persistChats();
    renderActiveChat();
    if (getActivePet()) {
      const isErr = Boolean(assistantMsg.spikeError) || (assistantMsg.text || '').startsWith('⚠️');
      triggerPetHappy(true, isErr ? 'failed' : 'review');
    }
  }

  function stopStreaming() {
    if (state.abortController) {
      state.abortController.abort();
    }
  }

  function setStreamingUI(streaming) {
    state.isStreaming = streaming;
    els.sendBtn.classList.toggle('hidden', streaming);
    els.stopBtn.classList.toggle('hidden', !streaming);
    updateSendButtonState();
  }

  async function runAntigravityStream(chat, assistantMsg, signal) {
    const history = chat.messages.slice(0, -1).map((m) => ({
      role: m.role,
      text: m.text || '',
    }));

    try {
      const response = await fetch('/api/antigravity/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: assistantMsg.model || (state.selectedModel === 'auto' ? 'gemini-4-neon' : state.selectedModel),
          messages: history,
          systemPrompt: buildEffectiveSystemPrompt(),
        }),
        signal,
      });

      if (!response.ok) {
        assistantMsg.text = `⚠️ **Local App Error (${response.status}):** ${response.statusText}`;
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payloadStr = line.slice(5).trim();
          if (!payloadStr || payloadStr === '[DONE]') continue;

          try {
            const chunk = JSON.parse(payloadStr);
            if (chunk.thought && state.showThinking) {
              appendThoughtChunk(assistantMsg, chunk.thought);
            }
            if (chunk.text) {
              markThinkingDone(assistantMsg);
              assistantMsg.text += chunk.text;
            }
            updateStreamingMessageDOM(assistantMsg);
          } catch {
            // Ignore malformed SSE lines
          }
        }
      }

      if (!assistantMsg.text && !assistantMsg.thought) {
        assistantMsg.text = '_No response returned from Antigravity._';
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        if (!assistantMsg.text) assistantMsg.text = '_Generation stopped._';
      } else {
        assistantMsg.text = `⚠️ **Local App Network Error:** ${err.message}`;
      }
    }
  }

  async function runGuestStream(chat, assistantMsg, signal) {
    const rawHistory = chat.messages.slice(0, -1);
    const history = await Promise.all(
      rawHistory.map(async (m, idx) => {
        const entry = {
          role: m.role,
          text: m.text || '',
        };
        if (m.role === 'user' && Array.isArray(m.attachments) && m.attachments.length > 0) {
          const isLatest = idx === rawHistory.length - 1;
          entry.attachments = await Promise.all(
            m.attachments.map(async (att) => {
              const isImage = Boolean(att.mimeType?.startsWith('image/'));
              const out = {
                name: att.name || 'attachment',
                mimeType: att.mimeType || 'application/octet-stream',
              };
              if (isImage && att.dataBase64 && att.dataBase64.length <= 2 * 1024 * 1024) {
                out.dataBase64 = att.dataBase64;
              }
              if (isLatest && isImage && att.previewUrl) {
                try {
                  const analyzed = await analyzeImageAttachment(att.previewUrl, true);
                  if (analyzed?.extractedColors?.length === 3) {
                    out.colors = analyzed.extractedColors;
                  }
                } catch {
                  // ignore
                }
              } else if (!isImage && att.dataBase64 && att.mimeType?.startsWith('text/')) {
                try {
                  const bytes = Uint8Array.from(atob(att.dataBase64), (c) => c.charCodeAt(0));
                  out.textExcerpt = new TextDecoder('utf-8').decode(bytes).slice(0, 1200);
                } catch {
                  // ignore
                }
              }
              return out;
            })
          );
        }
        return entry;
      })
    );

    try {
      const response = await fetch('/api/guest/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: history,
          systemPrompt: buildEffectiveSystemPrompt(),
          showThinking: state.showThinking,
        }),
        signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payloadStr = line.slice(5).trim();
          if (!payloadStr || payloadStr === '[DONE]') continue;
          try {
            const chunk = JSON.parse(payloadStr);
            if (chunk.thought && state.showThinking) {
              appendThoughtChunk(assistantMsg, chunk.thought);
              updateStreamingMessageDOM(assistantMsg);
            }
            if (chunk.text) {
              markThinkingDone(assistantMsg);
              assistantMsg.text += chunk.text;
              updateStreamingMessageDOM(assistantMsg);
            }
          } catch {
            // ignore
          }
        }
      }

      if (!assistantMsg.text) {
        assistantMsg.text = '_No guest response returned._';
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        if (!assistantMsg.text) assistantMsg.text = '_Generation stopped._';
      } else {
        // Graceful fallback if opened without server.py
        const lastUser = chat.messages[chat.messages.length - 2]?.text || '';
        const fallback =
          `You're chatting in **Guest Mode** (\`gemini-3.5-flash-lite\` tier).\n\n` +
          `> ${lastUser.slice(0, 160)}\n\n` +
          `Click **Sign in** in the top-right and paste a free Google AI Studio key to unlock **Gemini 4 Hydrogen**.`;
        for (const tok of fallback.split(/(\s+)/)) {
          if (signal.aborted) break;
          assistantMsg.text += tok;
          updateStreamingMessageDOM(assistantMsg);
          await new Promise((r) => setTimeout(r, 14));
        }
      }
    }
  }

  async function runDemoStream(chat, assistantMsg, signal) {
    const lastMsg = chat.messages[chat.messages.length - 2];
    const lastUser = lastMsg?.text || '';
    const activeModel = assistantMsg.model || state.selectedModel;

    if (state.showThinking) {
      const thoughtSteps = [
        `1. Analyzing request: "${lastUser.slice(0, 70)}"\n`,
        `2. Selecting response strategy for ${activeModel}...\n`,
        `3. Structuring Markdown + visual preview.\n`,
      ];
      for (const step of thoughtSteps) {
        if (signal.aborted) break;
        appendThoughtChunk(assistantMsg, step);
        updateStreamingMessageDOM(assistantMsg);
        await new Promise((r) => setTimeout(r, 150));
      }
      markThinkingDone(assistantMsg);
      updateStreamingMessageDOM(assistantMsg);
    }

    const demoPetIntent =
      /\b(make|create|design|build|generate|turn|draw|give|want|new|custom|animate)\b.*\b(pet|character|avatar|mascot)\b|\b(pet|character|avatar|mascot)\b\s*(of|like|as|based on|that is|that looks like|:)/i;
    const imgAtt = lastMsg?.attachments?.find((a) => a.mimeType?.startsWith('image/') && a.previewUrl);

    let reply = '';
    if (window.PrismPet && (demoPetIntent.test(lastUser) || (imgAtt && /\b(pet|character|avatar|mascot)\b/i.test(lastUser)))) {
      const petSpec = window.PrismPet.parsePetFromPrompt(lastUser);
      const cleanSpec = {
        name: petSpec.name,
        species: petSpec.species,
        styleMode: petSpec.styleMode || 'stylized',
        emoji: petSpec.emoji || undefined,
        shapes: petSpec.shapes && petSpec.shapes.length ? petSpec.shapes : undefined,
        addFace: petSpec.addFace,
        faceY: petSpec.faceY,
        primaryColor: petSpec.primaryColor,
        secondaryColor: petSpec.secondaryColor,
        accentColor: petSpec.accentColor,
        eyeStyle: petSpec.eyeStyle,
        accessory: petSpec.accessory,
        personality: petSpec.personality,
      };
      if (imgAtt) {
        cleanSpec.useReference = true;
        try {
          const { extractedColors } = await analyzeImageAttachment(imgAtt.previewUrl, true, true);
          if (extractedColors?.length === 3 && !/\b(red|blue|pink|purple|green|orange|yellow|gold|silver)\b/i.test(lastUser)) {
            cleanSpec.primaryColor = extractedColors[0];
            cleanSpec.secondaryColor = extractedColors[1];
            cleanSpec.accentColor = extractedColors[2];
          }
          if (imgAtt.name && cleanSpec.species === 'custom buddy') {
            cleanSpec.species = imgAtt.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 32) || 'custom buddy';
          }
          cleanSpec.personality = `${cleanSpec.personality} Inspired by ${imgAtt.name || 'your reference image'}.`.slice(0, 240);
        } catch {
          // ignore
        }
      }
      reply =
        `I designed an animated GIF Pet character for you! Test the **Idle / Walk / Talk / Think / Happy** animations below and click **Add to My Pets** if you like **${cleanSpec.name}**:\n\n` +
        `\`\`\`pet-character\n${JSON.stringify(cleanSpec, null, 2)}\n\`\`\``;
    } else {
      reply =
        `You're currently previewing **PrismChat** in **Demo Mode**!\n\n` +
        `You asked:\n> ${lastUser.slice(0, 180)}\n\n` +
        `Once you connect your **Google Account (OAuth 2.0)** or paste a free **Google AI Studio API Key**, PrismChat will stream live answers directly from **${activeModel}** with:\n\n` +
        `- Live **Thinking** reasoning & real-time Markdown streaming\n` +
        `- Image, PDF, and code file attachments\n` +
        `- Optional **Google Search** web grounding\n` +
        `- Per-account saved conversation history\n\n` +
        `\`\`\`javascript\n// Example: Calling Gemini directly from PrismChat\nconst model = "${activeModel}";\nconsole.log("Ready to chat with", model);\n\`\`\``;
    }

    const tokens = reply.split(/(\s+)/);
    for (const token of tokens) {
      if (signal.aborted) break;
      assistantMsg.text += token;
      updateStreamingMessageDOM(assistantMsg);
      await new Promise((r) => setTimeout(r, 18));
    }
  }

  // -------------------- Attachments --------------------
  async function handleFiles(files) {
    for (const file of files) {
      if (file.size > 15 * 1024 * 1024) {
        showToast(`${file.name} is larger than 15 MB`);
        continue;
      }
      const dataUrl = await readFileAsDataURL(file);
      const base64 = dataUrl.split(',')[1] || '';
      const mimeType = file.type || guessMimeType(file.name);
      state.attachments.push({
        name: file.name,
        mimeType,
        dataBase64: base64,
        previewUrl: mimeType.startsWith('image/') ? dataUrl : '',
      });
    }
    renderAttachmentsPreview();
    updateSendButtonState();
  }

  function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function guessMimeType(filename) {
    const ext = filename.split('.').pop()?.toLowerCase();
    const map = {
      txt: 'text/plain',
      md: 'text/markdown',
      json: 'application/json',
      csv: 'text/csv',
      js: 'text/javascript',
      ts: 'text/plain',
      py: 'text/x-python',
      html: 'text/html',
      css: 'text/css',
      pdf: 'application/pdf',
    };
    return map[ext] || 'text/plain';
  }

  function renderAttachmentsPreview() {
    els.attachmentsPreview.innerHTML = '';
    if (state.attachments.length === 0) {
      els.attachmentsPreview.classList.add('hidden');
      return;
    }
    els.attachmentsPreview.classList.remove('hidden');

    state.attachments.forEach((att, idx) => {
      const pill = document.createElement('div');
      pill.className = 'attachment-pill';

      if (att.previewUrl) {
        const img = document.createElement('img');
        img.src = att.previewUrl;
        img.alt = att.name;
        pill.appendChild(img);
      }

      const name = document.createElement('span');
      name.textContent = att.name;
      pill.appendChild(name);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'attachment-remove';
      removeBtn.textContent = '✕';
      removeBtn.addEventListener('click', () => {
        state.attachments.splice(idx, 1);
        renderAttachmentsPreview();
        updateSendButtonState();
      });
      pill.appendChild(removeBtn);

      els.attachmentsPreview.appendChild(pill);
    });
  }

  // -------------------- Settings & UI Utilities --------------------
  function loadSettings() {
    try {
      const raw = localStorage.getItem('prismchat_settings');
      if (raw) {
        const parsed = JSON.parse(raw);
        state.settings = { ...state.settings, ...parsed };
      }
    } catch {
      // ignore
    }
  }

  function updateTemperatureUI(val) {
    const parsed = parseFloat(val);
    const num = Math.max(0, Math.min(2, Number.isFinite(parsed) ? parsed : 0.7));
    els.temperatureValue.textContent = num.toFixed(1);
    els.temperatureRange.style.setProperty('--slider-pct', `${(num / 2) * 100}%`);

    let mode = 'Balanced';
    let cls = 'balanced';
    let hint = 'Balanced for everyday chat, explanations, and general writing.';
    if (num <= 0.3) {
      mode = 'Focused';
      cls = 'focused';
      hint = 'Best for coding, math, debugging, and consistent factual answers.';
    } else if (num <= 1.0) {
      mode = 'Balanced';
      cls = 'balanced';
      hint = 'Balanced for everyday chat, explanations, and general writing.';
    } else if (num <= 1.5) {
      mode = 'Creative';
      cls = 'creative';
      hint = 'More varied, imaginative wording — great for brainstorming and stories.';
    } else {
      mode = 'Experimental';
      cls = 'experimental';
      hint = 'Highly unpredictable and playful — may occasionally lose focus.';
    }

    els.temperatureMode.textContent = mode;
    els.temperatureHint.textContent = hint;
    els.temperatureBadge.className = `temp-badge ${cls}`;
  }

  function renderPrismbotMemoryList() {
    if (!els.prismbotMemoryList) return;
    const filter = els.prismbotMemorySearch?.value?.trim() || '';
    const memories = window.PrismBot?.getMemories?.({ filter }) || [];
    const persistStatus = window.PrismBotMemory?.getPersistenceStatus?.();
    els.prismbotMemoryList.innerHTML = '';
    if (persistStatus?.lastError) {
      const errBanner = document.createElement('div');
      errBanner.className = 'form-hint';
      errBanner.style.color = '#ef4444';
      errBanner.style.marginBottom = '6px';
      errBanner.textContent = `Storage error (${persistStatus.lastError.operation}): ${persistStatus.lastError.message}`;
      els.prismbotMemoryList.appendChild(errBanner);
    }
    if (memories.length === 0) {
      const empty = document.createElement('small');
      empty.className = 'form-hint';
      empty.textContent = filter
        ? 'No memories match your filter.'
        : 'No learned facts yet. Say "remember that ..." in PrismBot chat or add one above.';
      els.prismbotMemoryList.appendChild(empty);
      return;
    }
    memories.forEach((mem, idx) => {
      const row = document.createElement('div');
      row.className = 'prismbot-memory-item';
      const txt = document.createElement('span');
      txt.textContent = mem.text;
      txt.style.flex = '1';

      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.gap = '4px';
      actions.style.alignItems = 'center';

      const pinBtn = document.createElement('button');
      pinBtn.type = 'button';
      pinBtn.className = 'prismbot-memory-del';
      pinBtn.title = mem.pinned ? 'Unpin memory' : 'Pin high-priority memory';
      pinBtn.textContent = mem.pinned ? '★' : '☆';
      pinBtn.addEventListener('click', () => {
        window.PrismBot?.updateMemory?.(mem.id, { pinned: !mem.pinned, priority: !mem.pinned ? 5 : 3 });
        renderPrismbotMemoryList();
      });

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'prismbot-memory-del';
      editBtn.title = 'Edit memory';
      editBtn.textContent = '✎';
      editBtn.addEventListener('click', () => {
        const input = document.createElement('input');
        input.type = 'text';
        input.value = mem.text;
        input.style.flex = '1';
        input.style.padding = '3px 6px';
        input.style.fontSize = '12px';
        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'btn-secondary';
        saveBtn.textContent = 'Save';
        saveBtn.style.padding = '2px 8px';
        saveBtn.style.fontSize = '11px';
        saveBtn.addEventListener('click', () => {
          const updated = input.value.trim();
          if (updated) window.PrismBot?.updateMemory?.(mem.id, { text: updated });
          renderPrismbotMemoryList();
        });
        row.innerHTML = '';
        row.appendChild(input);
        row.appendChild(saveBtn);
        input.focus();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'prismbot-memory-del';
      delBtn.title = 'Remove fact';
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', () => {
        if (window.PrismBot?.deleteMemory && mem.id) {
          window.PrismBot.deleteMemory(mem.id);
        } else {
          window.PrismBot?.deleteLearnedFact?.(idx);
        }
        renderPrismbotMemoryList();
      });

      actions.appendChild(pinBtn);
      actions.appendChild(editBtn);
      actions.appendChild(delBtn);
      row.appendChild(txt);
      row.appendChild(actions);
      els.prismbotMemoryList.appendChild(row);
    });
  }

  async function refreshPrismbotCapabilitySummary() {
    if (!els.prismbotCapabilitySummary || !window.PrismBotInference?.detectDeviceCapabilities) return;
    els.prismbotCapabilitySummary.textContent = 'Probing local runtime capabilities...';
    try {
      const caps = await window.PrismBotInference.detectDeviceCapabilities();
      const selectedId = els.prismbotWebGpuModel?.value || state.settings.prismbotWebGpuModel || 'auto';
      const chosen = window.PrismBotInference.selectBestModel(caps, {
        preferredModel: selectedId,
        taskType: 'general',
        allowWasm: true,
      });
      const runtimes = [];
      if (caps.hasWebGpu) runtimes.push(`WebGPU${caps.hasF16 ? ' (f16)' : ''}`);
      if (caps.hasWasm) runtimes.push('WASM');
      const runtimeLabel = runtimes.length ? runtimes.join(' + ') : 'None';
      const storageLabel = caps.storageEstimated ? `${caps.availableStorageMB} MB free` : 'storage unestimated';
      const sizeLabel = chosen?.downloadMB
        ? `Est. download: ~${chosen.downloadMB >= 1000 ? `${(chosen.downloadMB / 1000).toFixed(2)} GB` : `${chosen.downloadMB} MB`} (${chosen.id})`
        : 'No compatible runtime';
      els.prismbotCapabilitySummary.textContent = `Runtimes: ${runtimeLabel} · ${storageLabel} · ${sizeLabel}`;
    } catch {
      els.prismbotCapabilitySummary.textContent = '';
    }
  }

  function updatePrismbotWebGpuStatusUI(status) {
    if (!els.prismbotWebGpuProgressWrap) return;
    const st = status || {};
    const visible = Boolean(st.loading || st.loaded || st.text);
    els.prismbotWebGpuProgressWrap.classList.toggle('hidden', !visible);
    if (els.prismbotWebGpuProgressFill) {
      const pct = Math.max(0, Math.min(100, Number(st.progress) || 0));
      els.prismbotWebGpuProgressFill.style.width = `${pct}%`;
    }
    if (els.prismbotWebGpuStatusText) {
      els.prismbotWebGpuStatusText.textContent = st.text || '';
    }
    if (els.prismbotWebGpuUnloadBtn) {
      els.prismbotWebGpuUnloadBtn.classList.toggle('hidden', !st.loaded);
    }
  }

  function openSettingsModal() {
    const isLoggedOut = state.authMode === 'guest' || state.authMode === 'demo';
    els.systemPromptInput.value = state.settings.systemPrompt || '';
    if (els.prismbotTrainingInput) {
      els.prismbotTrainingInput.value = state.settings.prismbotTraining || '';
    }
    if (els.prismbotThinkingMode) {
      els.prismbotThinkingMode.value = state.settings.prismbotThinkingMode || 'balanced';
    }
    if (els.prismbotServerStatus) {
      els.prismbotServerStatus.textContent = 'PrismBot runs on this device.';
    }
    renderPrismbotMemoryList();
    const localEligible = Boolean(
      window.PrismBot?.isLocalInferenceEligible?.() ??
      (window.PrismBot?.isDesktopWebGpuEligible?.() || typeof WebAssembly === 'object')
    );
    if (els.prismbotWebGpuGroup) {
      els.prismbotWebGpuGroup.classList.toggle('hidden', !localEligible);
    }
    if (els.prismbotWebGpuCheckbox) {
      els.prismbotWebGpuCheckbox.checked = localEligible && state.settings.prismbotWebGpu === true;
    }
    if (els.prismbotWebGpuModel) {
      els.prismbotWebGpuModel.value = state.settings.prismbotWebGpuModel || 'auto';
    }
    if (localEligible) {
      updatePrismbotWebGpuStatusUI(window.PrismBot?.getDesktopWebGpuStatus?.());
      refreshPrismbotCapabilitySummary();
    }
    const tempVal = state.settings.temperature ?? 0.7;
    els.temperatureRange.value = String(tempVal);
    updateTemperatureUI(tempVal);
    els.settingsAutoFallback.checked = state.settings.autoFallback !== false;
    els.settingsGcpProject.value = state.gcpProjectId || '';
    els.settingsApiKey.value = isLoggedOut ? '' : (state.apiKey || '');
    els.settingsApiKey.closest('.form-group')?.classList.toggle('hidden', isLoggedOut);
    if (els.settingsOpenaiProvider) {
      els.settingsOpenaiProvider.value = state.openaiProvider || 'openrouter';
      els.settingsOpenaiBaseUrl.value =
        state.openaiBaseUrl || OPENAI_PROVIDERS[state.openaiProvider || 'openrouter'].baseUrl;
      els.settingsOpenaiKey.placeholder =
        OPENAI_PROVIDERS[state.openaiProvider || 'openrouter'].keyPlaceholder;
      els.settingsOpenaiKey.value = isLoggedOut ? '' : (state.openaiApiKey || '');
    }
    els.settingsPaidUnlockRow.classList.toggle('hidden', !(state.unlockedPaidWeb && !state.isLocalApp));
    openModal('settings-modal');
  }

  function saveSettingsFromModal() {
    const isLoggedOut = state.authMode === 'guest' || state.authMode === 'demo';
    const prevApiKey = state.apiKey;
    state.settings.systemPrompt = els.systemPromptInput.value;
    if (els.prismbotTrainingInput) {
      state.settings.prismbotTraining = els.prismbotTrainingInput.value;
    }
    if (els.prismbotThinkingMode) {
      state.settings.prismbotThinkingMode = els.prismbotThinkingMode.value || 'balanced';
    }
    const localEligible = Boolean(
      window.PrismBot?.isLocalInferenceEligible?.() ??
      (window.PrismBot?.isDesktopWebGpuEligible?.() || typeof WebAssembly === 'object')
    );
    if (els.prismbotWebGpuCheckbox) {
      state.settings.prismbotWebGpu = localEligible && els.prismbotWebGpuCheckbox.checked;
    }
    if (els.prismbotWebGpuModel) {
      state.settings.prismbotWebGpuModel =
        els.prismbotWebGpuModel.value || 'auto';
    }
    state.settings.temperature = parseFloat(els.temperatureRange.value) || 0.7;
    state.settings.autoFallback = els.settingsAutoFallback.checked;
    state.gcpProjectId = els.settingsGcpProject.value.trim();

    if (!isLoggedOut) {
      state.apiKey = els.settingsApiKey.value.trim();
      if (state.apiKey !== prevApiKey) {
        resetPaidWebUnlock(false);
      }
      if (state.apiKey) {
        localStorage.setItem('prismchat_api_key', state.apiKey);
      } else {
        localStorage.removeItem('prismchat_api_key');
      }
    }

    if (els.settingsOpenaiProvider) {
      const nextProv = els.settingsOpenaiProvider.value || 'openrouter';
      const provCfg = OPENAI_PROVIDERS[nextProv] || OPENAI_PROVIDERS.openrouter;
      state.openaiProvider = nextProv;
      state.openaiBaseUrl =
        (els.settingsOpenaiBaseUrl.value.trim() || provCfg.baseUrl).replace(/\/+$/, '');
      localStorage.setItem('prismchat_openai_provider', state.openaiProvider);
      localStorage.setItem('prismchat_openai_base_url', state.openaiBaseUrl);

      const enteredOpenAiKey = els.settingsOpenaiKey.value.trim();
      if (!isLoggedOut) {
        state.openaiApiKey = enteredOpenAiKey;
      } else if (enteredOpenAiKey) {
        state.openaiApiKey = enteredOpenAiKey;
      }
      if (state.openaiApiKey) {
        localStorage.setItem('prismchat_openai_key', state.openaiApiKey);
      } else {
        localStorage.removeItem('prismchat_openai_key');
      }
      els.openaiProviderSelect.value = state.openaiProvider;
      els.openaiBaseUrl.value = state.openaiBaseUrl;
      els.openaiApiKey.value = state.openaiApiKey;
      syncModelsForProvider();
      renderModelDropdown();
    }

    localStorage.setItem('prismchat_settings', JSON.stringify(state.settings));
    localStorage.setItem('prismchat_gcp_project', state.gcpProjectId);

    if (state.authMode === 'google') {
      els.authModeBadge.textContent = state.apiKey ? 'Google Account + API Key' : 'Google OAuth 2.0';
    } else if (state.authMode === 'openai') {
      const prov = OPENAI_PROVIDERS[state.openaiProvider] || OPENAI_PROVIDERS.openrouter;
      els.authModeBadge.textContent = `${prov.label} · ${state.openaiProvider === 'openrouter' ? 'DeepSeek Free' : 'OpenAI-Compat'}`;
    }

    closeModal('settings-modal');
    showToast('Settings saved');
  }

  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('prismchat_theme', theme);

    const isDark = theme === 'dark';
    els.themeIconSun.classList.toggle('hidden', !isDark);
    els.themeIconMoon.classList.toggle('hidden', isDark);

    if (els.hljsTheme) {
      els.hljsTheme.href = isDark
        ? 'https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.10.0/styles/github-dark.min.css'
        : 'https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.10.0/styles/github.min.css';
    }
  }

  function setSidebarOpen(open) {
    els.sidebar.inert = !open;
    els.sidebarOpenBtn.setAttribute('aria-expanded', String(open));
    els.sidebar.classList.toggle('collapsed', !open);
    els.sidebarOpenBtn.classList.toggle('hidden', open);
    if (window.innerWidth <= 768) {
      els.sidebarBackdrop.classList.toggle('hidden', !open);
    } else {
      els.sidebarBackdrop.classList.add('hidden');
    }
  }

  function autoResizeTextarea() {
    els.promptInput.style.height = 'auto';
    els.promptInput.style.height = Math.min(els.promptInput.scrollHeight, 200) + 'px';
  }

  function updateSendButtonState() {
    const hasContent = els.promptInput.value.trim().length > 0 || state.attachments.length > 0;
    els.sendBtn.disabled = !hasContent || state.isStreaming;
  }

  function scrollToBottom() {
    els.messagesScroll.scrollTop = els.messagesScroll.scrollHeight;
  }

  function speakText(text) {
    if (!window.speechSynthesis) {
      showToast('Speech synthesis not supported in this browser');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.replace(/[#*`>_~]/g, ''));
    window.speechSynthesis.speak(utterance);
  }

  function openModal(id) {
    $(id)?.classList.remove('hidden');
  }

  function closeModal(id) {
    $(id)?.classList.add('hidden');
  }

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 2400);
  }

  // -------------------- Prism Dot (Background Agent, Approvals, Memory, Activity) --------------------
  function buildEffectiveSystemPrompt() {
    const parts = [];
    const activePet = getActivePet();
    if (activePet) {
      parts.push(
        `You are acting as the user's AI Pet character named "${activePet.name}" (a ${activePet.species}). ` +
          `Personality: ${activePet.personality} Stay in character naturally while remaining clear, accurate, and helpful.`
      );
    }
    if (state.settings.systemPrompt && state.settings.systemPrompt.trim()) {
      parts.push(state.settings.systemPrompt.trim());
    }
    if (state.dot.memory.length > 0) {
      const memLines = state.dot.memory.map((m) => `- ${m.text}`).join('\n');
      parts.push(`Persistent Memory:\n${memLines}`);
    }
    parts.push(
      'Pet Creation Capability: The user can ask you to turn ANYTHING into an animated GIF Pet character (not limited to animals — e.g., a realistic silver wolf, cyberpunk samurai, pizza slice, cactus, boba tea, or photo subject). ' +
        'When asked to create or design a pet/character, include a fenced code block labeled `pet-character` containing valid JSON with keys: ' +
        'name, species (any short label describing what it is), styleMode ("accurate" for realistic/detailed/faithful artwork, or "stylized" for cute cartoon), ' +
        'emoji (optional), primaryColor (hex), secondaryColor (hex), accentColor (hex), eyeStyle (cute, happy, visor, starry, sleepy), ' +
        'accessory (none, hat, headphones, crown, bow, halo, glasses), personality (short description), addFace (boolean — set false for realistic/accurate artwork or SVG portraits that already depict their own features), ' +
        'and EITHER svgMarkup (preferred for realistic/accurate style: a crisp, detailed, gradient-shaded single-line SVG string using single quotes for all XML attributes, e.g. `<svg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 128 128\'>...</svg>`, organized into semantic `<g data-part=\'tail|wings|legs|body|arms|head|eyes|accessory\'>` groups for articulated animation) ' +
        'OR shapes (for stylized/cartoony style: an array of 2D primitives in 0..64 coords with optional part tags and faceY). ' +
        'PrismChat will automatically animate your artwork into looping Idle, Walk, Talk, Think, and Happy GIFs!'
    );
    return parts.join('\n\n');
  }

  function setDotDrawerOpen(open) {
    state.dot.open = open;
    els.dotDrawer.classList.toggle('hidden', !open);
  }

  function selectDotTab(tabName) {
    state.dot.activeTab = tabName;
    els.dotTabs.forEach((t) => {
      const active = t.dataset.dotTab === tabName;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    els.dotPanelTasks.classList.toggle('active', tabName === 'tasks');
    els.dotPanelApprovals.classList.toggle('active', tabName === 'approvals');
    els.dotPanelMemory.classList.toggle('active', tabName === 'memory');
    els.dotPanelActivity.classList.toggle('active', tabName === 'activity');
  }

  function getDotStorageKey() {
    return `prismchat_dot_${state.user.id || 'local'}`;
  }

  function loadWebDotState() {
    try {
      const raw = localStorage.getItem(getDotStorageKey());
      if (raw) {
        const parsed = JSON.parse(raw);
        state.dot.tasks = Array.isArray(parsed.tasks) ? parsed.tasks : [];
        state.dot.approvals = Array.isArray(parsed.approvals) ? parsed.approvals : [];
        state.dot.memory = Array.isArray(parsed.memory) ? parsed.memory : [];
        state.dot.activity = Array.isArray(parsed.activity) ? parsed.activity : [];
        return;
      }
    } catch {
      // ignore
    }
    state.dot.tasks = [];
    state.dot.approvals = [];
    state.dot.memory = [];
    state.dot.activity = [];
  }

  function persistWebDotState() {
    if (state.isLocalApp) return;
    try {
      localStorage.setItem(
        getDotStorageKey(),
        JSON.stringify({
          tasks: state.dot.tasks,
          approvals: state.dot.approvals,
          memory: state.dot.memory,
          activity: state.dot.activity.slice(0, 100),
        })
      );
    } catch {
      // ignore
    }
  }

  function appendWebActivity(kind, title, detail = '') {
    state.dot.activity.unshift({
      id: 'act_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      kind,
      title,
      detail,
      createdAt: Date.now(),
    });
    state.dot.activity = state.dot.activity.slice(0, 100);
  }

  function startDotSync() {
    stopDotSync();
    els.dotModeHint.textContent = state.isLocalApp
      ? 'Local App Daemon active — background & scheduled tasks keep running even if you close this tab.'
      : 'Browser Mode — background tasks & schedules run while this tab stays open.';

    updateNotifyButtonUI();

    if (state.isLocalApp) {
      fetchLocalDotState();
      state.dot.pollTimer = setInterval(fetchLocalDotState, 4000);
    } else {
      loadWebDotState();
      renderDotUI();
      state.dot.webTickTimer = setInterval(tickWebScheduledTasks, 15000);
    }
  }

  function stopDotSync() {
    if (state.dot.pollTimer) {
      clearInterval(state.dot.pollTimer);
      state.dot.pollTimer = null;
    }
    if (state.dot.webTickTimer) {
      clearInterval(state.dot.webTickTimer);
      state.dot.webTickTimer = null;
    }
  }

  async function fetchLocalDotState() {
    if (!state.isLocalApp) return;
    try {
      const res = await fetch('/api/dot/state');
      if (!res.ok) return;
      const data = await res.json();
      applyDotStateSnapshot(data);
    } catch {
      // ignore transient poll errors
    }
  }

  function applyDotStateSnapshot(data) {
    const prevRunning = new Set(
      state.dot.tasks.filter((t) => t.status === 'running').map((t) => t.id)
    );
    state.dot.tasks = Array.isArray(data.tasks) ? data.tasks : [];
    state.dot.approvals = Array.isArray(data.approvals) ? data.approvals : [];
    state.dot.memory = Array.isArray(data.memory) ? data.memory : [];
    state.dot.activity = Array.isArray(data.activity) ? data.activity : [];

    // Notify on newly finished tasks or new pending approvals
    const pendingCount = state.dot.approvals.filter((a) => a.status === 'pending').length;
    if (pendingCount > state.dot.lastApprovalCount) {
      notifyDotUser('Approval needed', `Prism Dot has ${pendingCount} pending approval(s).`);
    }
    state.dot.lastApprovalCount = pendingCount;

    state.dot.tasks.forEach((t) => {
      if (prevRunning.has(t.id) && (t.status === 'completed' || t.status === 'scheduled')) {
        notifyDotUser('Background task finished', t.title);
      }
    });

    renderDotUI();
  }

  async function requestDotNotifications() {
    if (!('Notification' in window)) {
      showToast('Browser notifications are not supported here');
      return;
    }
    const perm = await Notification.requestPermission();
    updateNotifyButtonUI();
    showToast(perm === 'granted' ? 'Proactive notifications enabled' : 'Notifications permission not granted');
  }

  function updateNotifyButtonUI() {
    const granted = 'Notification' in window && Notification.permission === 'granted';
    els.dotNotifyBtn.classList.toggle('enabled', granted);
    els.dotNotifyBtn.textContent = granted ? '🔔 On' : '🔔 Notify';
  }

  function notifyDotUser(title, body) {
    showToast(`${title}: ${body}`);
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(`Prism Dot — ${title}`, { body });
      } catch {
        // ignore
      }
    }
  }

  async function createDotTaskFromUI() {
    const title = els.dotTaskTitle.value.trim() || 'Background Task';
    const prompt = els.dotTaskPrompt.value.trim();
    if (!prompt) {
      showToast('Enter a goal prompt for Dot first');
      return;
    }
    const scheduleMinutes = parseInt(els.dotTaskSchedule.value, 10) || 0;
    const requireApproval = els.dotTaskApproval.checked;

    els.dotTaskTitle.value = '';
    els.dotTaskPrompt.value = '';

    const taskModel = state.selectedModel === 'auto' ? selectAutoModel(prompt, []) : state.selectedModel;

    if (state.isLocalApp) {
      try {
        const res = await fetch('/api/dot/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            prompt,
            model: taskModel,
            scheduleMinutes,
            requireApproval,
            runNow: true,
          }),
        });
        const data = await res.json();
        if (data.state) applyDotStateSnapshot(data.state);
        showToast(requireApproval ? 'Task queued — approval requested' : 'Background task launched');
      } catch (err) {
        showToast(`Failed to create task: ${err.message}`);
      }
      return;
    }

    // Website Mode background task
    const now = Date.now();
    const task = {
      id: 'task_' + now + '_' + Math.random().toString(36).slice(2, 6),
      title,
      prompt,
      model: taskModel,
      scheduleMinutes,
      requireApproval,
      approved: false,
      status: 'queued',
      lastOutput: '',
      lastRunAt: null,
      nextRunAt: scheduleMinutes > 0 ? now + scheduleMinutes * 60 * 1000 : null,
      createdAt: now,
    };
    state.dot.tasks.unshift(task);
    appendWebActivity('task', `Created task: ${title}`, scheduleMinutes ? `Every ${scheduleMinutes}m` : 'One-time');
    persistWebDotState();
    renderDotUI();
    runWebDotTask(task.id);
  }

  async function runWebDotTask(taskId) {
    const task = state.dot.tasks.find((t) => t.id === taskId);
    if (!task || task.status === 'running') return;

    if (task.requireApproval && !task.approved) {
      task.status = 'waiting_approval';
      const hasPending = state.dot.approvals.some((a) => a.taskId === task.id && a.status === 'pending');
      if (!hasPending) {
        state.dot.approvals.unshift({
          id: 'apr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          taskId: task.id,
          title: task.title,
          summary: task.prompt,
          status: 'pending',
          createdAt: Date.now(),
        });
      }
      appendWebActivity('approval', `Approval requested: ${task.title}`, 'Waiting for sign-off');
      persistWebDotState();
      applyDotStateSnapshot(state.dot);
      return;
    }

    task.status = 'running';
    appendWebActivity('task', `Task started: ${task.title}`, `Running on ${task.model}`);
    persistWebDotState();
    renderDotUI();

    let output = '';
    try {
      if (state.authMode === 'demo') {
        await new Promise((r) => setTimeout(r, 700));
        output = `[Demo Dot Result for "${task.title}"]\nCompleted background analysis using ${task.model}.\nPrompt: ${task.prompt}`;
      } else if (state.authMode === 'guest') {
        const res = await fetch('/api/guest/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: [{ role: 'user', text: task.prompt }],
            systemPrompt: buildEffectiveSystemPrompt(),
          }),
        });
        const raw = await res.text();
        raw.split('\n').forEach((line) => {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) return;
          const payloadStr = trimmed.slice(5).trim();
          if (!payloadStr || payloadStr === '[DONE]') return;
          try {
            const chunk = JSON.parse(payloadStr);
            if (chunk.text) output += chunk.text;
          } catch {
            // ignore
          }
        });
        if (!output) output = '_No output returned._';
      } else {
        const initialModel =
          task.model && task.model !== 'auto' ? task.model : selectAutoModel(task.prompt, []);
        const candidates = [initialModel];
        if (state.settings.autoFallback !== false) {
          getFallbackModels(candidates).forEach((m) => candidates.push(m));
        }

        const payload = {
          contents: [{ role: 'user', parts: [{ text: task.prompt }] }],
          generationConfig: { temperature: Number(state.settings.temperature) || 0.7 },
        };
        const sys = buildEffectiveSystemPrompt();
        if (sys) {
          payload.systemInstruction = { parts: [{ text: sys }] };
        }

        for (let i = 0; i < candidates.length; i++) {
          const tryModel = candidates[i];
          const endpoint = `${GEMINI_API_BASE}/models/${encodeURIComponent(tryModel)}:generateContent`;
          const { url, headers } = buildGeminiRequest(endpoint);
          const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(payload) });
          const json = await res.json();
          const errMsg = json.error?.message || res.statusText;

          if (res.ok) {
            const parts = json.candidates?.[0]?.content?.parts || [];
            const rawText = parts.map((p) => p.text || '').join('') || '_No output returned._';
            output = i > 0 ? `[Auto-switched to ${tryModel} due to high demand]\n\n${rawText}` : rawText;
            break;
          }
          if (isCapacityOrSpikeError(res.status, errMsg) && i < candidates.length - 1) {
            continue;
          }
          output = `⚠️ Error (${res.status} on ${tryModel}): ${errMsg}`;
          break;
        }
      }
    } catch (err) {
      output = `⚠️ Error: ${err.message}`;
    }

    const now = Date.now();
    task.lastOutput = output;
    task.lastRunAt = now;
    task.approved = false;
    if (task.scheduleMinutes > 0 && task.status !== 'paused') {
      task.status = 'scheduled';
      task.nextRunAt = now + task.scheduleMinutes * 60 * 1000;
    } else {
      task.status = 'completed';
      task.nextRunAt = null;
    }
    appendWebActivity('task', `Task completed: ${task.title}`, output.slice(0, 140));
    persistWebDotState();
    renderDotUI();
    notifyDotUser('Background task finished', task.title);
  }

  function tickWebScheduledTasks() {
    if (state.isLocalApp) return;
    const now = Date.now();
    state.dot.tasks.forEach((task) => {
      if (task.status === 'scheduled' && task.nextRunAt && task.nextRunAt <= now) {
        runWebDotTask(task.id);
      }
    });
  }

  async function handleDotTaskAction(taskId, action) {
    if (state.isLocalApp) {
      const res = await fetch('/api/dot/tasks/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: taskId, action }),
      });
      const data = await res.json();
      if (data.state) applyDotStateSnapshot(data.state);
      return;
    }

    const task = state.dot.tasks.find((t) => t.id === taskId);
    if (action === 'delete') {
      state.dot.tasks = state.dot.tasks.filter((t) => t.id !== taskId);
      state.dot.approvals = state.dot.approvals.filter((a) => a.taskId !== taskId);
      appendWebActivity('task', 'Task deleted', task?.title || '');
    } else if (action === 'pause' && task) {
      task.status = 'paused';
      appendWebActivity('task', `Paused: ${task.title}`);
    } else if (action === 'resume' && task) {
      task.status = task.scheduleMinutes > 0 ? 'scheduled' : 'completed';
      if (task.scheduleMinutes > 0) task.nextRunAt = Date.now() + task.scheduleMinutes * 60 * 1000;
      appendWebActivity('task', `Resumed: ${task.title}`);
    } else if (action === 'run' && task) {
      runWebDotTask(taskId);
      return;
    }
    persistWebDotState();
    renderDotUI();
  }

  async function resolveDotApproval(approvalId, decision) {
    if (state.isLocalApp) {
      const res = await fetch('/api/dot/approvals/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: approvalId, decision }),
      });
      const data = await res.json();
      if (data.state) applyDotStateSnapshot(data.state);
      showToast(decision === 'approve' ? 'Approved — running task' : 'Task rejected & paused');
      return;
    }

    const apr = state.dot.approvals.find((a) => a.id === approvalId);
    if (!apr) return;
    apr.status = decision === 'approve' ? 'approved' : 'rejected';
    const task = state.dot.tasks.find((t) => t.id === apr.taskId);
    if (decision === 'approve') {
      if (task) task.approved = true;
      appendWebActivity('approval', `Approved: ${apr.title}`);
      persistWebDotState();
      renderDotUI();
      if (task) runWebDotTask(task.id);
    } else {
      if (task) {
        task.status = 'paused';
        task.approved = false;
      }
      appendWebActivity('approval', `Rejected: ${apr.title}`);
      persistWebDotState();
      renderDotUI();
    }
  }

  function addDotMemoryFromUI() {
    const text = els.dotMemoryInput.value.trim();
    if (!text) return;
    els.dotMemoryInput.value = '';
    addDotMemory(text);
  }

  async function addDotMemory(text) {
    if (state.isLocalApp) {
      const res = await fetch('/api/dot/memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'add', text }),
      });
      const data = await res.json();
      if (data.state) applyDotStateSnapshot(data.state);
      showToast('Saved to Dot Memory');
      return;
    }

    state.dot.memory.unshift({
      id: 'mem_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      text,
      createdAt: Date.now(),
    });
    appendWebActivity('memory', 'Memory saved', text.slice(0, 100));
    persistWebDotState();
    renderDotUI();
    showToast('Saved to Dot Memory');
  }

  async function deleteDotMemory(memId) {
    if (state.isLocalApp) {
      const res = await fetch('/api/dot/memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id: memId }),
      });
      const data = await res.json();
      if (data.state) applyDotStateSnapshot(data.state);
      return;
    }
    state.dot.memory = state.dot.memory.filter((m) => m.id !== memId);
    appendWebActivity('memory', 'Memory removed');
    persistWebDotState();
    renderDotUI();
  }

  function renderDotUI() {
    const pendingCount = state.dot.approvals.filter((a) => a.status === 'pending').length;
    const anyRunning = state.dot.tasks.some((t) => t.status === 'running' || t.status === 'scheduled');

    els.dotPulse.classList.toggle('running', anyRunning);
    els.dotBadge.textContent = String(pendingCount);
    els.dotBadge.classList.toggle('hidden', pendingCount === 0);
    els.dotApprovalsCount.textContent = String(pendingCount);
    els.dotApprovalsCount.classList.toggle('hidden', pendingCount === 0);

    // Render Tasks
    els.dotTasksList.innerHTML = '';
    if (state.dot.tasks.length === 0) {
      els.dotTasksList.innerHTML = '<div class="dot-empty">No background tasks yet. Launch one above!</div>';
    } else {
      state.dot.tasks.forEach((t) => {
        const card = document.createElement('div');
        card.className = 'dot-card';

        const head = document.createElement('div');
        head.className = 'dot-card-head';
        const title = document.createElement('div');
        title.className = 'dot-card-title';
        title.textContent = t.title;
        const pill = document.createElement('span');
        pill.className = `dot-status-pill ${t.status}`;
        pill.textContent = (t.status || '').replace('_', ' ');
        head.appendChild(title);
        head.appendChild(pill);
        card.appendChild(head);

        const body = document.createElement('div');
        body.className = 'dot-card-body';
        body.textContent = t.prompt;
        card.appendChild(body);

        if (t.lastOutput) {
          const out = document.createElement('div');
          out.className = 'dot-card-output';
          out.textContent = t.lastOutput;
          card.appendChild(out);
        }

        const meta = document.createElement('div');
        meta.className = 'dot-card-meta';
        const sched = t.scheduleMinutes > 0 ? `Every ${t.scheduleMinutes}m` : 'One-time';
        const last = t.lastRunAt ? ` • Last run ${new Date(t.lastRunAt).toLocaleTimeString()}` : '';
        meta.textContent = `${t.model} • ${sched}${last}`;
        card.appendChild(meta);

        const actions = document.createElement('div');
        actions.className = 'dot-card-actions';

        const runBtn = document.createElement('button');
        runBtn.type = 'button';
        runBtn.className = 'dot-btn';
        runBtn.textContent = 'Run now';
        runBtn.addEventListener('click', () => handleDotTaskAction(t.id, 'run'));
        actions.appendChild(runBtn);

        if (t.status === 'paused') {
          const resumeBtn = document.createElement('button');
          resumeBtn.type = 'button';
          resumeBtn.className = 'dot-btn';
          resumeBtn.textContent = 'Resume';
          resumeBtn.addEventListener('click', () => handleDotTaskAction(t.id, 'resume'));
          actions.appendChild(resumeBtn);
        } else if (t.status === 'scheduled') {
          const pauseBtn = document.createElement('button');
          pauseBtn.type = 'button';
          pauseBtn.className = 'dot-btn';
          pauseBtn.textContent = 'Pause';
          pauseBtn.addEventListener('click', () => handleDotTaskAction(t.id, 'pause'));
          actions.appendChild(pauseBtn);
        }

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'dot-btn danger';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', () => handleDotTaskAction(t.id, 'delete'));
        actions.appendChild(delBtn);

        card.appendChild(actions);
        els.dotTasksList.appendChild(card);
      });
    }

    // Render Approvals
    els.dotApprovalsList.innerHTML = '';
    if (state.dot.approvals.length === 0) {
      els.dotApprovalsList.innerHTML = '<div class="dot-empty">No approval checkpoints yet.</div>';
    } else {
      state.dot.approvals.forEach((apr) => {
        const card = document.createElement('div');
        card.className = 'dot-card';

        const head = document.createElement('div');
        head.className = 'dot-card-head';
        const title = document.createElement('div');
        title.className = 'dot-card-title';
        title.textContent = apr.title;
        const pill = document.createElement('span');
        pill.className = `dot-status-pill ${apr.status === 'pending' ? 'waiting_approval' : apr.status === 'approved' ? 'completed' : 'paused'}`;
        pill.textContent = apr.status;
        head.appendChild(title);
        head.appendChild(pill);
        card.appendChild(head);

        const body = document.createElement('div');
        body.className = 'dot-card-body';
        body.textContent = apr.summary;
        card.appendChild(body);

        if (apr.status === 'pending') {
          const actions = document.createElement('div');
          actions.className = 'dot-card-actions';

          const appBtn = document.createElement('button');
          appBtn.type = 'button';
          appBtn.className = 'dot-btn approve';
          appBtn.textContent = 'Approve & Run';
          appBtn.addEventListener('click', () => resolveDotApproval(apr.id, 'approve'));

          const rejBtn = document.createElement('button');
          rejBtn.type = 'button';
          rejBtn.className = 'dot-btn danger';
          rejBtn.textContent = 'Reject';
          rejBtn.addEventListener('click', () => resolveDotApproval(apr.id, 'reject'));

          actions.appendChild(appBtn);
          actions.appendChild(rejBtn);
          card.appendChild(actions);
        }

        els.dotApprovalsList.appendChild(card);
      });
    }

    // Render Memory
    els.dotMemoryList.innerHTML = '';
    if (state.dot.memory.length === 0) {
      els.dotMemoryList.innerHTML = '<div class="dot-empty">No saved memories yet. Add rules above or click "Remember" on any chat reply.</div>';
    } else {
      state.dot.memory.forEach((mem) => {
        const item = document.createElement('div');
        item.className = 'dot-memory-item';
        const txt = document.createElement('span');
        txt.textContent = mem.text;
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'chat-mini-btn danger';
        del.textContent = '✕';
        del.title = 'Delete memory';
        del.addEventListener('click', () => deleteDotMemory(mem.id));
        item.appendChild(txt);
        item.appendChild(del);
        els.dotMemoryList.appendChild(item);
      });
    }

    // Render Activity
    els.dotActivityList.innerHTML = '';
    if (state.dot.activity.length === 0) {
      els.dotActivityList.innerHTML = '<div class="dot-empty">No Dot activity recorded yet.</div>';
    } else {
      state.dot.activity.forEach((act) => {
        const item = document.createElement('div');
        item.className = 'dot-activity-item';
        const title = document.createElement('div');
        title.className = 'dot-activity-title';
        title.textContent = act.title;
        item.appendChild(title);
        if (act.detail) {
          const detail = document.createElement('div');
          detail.className = 'dot-activity-detail';
          detail.textContent = act.detail;
          item.appendChild(detail);
        }
        const timeEl = document.createElement('div');
        timeEl.className = 'dot-activity-time';
        timeEl.textContent = new Date(act.createdAt).toLocaleString();
        item.appendChild(timeEl);
        els.dotActivityList.appendChild(item);
      });
    }
  }

  // -------------------- Fluid Interactive Prism Logo --------------------
  function initFluidPrismLogo() {
    const svg = $('welcome-prism-svg');
    const outerPath = $('prism-outer');
    const innerPath = $('prism-inner');
    const sheenPath = $('prism-sheen');
    const particlesGroup = $('prism-particles');
    const grad = $('welcomeGrad');
    const stop1 = $('wg-stop-1');
    const stop2 = $('wg-stop-2');
    const stop3 = $('wg-stop-3');
    if (!svg || !outerPath || !innerPath) return;

    const baseNodes = [
      { x: 60, y: 18 }, // Top vertex
      { x: 81, y: 56 }, // Right edge midpoint
      { x: 102, y: 94 }, // Bottom-right vertex
      { x: 60, y: 94 }, // Bottom edge midpoint
      { x: 18, y: 94 }, // Bottom-left vertex
      { x: 39, y: 56 }, // Left edge midpoint
    ];

    const nodes = baseNodes.map((b, i) => ({
      bx: b.x,
      by: b.y,
      x: b.x,
      y: b.y,
      vx: 0,
      vy: 0,
      phase: i * 1.05,
    }));

    const innerNodes = baseNodes.map((b) => {
      const cx = 60;
      const cy = 68;
      return {
        x: cx + (b.x - cx) * 0.48,
        y: cy + (b.y - cy) * 0.48,
      };
    });

    const palettes = [
      ['#60A5FA', '#A78BFA', '#F472B6'],
      ['#34D399', '#60A5FA', '#A78BFA'],
      ['#F472B6', '#FB923C', '#FACC15'],
      ['#38BDF8', '#818CF8', '#E879F9'],
    ];
    let paletteIdx = 0;

    const pointer = { active: false, x: 60, y: 60 };
    const droplets = [];

    function buildSmoothClosedPath(pts, tension = 0.55) {
      const n = pts.length;
      if (n < 3) return '';
      let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
      for (let i = 0; i < n; i++) {
        const p0 = pts[(i - 1 + n) % n];
        const p1 = pts[i];
        const p2 = pts[(i + 1) % n];
        const p3 = pts[(i + 2) % n];

        // Corner vertices (even indices) get slightly tighter curves so the prism shape stays iconic
        const t1 = i % 2 === 0 ? tension * 0.65 : tension;
        const t2 = (i + 1) % 2 === 0 ? tension * 0.65 : tension;

        const cp1x = p1.x + ((p2.x - p0.x) / 6) * t1 * 2;
        const cp1y = p1.y + ((p2.y - p0.y) / 6) * t1 * 2;
        const cp2x = p2.x - ((p3.x - p1.x) / 6) * t2 * 2;
        const cp2y = p2.y - ((p3.y - p1.y) / 6) * t2 * 2;

        d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
      }
      return d + ' Z';
    }

    function toSvgCoords(clientX, clientY) {
      const rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return { x: 60, y: 60 };
      return {
        x: ((clientX - rect.left) / rect.width) * 120,
        y: ((clientY - rect.top) / rect.height) * 120,
      };
    }

    const iconWrap = svg.parentElement;
    els.welcomeScreen.addEventListener('pointermove', (e) => {
      const pt = toSvgCoords(e.clientX, e.clientY);
      pointer.x = pt.x;
      pointer.y = pt.y;
      pointer.active = Math.hypot(pt.x - 60, pt.y - 60) < 115;
    });

    els.welcomeScreen.addEventListener('pointerleave', () => {
      pointer.active = false;
    });

    iconWrap.addEventListener('pointerdown', (e) => {
      const pt = toSvgCoords(e.clientX, e.clientY);
      // Radial liquid splash impulse
      nodes.forEach((node) => {
        const dx = node.x - pt.x;
        const dy = node.y - pt.y;
        const dist = Math.max(12, Math.hypot(dx, dy));
        const force = 5.4;
        node.vx += (dx / dist) * force + (Math.random() - 0.5) * 2.2;
        node.vy += (dy / dist) * force + (Math.random() - 0.5) * 2.2;
      });

      // Cycle gradient palette
      paletteIdx = (paletteIdx + 1) % palettes.length;
      const pal = palettes[paletteIdx];
      if (stop1 && stop2 && stop3) {
        stop1.setAttribute('stop-color', pal[0]);
        stop2.setAttribute('stop-color', pal[1]);
        stop3.setAttribute('stop-color', pal[2]);
      }

      // Spawn prism droplets
      if (particlesGroup) {
        for (let i = 0; i < 7; i++) {
          const angle = (Math.PI * 2 * i) / 7 + Math.random() * 0.5;
          const speed = 1.4 + Math.random() * 1.8;
          const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          circle.setAttribute('r', String(2 + Math.random() * 2.2));
          circle.setAttribute('fill', pal[i % pal.length]);
          particlesGroup.appendChild(circle);
          droplets.push({
            el: circle,
            x: 60 + Math.cos(angle) * 14,
            y: 66 + Math.sin(angle) * 14,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 0.6,
            life: 1,
          });
        }
      }
    });

    const isMobilePerf = window.matchMedia('(max-width: 768px), (pointer: coarse)').matches;
    let t = 0;
    let frame = 0;
    let lastTickTs = 0;
    let isVisible = true;
    function tick(now = 0) {
      if (document.hidden || !isVisible || els.welcomeScreen.classList.contains('hidden')) {
        frame = 0;
        return;
      }
      frame = requestAnimationFrame(tick);
      if (isMobilePerf && now - lastTickTs < 44) return;
      lastTickTs = now;

      t += isMobilePerf ? 0.048 : 0.032;

      // Subtle fluid gradient rotation (skip on mobile to avoid SVG filter re-rasterization)
      if (grad && !isMobilePerf) {
        const gx = 60 + Math.cos(t * 0.5) * 46;
        const gy = 60 + Math.sin(t * 0.5) * 46;
        grad.setAttribute('x1', (120 - gx).toFixed(1));
        grad.setAttribute('y1', (120 - gy).toFixed(1));
        grad.setAttribute('x2', gx.toFixed(1));
        grad.setAttribute('y2', gy.toFixed(1));
      }

      nodes.forEach((node, idx) => {
        // Organic liquid wave target around base position
        const amp = idx % 2 === 0 ? 3.2 : 4.8;
        let tx = node.bx + Math.sin(t * 1.2 + node.phase) * amp + Math.cos(t * 0.7 - node.phase) * 1.4;
        let ty = node.by + Math.cos(t * 1.05 + node.phase) * amp + Math.sin(t * 0.8 + node.phase) * 1.4;

        // Magnetic liquid pull toward cursor
        if (pointer.active) {
          const dx = pointer.x - node.bx;
          const dy = pointer.y - node.by;
          const dist = Math.hypot(dx, dy);
          const influence = Math.max(0, 1 - dist / 95);
          tx += dx * influence * 0.34;
          ty += dy * influence * 0.34;
        }

        // Spring-damper physics
        const stiffness = 0.085;
        const damping = 0.84;
        node.vx = (node.vx + (tx - node.x) * stiffness) * damping;
        node.vy = (node.vy + (ty - node.y) * stiffness) * damping;
        node.x += node.vx;
        node.y += node.vy;

        // Inner core trails smoothly behind outer liquid shell
        const cx = 60 + Math.sin(t * 0.9) * 1.5;
        const cy = 68 + Math.cos(t * 0.8) * 1.5;
        const itx = cx + (node.x - cx) * 0.47;
        const ity = cy + (node.y - cy) * 0.47;
        innerNodes[idx].x += (itx - innerNodes[idx].x) * 0.14;
        innerNodes[idx].y += (ity - innerNodes[idx].y) * 0.14;
      });

      outerPath.setAttribute('d', buildSmoothClosedPath(nodes, 0.58));
      innerPath.setAttribute('d', buildSmoothClosedPath(innerNodes, 0.65));

      if (sheenPath) {
        const sx1 = (nodes[0].x * 0.55 + nodes[5].x * 0.45).toFixed(1);
        const sy1 = (nodes[0].y * 0.55 + nodes[5].y * 0.45).toFixed(1);
        const sx2 = (nodes[0].x * 0.5 + nodes[1].x * 0.5).toFixed(1);
        const sy2 = (nodes[0].y * 0.5 + nodes[1].y * 0.5).toFixed(1);
        const cx = ((nodes[0].x + 60) * 0.5).toFixed(1);
        const cy = (nodes[0].y + 10).toFixed(1);
        sheenPath.setAttribute('d', `M ${sx1} ${sy1} Q ${cx} ${cy} ${sx2} ${sy2}`);
      }

      // Animate burst droplets
      for (let i = droplets.length - 1; i >= 0; i--) {
        const d = droplets[i];
        d.x += d.vx;
        d.y += d.vy;
        d.vy += 0.035;
        d.life -= 0.028;
        if (d.life <= 0) {
          d.el.remove();
          droplets.splice(i, 1);
        } else {
          d.el.setAttribute('cx', d.x.toFixed(1));
          d.el.setAttribute('cy', d.y.toFixed(1));
          d.el.setAttribute('opacity', d.life.toFixed(2));
        }
      }
    }

    new IntersectionObserver(([entry]) => {
      isVisible = entry.isIntersecting;
      cancelAnimationFrame(frame);
      frame = 0;
      if (isVisible && !document.hidden) frame = requestAnimationFrame(tick);
    }).observe(iconWrap);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        cancelAnimationFrame(frame);
        frame = 0;
      } else if (isVisible && !frame && !els.welcomeScreen.classList.contains('hidden')) {
        frame = requestAnimationFrame(tick);
      }
    });
  }

  // -------------------- AI Pet Characters & Animated GIF Stage --------------------
  function initPets() {
    if (!window.PrismPet) return;
    try {
      const rawCustom = localStorage.getItem('prismchat_custom_pets');
      const parsed = rawCustom ? JSON.parse(rawCustom) : [];
      state.pet.customPets = Array.isArray(parsed)
        ? parsed.map((p) => window.PrismPet.normalizePetSpec(p))
        : [];
    } catch {
      state.pet.customPets = [];
    }

    const savedId = localStorage.getItem('prismchat_active_pet');
    // Default to Mochi if user hasn't explicitly chosen "none" yet
    state.pet.activePetId = savedId === null ? window.PrismPet.PREMADE_PETS[0].id : savedId || null;

    renderPetStage();

    const spritePets = state.pet.customPets.filter((p) => p.spriteDataUrl || p.svgMarkup);
    if (spritePets.length > 0 && window.PrismPet.preloadPetSprite) {
      Promise.all(spritePets.map((p) => window.PrismPet.preloadPetSprite(p))).then(() => {
        renderPetStage();
        if (!els.petModal.classList.contains('hidden')) renderPetGallery();
        if (getActivePet()?.spriteDataUrl || getActivePet()?.svgMarkup) renderActiveChat();
      });
    }

    if (state.pet.strollInterval) clearInterval(state.pet.strollInterval);
    state.pet.strollInterval = setInterval(() => {
      if (
        !document.hidden &&
        !state.isStreaming &&
        getActivePet() && els.petModal.classList.contains('hidden') &&
        state.pet.currentAnim === 'idle' &&
        !els.appShell.classList.contains('hidden')
      ) {
        triggerPetWalk(4200);
      }
    }, 22000);
  }

  function getAllPets() {
    if (!window.PrismPet) return [];
    return [...window.PrismPet.PREMADE_PETS, ...state.pet.customPets];
  }

  function getActivePet() {
    if (!state.pet.activePetId) return null;
    return getAllPets().find((p) => p.id === state.pet.activePetId) || null;
  }

  function persistCustomPets(pets) {
    try {
      localStorage.setItem('prismchat_custom_pets', JSON.stringify(pets));
      state.pet.customPets = pets;
      return true;
    } catch {
      showToast('Could not save your pet collection. Browser storage may be full.');
      return false;
    }
  }

  function selectActivePet(petId) {
    state.pet.activePetId = petId || null;
    localStorage.setItem('prismchat_active_pet', state.pet.activePetId || '');
    state.pet.currentAnim = 'idle';
    renderPetStage();
    renderPetGallery();
    renderActiveChat();
    const pet = getActivePet();
    if (pet) {
      triggerPetHappy(false, 'wave');
      showPetBubble(`Hi! I'm ${pet.name}!`);
      showToast(`Active Pet: ${pet.name}`);
    } else {
      showToast('Pet hidden (default Prism)');
    }
  }

  function setPetAnimState(animName) {
    const pet = getActivePet();
    if (!pet || !window.PrismPet) return;
    const valid = window.PrismPet.resolveAnimState
      ? window.PrismPet.resolveAnimState(animName)
      : (window.PrismPet.ANIM_STATES.includes(animName) ? animName : 'idle');
    state.pet.currentAnim = valid;
    const gifs = window.PrismPet.generatePetGifs(pet);
    if (els.petStageGif) {
      if (valid === 'idle' && window.innerWidth <= 768 && !els.petStageGif.dataset.gifReady) {
        els.petStageGif.src = gifs.still;
        const warmGif = () => {
          if (state.pet.currentAnim === 'idle' && getActivePet()?.id === pet.id) {
            els.petStageGif.src = gifs.idle;
            els.petStageGif.dataset.gifReady = '1';
          }
        };
        if (window.requestIdleCallback) window.requestIdleCallback(warmGif, { timeout: 600 });
        else setTimeout(warmGif, 120);
      } else {
        els.petStageGif.src = gifs[valid] || gifs.idle;
      }
    }
    if (els.petStageState) {
      els.petStageState.textContent = valid === 'runRight' || valid === 'runLeft' ? 'run' : valid;
    }
    if (els.petStage) {
      els.petStage.classList.toggle('walking', valid === 'runRight' || valid === 'runLeft');
    }
  }

  let petWalkDirToggle = false;
  function triggerPetWalk(durationMs = 4500) {
    if (!getActivePet() || state.isStreaming) return;
    clearTimeout(state.pet.walkTimer);
    petWalkDirToggle = !petWalkDirToggle;
    const dirState = petWalkDirToggle ? 'runLeft' : 'runRight';
    setPetAnimState(dirState);
    state.pet.walkTimer = setTimeout(() => {
      if (!state.isStreaming && (state.pet.currentAnim === 'runRight' || state.pet.currentAnim === 'runLeft')) {
        setPetAnimState('idle');
      }
    }, durationMs);
  }

  function triggerPetHappy(fromReply = false, overrideState = '') {
    const pet = getActivePet();
    if (!pet) return;
    clearTimeout(state.pet.happyTimer);
    const targetState = overrideState || (fromReply ? 'review' : 'jump');
    setPetAnimState(targetState);
    if (!fromReply) {
      const lines = [
        `Ready to help!`,
        `${pet.name} is cheering you on!`,
        `Ask me anything!`,
      ];
      showPetBubble(lines[Math.floor(Math.random() * lines.length)]);
    }
    state.pet.happyTimer = setTimeout(() => {
      if (!state.isStreaming && state.pet.currentAnim === targetState) {
        setPetAnimState('idle');
      }
    }, targetState === 'failed' ? 3000 : 2500);
  }

  // 16-direction cursor-look tracking (desktop pointer only; skip on touch devices)
  if (!window.matchMedia('(pointer: coarse)').matches) {
    let lookResetTimer = null;
    let lookRaf = 0;
    document.addEventListener('pointermove', (e) => {
      if (lookRaf) return;
      lookRaf = requestAnimationFrame(() => {
        lookRaf = 0;
        const pet = getActivePet();
        if (
          !pet ||
          !window.PrismPet?.renderLookFrameDataUrl ||
          state.isStreaming ||
          state.pet.currentAnim !== 'idle' ||
          els.petStage.classList.contains('hidden') ||
          !els.petModal.classList.contains('hidden')
        ) {
          return;
        }
        const rect = els.petStageGif?.getBoundingClientRect();
        if (!rect || !rect.width) return;
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dist = Math.hypot(e.clientX - cx, e.clientY - cy);
        if (dist < 28 || dist > 560) return;

        // Clockwise 16-direction index (0 = up, 4 = right, 8 = down, 12 = left)
        const angle = Math.atan2(e.clientY - cy, e.clientX - cx) + Math.PI / 2;
        const norm = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const dirIdx = Math.round((norm / (Math.PI * 2)) * 16) % 16;
        els.petStageGif.src = window.PrismPet.renderLookFrameDataUrl(pet, dirIdx);

        clearTimeout(lookResetTimer);
        lookResetTimer = setTimeout(() => {
          if (state.pet.currentAnim === 'idle' && !state.isStreaming) {
            setPetAnimState('idle');
          }
        }, 1100);
      });
    });
  }

  function showPetBubble(text) {
    if (!els.petBubble) return;
    els.petBubble.textContent = text;
    els.petBubble.classList.remove('hidden');
    clearTimeout(state.pet.bubbleTimer);
    state.pet.bubbleTimer = setTimeout(() => {
      els.petBubble.classList.add('hidden');
    }, 2800);
  }

  function renderPetStage() {
    const pet = getActivePet();
    document.getElementById('welcome-companion').src = window.PrismPet.generatePetGifs(pet || window.PrismPet.PREMADE_PETS[0]).still;
    if (!pet || !window.PrismPet) {
      els.petStage.classList.add('hidden');
      els.petToggleBtn.classList.remove('active');
      els.petToggleLabel.textContent = 'Pet';
      return;
    }

    els.petStage.classList.remove('hidden');
    els.petToggleBtn.classList.add('active');
    els.petToggleLabel.textContent = pet.name;
    els.petStageName.textContent = pet.name;
    setPetAnimState(state.pet.currentAnim || 'idle');
  }

  function openPetModal(tab = 'gallery') {
    selectPetTab(tab);
    openModal('pet-modal');
  }

  function selectPetTab(tab) {
    els.petTabs.forEach((t) => {
      const active = t.dataset.petTab === tab;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    els.petTabGallery.classList.toggle('active', tab === 'gallery');
    els.petTabStudio.classList.toggle('active', tab === 'studio');
    if (tab === 'gallery') renderPetGallery();
    else updatePetStudioPreview();
  }

  function downloadPetJson(text, filename) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function importPetFromFile(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      showToast('Pet JSON files must be 6 MB or smaller.');
      return;
    }
    let spec;
    try {
      spec = window.PrismPet.importPetSpec(await file.text());
    } catch (error) {
      showToast(error instanceof SyntaxError ? 'Could not read this pet JSON file.' : error.message);
      return;
    }
    await window.PrismPet.preloadPetSprite(spec);
    if (!persistCustomPets([spec, ...state.pet.customPets])) return;
    renderPetGallery();
    showToast(`Imported ${spec.name}.`);
  }

  function setPetEditMode(petId) {
    state.pet.editingPetId = petId;
    const studioTab = [...els.petTabs].find((tab) => tab.dataset.petTab === 'studio');
    studioTab.textContent = petId ? 'Edit pet' : 'Create a pet';
    els.petSaveBtn.textContent = petId ? 'Save Changes' : 'Save & Use Pet';
    els.petCancelEditBtn.classList.toggle('hidden', !petId);
  }

  function editSavedPet(pet) {
    if (state.pet.isGeneratingPet) {
      showToast('Wait for pet generation to finish before editing.');
      return;
    }
    state.pet.studioBeforeEdit ??= getStudioPetSpec();
    resetPetStudio();
    setPetEditMode(pet.id);
    state.pet.lastAgentSpec = pet;
    applySpecToStudio(pet);
    els.petRefineRow.classList.remove('hidden');
    selectPetTab('studio');
    els.petNameInput.focus();
  }

  function finishPetEdit() {
    const draft = state.pet.studioBeforeEdit;
    resetPetStudio();
    setPetEditMode(null);
    state.pet.studioBeforeEdit = null;
    if (draft) applySpecToStudio(draft);
  }

  function renderPetGallery() {
    if (!window.PrismPet || !els.petGalleryGrid) return;
    els.petGalleryGrid.innerHTML = '';

    // None option
    const noneCard = document.createElement('div');
    noneCard.className = `pet-card${!state.pet.activePetId ? ' active' : ''}`;
    noneCard.innerHTML = `
      <div style="width:64px;height:64px;display:flex;align-items:center;justify-content:center;font-size:26px;">✨</div>
      <div class="pet-card-name">None (Default)</div>
      <div class="pet-card-species">Standard Gemini</div>
      <div class="pet-card-desc">Use the standard Prism assistant without an animated Pet character.</div>
    `;
    const noneActions = document.createElement('div');
    noneActions.className = 'pet-card-actions';
    const noneBtn = document.createElement('button');
    noneBtn.type = 'button';
    noneBtn.className = 'dot-btn';
    noneBtn.textContent = !state.pet.activePetId ? 'Active' : 'Use';
    noneBtn.addEventListener('click', () => selectActivePet(null));
    noneActions.appendChild(noneBtn);
    noneCard.appendChild(noneActions);
    els.petGalleryGrid.appendChild(noneCard);

    getAllPets().forEach((pet) => {
      const gifs = window.PrismPet.generatePetGifs(pet);
      const isActive = state.pet.activePetId === pet.id;
      const card = document.createElement('div');
      card.className = `pet-card${isActive ? ' active' : ''}`;

      const img = document.createElement('img');
      img.src = gifs.still;
      img.alt = pet.name;

      const name = document.createElement('div');
      name.className = 'pet-card-name';
      name.textContent = pet.name;

      const sp = document.createElement('div');
      sp.className = 'pet-card-species';
      sp.textContent = pet.premade ? `${pet.species} · Premade` : `${pet.species} · Custom`;

      const desc = document.createElement('div');
      desc.className = 'pet-card-desc';
      desc.textContent = pet.personality;

      const actions = document.createElement('div');
      actions.className = 'pet-card-actions';

      const useBtn = document.createElement('button');
      useBtn.type = 'button';
      useBtn.className = `dot-btn${isActive ? ' approve' : ''}`;
      useBtn.textContent = isActive ? 'Active' : 'Use';
      useBtn.addEventListener('click', () => {
        selectActivePet(pet.id);
        closeModal('pet-modal');
      });
      actions.appendChild(useBtn);

      if (!pet.premade) {
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'dot-btn';
        editBtn.textContent = 'Edit';
        editBtn.setAttribute('aria-label', `Edit ${pet.name}`);
        editBtn.addEventListener('click', () => editSavedPet(pet));

        const exportBtn = document.createElement('button');
        exportBtn.type = 'button';
        exportBtn.className = 'dot-btn';
        exportBtn.textContent = 'Export';
        exportBtn.setAttribute('aria-label', `Export ${pet.name}`);
        exportBtn.addEventListener('click', () => {
          const slug = pet.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          downloadPetJson(window.PrismPet.exportPetSpec(pet), `${slug || 'custom'}-pet.json`);
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'dot-btn danger';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', () => {
          if (!persistCustomPets(state.pet.customPets.filter((p) => p.id !== pet.id))) return;
          if (state.pet.activePetId === pet.id) {
            selectActivePet(null);
          } else {
            renderPetGallery();
          }
          showToast(`Deleted ${pet.name}`);
        });
        actions.append(editBtn, exportBtn, delBtn);
      }

      card.appendChild(img);
      card.appendChild(name);
      card.appendChild(sp);
      card.appendChild(desc);
      card.appendChild(actions);
      els.petGalleryGrid.appendChild(card);
    });
  }

  function analyzeImageAttachment(dataUrl, removeBg = true, autoCrop = true) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const W = 160;
        const S = 128;
        const iw = img.naturalWidth || img.width || W;
        const ih = img.naturalHeight || img.height || W;

        // Aspect-fit onto crisp 160x160 working canvas for higher-precision cutout
        const workCanvas = document.createElement('canvas');
        workCanvas.width = W;
        workCanvas.height = W;
        const wCtx = workCanvas.getContext('2d', { willReadFrequently: true });
        wCtx.imageSmoothingEnabled = true;
        wCtx.imageSmoothingQuality = 'high';
        const scale = Math.min(W / iw, W / ih);
        const dw = Math.max(1, Math.round(iw * scale));
        const dh = Math.max(1, Math.round(ih * scale));
        const dx = Math.floor((W - dw) / 2);
        const dy = Math.floor((W - dh) / 2);
        wCtx.drawImage(img, dx, dy, dw, dh);

        const imgData = wCtx.getImageData(0, 0, W, W);
        const px = imgData.data;

        // Smart corner flood-fill background removal for solid/studio backdrops (skip if image already has alpha)
        if (removeBg && dw >= 8 && dh >= 8) {
          const x0 = dx;
          const y0 = dy;
          const x1 = dx + dw - 1;
          const y1 = dy + dh - 1;
          const corners = [
            (y0 * W + x0) * 4,
            (y0 * W + x1) * 4,
            (y1 * W + x0) * 4,
            (y1 * W + x1) * 4,
          ];
          let borderTransparent = 0;
          let borderTotal = 0;
          for (let x = x0; x <= x1; x++) {
            borderTotal += 2;
            if (px[(y0 * W + x) * 4 + 3] < 200) borderTransparent++;
            if (px[(y1 * W + x) * 4 + 3] < 200) borderTransparent++;
          }
          const hasExistingAlpha = borderTransparent > borderTotal * 0.25;
          const allOpaque = !hasExistingAlpha && corners.every((o) => px[o + 3] >= 220);
          if (allOpaque) {
            const avgR = corners.reduce((acc, o) => acc + px[o], 0) / 4;
            const avgG = corners.reduce((acc, o) => acc + px[o + 1], 0) / 4;
            const avgB = corners.reduce((acc, o) => acc + px[o + 2], 0) / 4;
            const uniformCorners = corners.every(
              (o) => Math.hypot(px[o] - avgR, px[o + 1] - avgG, px[o + 2] - avgB) <= 42
            );
            if (uniformCorners) {
              const visited = new Uint8Array(W * W);
              const queue = [];
              const pushPt = (x, y) => {
                if (x < x0 || x > x1 || y < y0 || y > y1) return;
                const pIdx = y * W + x;
                if (visited[pIdx]) return;
                visited[pIdx] = 1;
                queue.push(x, y);
              };
              for (let x = x0; x <= x1; x++) {
                pushPt(x, y0);
                pushPt(x, y1);
              }
              for (let y = y0; y <= y1; y++) {
                pushPt(x0, y);
                pushPt(x1, y);
              }
              let head = 0;
              while (head < queue.length) {
                const cx = queue[head++];
                const cy = queue[head++];
                const off = (cy * W + cx) * 4;
                const dist = Math.hypot(px[off] - avgR, px[off + 1] - avgG, px[off + 2] - avgB);
                if (dist <= 46) {
                  px[off + 3] = 0;
                  pushPt(cx - 1, cy);
                  pushPt(cx + 1, cy);
                  pushPt(cx, cy - 1);
                  pushPt(cx, cy + 1);
                } else if (dist <= 68) {
                  px[off + 3] = Math.round(px[off + 3] * ((dist - 46) / 22));
                }
              }
              // A pale or uniform subject can match its backdrop. Keep the photo in that case.
              let remaining = 0;
              for (let i = 3; i < px.length; i += 4) if (px[i] >= 48) remaining++;
              if (remaining >= dw * dh * 0.035) wCtx.putImageData(imgData, 0, 0);
              else px.set(wCtx.getImageData(0, 0, W, W).data);
            }
          }
        }

        // Auto-trim transparent bounds so subject fills the final 128x128 sprite cleanly
        let sx = dx;
        let sy = dy;
        let sw = dw;
        let sh = dh;
        if (autoCrop) {
          let minX = W;
          let minY = W;
          let maxX = -1;
          let maxY = -1;
          for (let y = 0; y < W; y++) {
            for (let x = 0; x < W; x++) {
              if (px[(y * W + x) * 4 + 3] >= 48) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }
          if (maxX >= minX && maxY >= minY) {
            sx = minX;
            sy = minY;
            sw = maxX - minX + 1;
            sh = maxY - minY + 1;
          }
        }

        const spriteCanvas = document.createElement('canvas');
        spriteCanvas.width = S;
        spriteCanvas.height = S;
        const spCtx = spriteCanvas.getContext('2d', { willReadFrequently: true });
        spCtx.imageSmoothingEnabled = true;
        spCtx.imageSmoothingQuality = 'high';
        const pad = 4;
        const targetBox = S - pad * 2;
        const fitScale = Math.min(targetBox / sw, targetBox / sh);
        const fW = Math.max(1, Math.round(sw * fitScale));
        const fH = Math.max(1, Math.round(sh * fitScale));
        const fX = Math.floor((S - fW) / 2);
        const fY = Math.floor((S - fH) / 2);
        spCtx.drawImage(workCanvas, sx, sy, sw, sh, fX, fY, fW, fH);

        let spriteDataUrl = spriteCanvas.toDataURL('image/png');
        if (spriteDataUrl.length > 320000) {
          spriteDataUrl = spriteCanvas.toDataURL('image/webp', 0.9);
        }

        // Extract 3 dominant foreground colors from cropped sprite
        const finalPx = spCtx.getImageData(0, 0, S, S).data;
        const buckets = new Map();
        for (let i = 0; i < finalPx.length; i += 4) {
          if (finalPx[i + 3] < 96) continue;
          const r = finalPx[i];
          const g = finalPx[i + 1];
          const b = finalPx[i + 2];
          const qr = Math.min(240, Math.round(r / 24) * 24);
          const qg = Math.min(240, Math.round(g / 24) * 24);
          const qb = Math.min(240, Math.round(b / 24) * 24);
          const hex = `#${((1 << 24) | (qr << 16) | (qg << 8) | qb).toString(16).slice(1)}`;
          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          const satBoost = maxC > 0 ? 1 + ((maxC - minC) / 255) * 1.5 : 1;
          buckets.set(hex, (buckets.get(hex) || 0) + satBoost);
        }

        const sortedHexes = Array.from(buckets.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([hex]) => hex);

        const distinct = [];
        const hexDist = (h1, h2) => {
          const n1 = parseInt(h1.slice(1), 16);
          const n2 = parseInt(h2.slice(1), 16);
          return (
            Math.abs(((n1 >> 16) & 255) - ((n2 >> 16) & 255)) +
            Math.abs(((n1 >> 8) & 255) - ((n2 >> 8) & 255)) +
            Math.abs((n1 & 255) - (n2 & 255))
          );
        };
        for (const h of sortedHexes) {
          if (distinct.every((d) => hexDist(d, h) >= 75)) {
            distinct.push(h);
            if (distinct.length === 3) break;
          }
        }
        const defaults = ['#60a5fa', '#c4b5fd', '#f472b6'];
        while (distinct.length < 3) {
          distinct.push(defaults[distinct.length]);
        }

        resolve({ extractedColors: distinct, spriteDataUrl });
      };
      img.onerror = () => resolve({ extractedColors: ['#60a5fa', '#c4b5fd', '#f472b6'], spriteDataUrl: '' });
      img.src = dataUrl;
    });
  }

  async function preparePetReference(dataUrl) {
    const image = new Image();
    image.src = dataUrl;
    await image.decode();
    const scale = Math.min(1, 1024 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const reference = canvas.toDataURL('image/webp', 0.88);
    const sprite = await analyzeImageAttachment(reference);
    return { ...sprite, dataUrl: reference, dataBase64: reference.split(',')[1],
      mimeType: reference.slice(5, reference.indexOf(';')), isImage: true };
  }

  async function handlePetStudioAttachment(file) {
    if (!file) return;
    const editingPetId = state.pet.editingPetId;
    const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(file.name);
    if (isImage) {
      if (file.size > 8 * 1024 * 1024) {
        showToast('Image attachment must be under 8 MB');
        return;
      }
      try {
        const reference = await preparePetReference(await readFileAsDataURL(file));
        if (editingPetId !== state.pet.editingPetId) return;
        state.pet.studioAttachment = { name: file.name, ...reference };
      } catch {
        showToast('Could not read this image. Try a PNG, JPEG or WebP.');
        return;
      }
    } else {
      if (file.size > 1 * 1024 * 1024) {
        showToast('Text attachment must be under 1 MB');
        return;
      }
      const textContent = (await file.text()).slice(0, 4000);
      if (editingPetId !== state.pet.editingPetId) return;
      state.pet.studioAttachment = {
        name: file.name,
        mimeType: file.type || guessMimeType(file.name),
        isImage: false,
        textContent,
      };
    }
    renderPetStudioAttachmentPreview();
  }

  function renderPetStudioAttachmentPreview() {
    if (!els.petAiAttachmentPreview) return;
    const att = state.pet.studioAttachment;
    const hintEl = els.petPicDropzone?.querySelector('.pet-pic-drop-hint');
    els.petAiAttachmentPreview.innerHTML = '';
    if (!att) {
      els.petAiAttachmentPreview.classList.add('hidden');
      if (hintEl) hintEl.classList.remove('hidden');
      return;
    }
    if (hintEl) hintEl.classList.add('hidden');
    els.petAiAttachmentPreview.classList.remove('hidden');

    if (att.isImage && att.dataUrl) {
      const img = document.createElement('img');
      img.className = 'pet-ai-att-thumb';
      img.src = att.dataUrl;
      img.alt = att.name;
      els.petAiAttachmentPreview.appendChild(img);
    } else {
      const icon = document.createElement('div');
      icon.className = 'pet-ai-att-icon';
      icon.textContent = '📄';
      els.petAiAttachmentPreview.appendChild(icon);
    }

    const info = document.createElement('div');
    info.className = 'pet-ai-att-info';
    const nameEl = document.createElement('div');
    nameEl.className = 'pet-ai-att-name';
    nameEl.textContent = att.name;
    info.appendChild(nameEl);

    if (att.isImage) {
      const modeRow = document.createElement('div');
      modeRow.className = 'pet-pic-mode-row';
      const modeSelect = document.createElement('select');
      modeSelect.className = 'pet-pic-mode-select';
      modeSelect.setAttribute('aria-label', 'Reference image mode');
      modeSelect.innerHTML =
        '<option value="transform">AI Transform (redesign subject)</option>' +
        '<option value="photo">Animate Photo Cutout (keep original image)</option>';
      modeSelect.value = state.pet.pictureMode || 'transform';
      modeSelect.addEventListener('change', (e) => {
        e.stopPropagation();
        state.pet.pictureMode = modeSelect.value;
      });
      modeSelect.addEventListener('click', (e) => e.stopPropagation());
      modeRow.appendChild(modeSelect);
      info.appendChild(modeRow);
    }
    els.petAiAttachmentPreview.appendChild(info);

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'attachment-remove';
    removeBtn.textContent = '✕';
    removeBtn.title = 'Remove attachment';
    removeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.pet.studioAttachment = null;
      renderPetStudioAttachmentPreview();
    });
    els.petAiAttachmentPreview.appendChild(removeBtn);
  }

  function applySpecToStudio(spec) {
    if (!window.PrismPet) return;
    const norm = window.PrismPet.normalizePetSpec(spec);
    const isPreset = window.PrismPet.VALID_SPECIES.includes(norm.species.toLowerCase());
    const useCustom =
      !isPreset ||
      (norm.shapes && norm.shapes.length > 0) ||
      Boolean(norm.emoji) ||
      Boolean(norm.spriteDataUrl) ||
      Boolean(norm.svgMarkup);

    els.petNameInput.value = norm.name;
    els.petSpeciesSelect.value = useCustom ? 'custom' : norm.species;
    els.petCustomRow.classList.toggle('hidden', !useCustom);
    els.petCustomTypeInput.value = useCustom ? norm.species : '';
    els.petCustomEmojiInput.value = norm.emoji || '';
    els.petEyeSelect.value = norm.eyeStyle;
    els.petAccessorySelect.value = norm.accessory;
    els.petColorPrimary.value = norm.primaryColor;
    els.petColorSecondary.value = norm.secondaryColor;
    els.petColorAccent.value = norm.accentColor;
    els.petPersonalityInput.value = norm.personality;
    if (els.petAiStyleSelect) {
      els.petAiStyleSelect.value = norm.styleMode || 'stylized';
    }

    els.petGifUpload.value = '';
    state.pet.uploadedGifUrl = norm.customGifUrl;
    state.pet.studioGenerated = {
      shapes: norm.shapes || [],
      svgMarkup: norm.svgMarkup || '',
      styleMode: norm.styleMode || 'stylized',
      emoji: norm.emoji || '',
      faceY: norm.faceY || 33,
      addFace: norm.addFace !== false,
      spriteDataUrl: norm.spriteDataUrl || '',
      voiceStyle: norm.voiceStyle || '',
    };
    updatePetStudioPreview();
  }

  function parseLoosePetJson(rawBlock) {
    if (!rawBlock || typeof rawBlock !== 'string') return null;
    const trimmed = rawBlock.trim();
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

  function extractPetSpecFromText(rawText) {
    if (!rawText || typeof rawText !== 'string') return null;
    const fenced = rawText.match(/```pet-character\s*([\s\S]*?)```/i);
    if (fenced) {
      const parsed = parseLoosePetJson(fenced[1]);
      if (parsed && typeof parsed === 'object') return parsed;
    }
    const jsonFence = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (jsonFence) {
      const parsed = parseLoosePetJson(jsonFence[1]);
      if (parsed && typeof parsed === 'object') return parsed;
    }
    const start = rawText.indexOf('{');
    const end = rawText.lastIndexOf('}');
    if (start !== -1 && end > start) {
      const parsed = parseLoosePetJson(rawText.slice(start, end + 1));
      if (parsed && typeof parsed === 'object') return parsed;
    }
    return null;
  }

  async function readSseText(response) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let collected = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payloadStr = line.slice(5).trim();
        if (!payloadStr || payloadStr === '[DONE]') continue;
        try {
          const chunk = JSON.parse(payloadStr);
          if (chunk.text) collected += chunk.text;
        } catch {
          // ignore
        }
      }
    }
    return collected;
  }

  function renderAgentStepProgress(stepState) {
    if (!els.petAgentSteps) return;
    const labels = [
      ['brief', '1. Brief & vision setup'],
      ['concept', '2. Base character concept'],
      ['snap', '3. Pixel-snap & alignment'],
      ['atlas', '4. Build 8×11 V2 sprite sheet (73 frames)'],
      ['qa', '5. Visual QA (pet_check) & package'],
    ];
    els.petAgentSteps.classList.remove('hidden');
    els.petAgentSteps.innerHTML = '';
    labels.forEach(([id, title]) => {
      const info = stepState[id] || { status: 'pending', detail: '' };
      const row = document.createElement('div');
      row.className = `pet-agent-step ${info.status}`;
      const icon = document.createElement('span');
      icon.className = 'pet-agent-step-icon';
      icon.textContent =
        info.status === 'done'
          ? '✓'
          : info.status === 'running'
            ? '⏳'
            : info.status === 'error'
              ? '⚠'
              : info.status === 'skipped'
                ? '–'
                : '○';
      const text = document.createElement('span');
      text.textContent = info.detail ? `${title}: ${info.detail}` : title;
      row.appendChild(icon);
      row.appendChild(text);
      els.petAgentSteps.appendChild(row);
    });
  }

  async function generatePetFromStudioPrompt(refinementNote = '') {
    if (!window.PrismPet || !window.PrismPetAgent || state.pet.isGeneratingPet) return;
    const promptText = els.petAiPromptInput.value.trim();
    const att = state.pet.studioAttachment;
    if (!promptText && !att && !refinementNote) {
      showToast('Enter a character prompt or attach an image/file first');
      els.petAiPromptInput.focus();
      return;
    }

    const styleMode = els.petAiStyleSelect?.value || 'pixel';
    const pictureMode = state.pet.pictureMode || 'transform';

    state.pet.isGeneratingPet = true;
    els.petAiGenerateBtn.disabled = true;
    els.petSaveBtn.disabled = true;
    els.petCancelEditBtn.disabled = true;
    if (els.petRefineBtn) els.petRefineBtn.disabled = true;
    els.petAiStatus.textContent = refinementNote
      ? `✨ Refining ${state.pet.lastAgentSpec?.name || 'your pet'}...`
      : att?.isImage
        ? '✨ AI Pet Agent is inspecting your picture and designing your character...'
        : '✨ AI Pet Agent is designing your character...';
    els.petAiStatus.classList.remove('hidden');

    const stepState = {};
    renderAgentStepProgress(stepState);

    try {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

      const result = await window.PrismPetAgent.runPetAgent({
        prompt: promptText,
        styleMode,
        pictureMode,
        attachment: att,
        previousSpec: refinementNote ? state.pet.lastAgentSpec : null,
        refinementNote,
        runtime: {
          authMode: state.authMode,
          selectedModel: state.selectedModel,
          models: state.models,
          apiKey: state.apiKey,
          accessToken: state.accessToken,
          gcpProjectId: state.gcpProjectId,
          openaiProvider: state.openaiProvider,
          openaiBaseUrl: state.openaiBaseUrl,
          openaiApiKey: state.openaiApiKey,
          guestLive: state.guestLive,
          buildGeminiRequest,
          readSseText,
          analyzeImageAttachment,
          OPENAI_PROVIDERS,
          GEMINI_API_BASE,
        },
        onStep: (stepId, status, detail) => {
          stepState[stepId] = { status, detail };
          renderAgentStepProgress(stepState);
        },
      });

      const finalSpec = result.spec;
      state.pet.lastAgentSpec = finalSpec;
      applySpecToStudio(finalSpec);

      if (els.petRefineRow) {
        els.petRefineRow.classList.remove('hidden');
      }
      if (refinementNote && els.petRefineInput) {
        els.petRefineInput.value = '';
      }
      els.petAiStatus.textContent = `Created ${finalSpec.name} (${finalSpec.species}) via ${result.sourceLabel}.`;
    } catch {
      els.petAiStatus.textContent = 'Generation failed. Your reference is still here. Try again.';
    } finally {
      els.petAiGenerateBtn.disabled = false;
      els.petSaveBtn.disabled = false;
      els.petCancelEditBtn.disabled = false;
      if (els.petRefineBtn) els.petRefineBtn.disabled = false;
      state.pet.isGeneratingPet = false;
    }
  }

  function getStudioPetSpec() {
    const selectedSpecies = els.petSpeciesSelect.value;
    const custom = selectedSpecies === 'custom';
    const species = custom ? els.petCustomTypeInput.value.trim() || 'custom buddy' : selectedSpecies;
    const generated = state.pet.studioGenerated;
    const body = generated || (custom ? window.PrismPet.parsePetFromPrompt(`make a ${species} pet`) : {});
    return window.PrismPet.normalizePetSpec({
      ...body,
      name: els.petNameInput.value,
      species,
      emoji: custom ? els.petCustomEmojiInput.value.trim() || (generated ? '' : body.emoji) : '',
      styleMode: els.petAiStyleSelect?.value || body.styleMode || 'stylized',
      primaryColor: els.petColorPrimary.value,
      secondaryColor: els.petColorSecondary.value,
      accentColor: els.petColorAccent.value,
      eyeStyle: els.petEyeSelect.value,
      accessory: els.petAccessorySelect.value,
      personality: els.petPersonalityInput.value,
      customGifUrl: state.pet.uploadedGifUrl || '',
    });
  }

  function updatePetStudioPreview() {
    if (!window.PrismPet || !els.petPreviewGif) return;
    const spec = getStudioPetSpec();
    const anim = state.pet.studioAnim || 'idle';
    const previewBox = els.petPreviewGif.closest('.pet-preview-box');

    if (anim === 'sheet' && window.PrismPet.buildCodexSpriteSheet) {
      const atlas = window.PrismPet.buildCodexSpriteSheet(spec, { encodeDataUrl: true });
      if (previewBox) previewBox.classList.add('sheet-mode');
      els.petPreviewGif.alt = `${spec.name} V2 Sprite Sheet (${atlas.qa.width}×${atlas.qa.height})`;
      els.petPreviewGif.src = atlas.dataUrl;
      return;
    }

    if (previewBox) previewBox.classList.remove('sheet-mode');
    const gifs = window.PrismPet.generatePetGifs(spec);
    const gifUrl = gifs[anim] || gifs.idle;
    els.petPreviewGif.alt = `${spec.name}, ${spec.species}, ${anim} preview`;
    els.petPreviewGif.src = gifUrl;
    if (els.petDownloadGifBtn) {
      els.petDownloadGifBtn.href = gifUrl;
      els.petDownloadGifBtn.download = `${spec.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${anim}.gif`;
    }
  }

  function saveCustomPetFromStudio() {
    if (!window.PrismPet || state.pet.isGeneratingPet) return;
    const spec = getStudioPetSpec();
    const editingPetId = state.pet.editingPetId;
    if (editingPetId) {
      if (!state.pet.customPets.some((pet) => pet.id === editingPetId)) {
        finishPetEdit();
        selectPetTab('gallery');
        showToast('This pet was removed from your collection.');
        return;
      }
      spec.id = editingPetId;
      const updatedPets = state.pet.customPets.map((pet) => pet.id === spec.id ? spec : pet);
      if (!persistCustomPets(updatedPets)) return;
      finishPetEdit();
      if (state.pet.activePetId === spec.id) {
        renderPetStage();
        renderActiveChat();
      }
      selectPetTab('gallery');
      showToast(`Saved changes to ${spec.name}.`);
      return;
    }
    if (!persistCustomPets([spec, ...state.pet.customPets])) return;
    resetPetStudio();
    selectActivePet(spec.id);
    closeModal('pet-modal');
  }

  function resetPetStudio() {
    state.pet.uploadedGifUrl = '';
    state.pet.studioGenerated = null;
    state.pet.lastAgentSpec = null;
    state.pet.studioAttachment = null;
    els.petGifUpload.value = '';
    els.petAiPromptInput.value = '';
    els.petAiStatus.classList.add('hidden');
    if (els.petAgentSteps) els.petAgentSteps.classList.add('hidden');
    if (els.petRefineRow) els.petRefineRow.classList.add('hidden');
    if (els.petRefineInput) els.petRefineInput.value = '';
    renderPetStudioAttachmentPreview();
  }

  function addGeneratedPet(rawSpec, activateNow = false) {
    if (!window.PrismPet) return null;
    const spec = window.PrismPet.normalizePetSpec(rawSpec);
    const existing = state.pet.customPets.find(
      (p) => p.name.toLowerCase() === spec.name.toLowerCase() && p.species === spec.species
    );
    const saved = existing || spec;
    if (!existing && !persistCustomPets([saved, ...state.pet.customPets])) return null;
    if (activateNow) {
      selectActivePet(saved.id);
    } else {
      renderPetGallery();
      showToast(`Added ${saved.name} to My Pets!`);
    }
    return saved;
  }

  async function renderChatPetCards(bodyEl, markdownText, prevUserMsg = null) {
    if (!window.PrismPet) return;
    const regex = /```(pet-character|json)\s*([\s\S]*?)```/gi;
    let match;
    const renderedRawBlocks = [];

    while ((match = regex.exec(markdownText)) !== null) {
      try {
        const tag = (match[1] || '').toLowerCase();
        const rawBlock = match[2].trim();
        const parsed = parseLoosePetJson(rawBlock);
        if (!parsed || typeof parsed !== 'object') continue;
        if (
          tag === 'json' &&
          !(parsed.name && (parsed.species || parsed.svgMarkup || Array.isArray(parsed.shapes) || parsed.primaryColor))
        ) {
          continue;
        }

        renderedRawBlocks.push({ tag, rawBlock });
        const spec = window.PrismPet.normalizePetSpec(parsed);
        const imgAtt = prevUserMsg?.attachments?.find(a => a.mimeType?.startsWith('image/') && a.previewUrl);
        if (parsed.builtin && !imgAtt) {
          const local = window.PrismPet.parsePetFromPrompt(prevUserMsg?.text || spec.species);
          if (local.emoji) Object.assign(spec, { emoji: local.emoji, species: local.species, svgMarkup: '', shapes: [] });
        }
        if (parsed.useReference && imgAtt) {
          const { spriteDataUrl } = await analyzeImageAttachment(imgAtt.previewUrl);
          if (spriteDataUrl) Object.assign(spec, { spriteDataUrl, svgMarkup: '', addFace: false });
        }
        if (spec.svgMarkup || spec.spriteDataUrl) await window.PrismPet.preloadPetSprite(spec);
        const gifs = window.PrismPet.generatePetGifs(spec);
        let currentAnim = 'idle';

        const card = document.createElement('div');
        card.className = 'chat-pet-card';

        const gifWrap = document.createElement('div');
        gifWrap.className = 'chat-pet-gif-wrap';
        const img = document.createElement('img');
        img.src = gifs.idle;
        img.alt = spec.name;
        gifWrap.appendChild(img);

        const dlLink = document.createElement('a');
        dlLink.className = 'link-btn';
        dlLink.href = gifs.idle;
        dlLink.download = `${spec.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-idle.gif`;
        dlLink.textContent = 'Download GIF';

        const info = document.createElement('div');
        info.className = 'chat-pet-info';

        const title = document.createElement('div');
        title.className = 'chat-pet-title';
        title.textContent = `🐾 ${spec.name}`;
        const spBadge = document.createElement('span');
        spBadge.className = 'model-badge free';
        spBadge.textContent = spec.species;
        title.appendChild(spBadge);

        const desc = document.createElement('div');
        desc.className = 'chat-pet-desc';
        desc.textContent = spec.personality;

        const animBar = document.createElement('div');
        animBar.className = 'pet-anim-pills';
        animBar.style.justifyContent = 'flex-start';

        window.PrismPet.ANIM_STATES.forEach((st) => {
          const pill = document.createElement('button');
          pill.type = 'button';
          pill.className = `pet-anim-pill${st === 'idle' ? ' active' : ''}`;
          pill.textContent = st.charAt(0).toUpperCase() + st.slice(1);
          pill.addEventListener('click', () => {
            currentAnim = st;
            img.src = gifs[st];
            dlLink.href = gifs[st];
            dlLink.download = `${spec.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${st}.gif`;
            animBar.querySelectorAll('.pet-anim-pill').forEach((p) => p.classList.toggle('active', p === pill));
          });
          animBar.appendChild(pill);
        });

        const actions = document.createElement('div');
        actions.className = 'chat-pet-actions';

        const alreadyAdded = state.pet.customPets.some(
          (p) => p.name.toLowerCase() === spec.name.toLowerCase() && p.species === spec.species
        );

        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = `dot-btn${alreadyAdded ? ' approve' : ''}`;
        addBtn.textContent = alreadyAdded ? '✓ Added to My Pets' : '➕ Add to My Pets';
        addBtn.addEventListener('click', () => {
          if (!addGeneratedPet(spec, false)) return;
          addBtn.className = 'dot-btn approve';
          addBtn.textContent = '✓ Added to My Pets';
        });

        const useBtn = document.createElement('button');
        useBtn.type = 'button';
        useBtn.className = 'dot-btn';
        useBtn.textContent = 'Use Now';
        useBtn.addEventListener('click', () => {
          if (!addGeneratedPet(spec, true)) return;
          addBtn.className = 'dot-btn approve';
          addBtn.textContent = '✓ Added to My Pets';
        });

        const studioBtn = document.createElement('button');
        studioBtn.type = 'button';
        studioBtn.className = 'dot-btn';
        studioBtn.textContent = 'Edit in Studio';
        studioBtn.addEventListener('click', async () => {
          let attachment;
          if (imgAtt?.previewUrl) {
            try {
              const reference = await preparePetReference(imgAtt.previewUrl);
              attachment = {
                name: imgAtt.name || 'chat-image.png',
                ...reference,
              };
            } catch {
              // ignore
            }
          }
          if ((spec.svgMarkup || spec.spriteDataUrl) && window.PrismPet.preloadPetSprite) {
            await window.PrismPet.preloadPetSprite(spec);
          }
          if (state.pet.isGeneratingPet || state.pet.editingPetId) {
            showToast('Finish your current pet edit or generation first.');
            openPetModal('studio');
            return;
          }
          resetPetStudio();
          if (prevUserMsg?.text) els.petAiPromptInput.value = prevUserMsg.text;
          if (attachment) {
            state.pet.studioAttachment = attachment;
            renderPetStudioAttachmentPreview();
          }
          applySpecToStudio(spec);
          openPetModal('studio');
        });

        actions.appendChild(addBtn);
        actions.appendChild(useBtn);
        actions.appendChild(studioBtn);
        actions.appendChild(dlLink);

        info.appendChild(title);
        info.appendChild(desc);
        info.appendChild(animBar);
        info.appendChild(actions);

        card.appendChild(gifWrap);
        card.appendChild(info);
        bodyEl.appendChild(card);
      } catch {
        // Ignore malformed JSON blocks
      }
    }

    if (renderedRawBlocks.length > 0) {
      bodyEl.querySelectorAll('.code-block-wrap').forEach((wrap) => {
        const headerLang = wrap.querySelector('.code-block-header span')?.textContent.trim().toLowerCase() || '';
        const codeText = wrap.querySelector('pre code')?.textContent.trim() || '';
        const matchesRendered =
          headerLang === 'pet-character' ||
          renderedRawBlocks.some((rb) => rb.rawBlock === codeText);
        if (matchesRendered) {
          wrap.style.display = 'none';
        }
      });
    }
  }

  // Boot
  init();
})();
