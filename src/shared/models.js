(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.TubeFolders = root.TubeFolders || {};
  Object.assign(root.TubeFolders, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SCHEMA_VERSION = 1;

  const DONATE_WALLETS = [
    { id: 'btc', label: 'BTC', network: 'BTC', address: 'bc1q67htlnx5xslwwch5dqr6fngsarsan03mhvqez4' },
    { id: 'eth', label: 'ETH', network: 'ETH', address: '0xC7Fc76915e8ffc8430278BFc743F562C088BaaF5' },
    { id: 'usdt', label: 'USDT', network: 'TRX', address: 'TPDjNpzajhWBLVFXhTPGByCttB8aUYJ323' }
  ];

  const FOLDER_COLORS = [
    '#ff4e45',
    '#ff7043',
    '#ff8a00',
    '#f5c518',
    '#8bc34a',
    '#2ba640',
    '#00bfa5',
    '#00acc1',
    '#3ea6ff',
    '#5c6bc0',
    '#7c6cff',
    '#ab47bc',
    '#e040fb',
    '#ff6b9d',
    '#ec407a',
    '#8d6e63',
    '#78909c',
    '#90a4ae',
    '#ffd54f',
    '#26a69a'
  ];

  const FOLDER_ICONS = [
    '📁', '📂', '⭐', '🔥', '❤️', '✨', '🎮', '🕹️',
    '💻', '⌨️', '🤖', '🧠', '🎵', '🎧', '🎸', '🎬',
    '📺', '📷', '📚', '🎓', '🔬', '🧪', '🚀', '⚡',
    '🏋️', '⚽', '🏆', '🍳', '🍕', '☕', '✈️', '🌍',
    '🚗', '🎨', '✏️', '🎭', '📰', '🎙️', '💼', '📈',
    '💰', '🏠', '🌱', '🐾', '🛠️', '🧩', '🔔', '🌙'
  ];

  function normalizeFolderColor(color, fallback) {
    const defaultColor = typeof fallback === 'string' && fallback ? fallback : FOLDER_COLORS[0];
    if (typeof color !== 'string') return defaultColor;
    const raw = color.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toLowerCase();
    const shortMatch = raw.match(/^#([0-9a-fA-F]{3})$/);
    if (shortMatch) {
      const [r, g, b] = shortMatch[1].toLowerCase().split('');
      return `#${r}${r}${g}${g}${b}${b}`;
    }
    return defaultColor;
  }

  function normalizeFolderIcon(icon, fallback) {
    const def = typeof fallback === 'string' && fallback ? fallback : '📁';
    if (typeof icon !== 'string') return def;
    const trimmed = icon.trim();
    if (!trimmed) return def;
    return Array.from(trimmed).slice(0, 6).join('');
  }

  function resolveUiTheme(themeMode, prefersLight) {
    if (themeMode === 'light') return 'light';
    if (themeMode === 'auto') return prefersLight ? 'light' : 'dark';
    return 'dark';
  }

  function normalizeGitHubRepo(input) {
    if (typeof input !== 'string') return null;
    let clean = input.trim();
    if (!clean) return null;
    if (/^https?:\/\//i.test(clean)) {
      try {
        const u = new URL(clean);
        if (!/(^|\.)github\.com$/i.test(u.hostname)) return null;
        clean = u.pathname.replace(/^\/+|\/+$/g, '');
      } catch {
        return null;
      }
    } else {
      clean = clean.replace(/^github\.com\//i, '').replace(/^\/+|\/+$/g, '');
    }
    const parts = clean.split('/').filter(Boolean);
    if (parts.length < 2) return null;
    const owner = parts[0];
    const repo = parts[1].replace(/\.git$/i, '');
    if (!/^[A-Za-z0-9._-]+$/.test(owner) || !/^[A-Za-z0-9._-]+$/.test(repo)) return null;
    return `${owner}/${repo}`;
  }

  function compareSemver(a, b) {
    const parse = (ver) =>
      String(ver || '0')
        .trim()
        .replace(/^v/i, '')
        .split('-')[0]
        .split('.')
        .slice(0, 4)
        .map((n) => {
          const num = parseInt(n, 10);
          return Number.isFinite(num) ? num : 0;
        });
    const pa = parse(a);
    const pb = parse(b);
    const len = Math.max(pa.length, pb.length, 3);
    for (let i = 0; i < len; i++) {
      const va = pa[i] || 0;
      const vb = pb[i] || 0;
      if (va < vb) return -1;
      if (va > vb) return 1;
    }
    return 0;
  }

  function sanitizeHttpUrl(url) {
    if (typeof url !== 'string') return '';
    const clean = url.trim();
    return /^https?:\/\//i.test(clean) ? clean : '';
  }

  function evaluateReleaseUpdate(currentVersion, releasePayload) {
    if (!releasePayload || typeof releasePayload !== 'object' || !releasePayload.tag_name) {
      return null;
    }
    const latestVersion = String(releasePayload.tag_name).trim().replace(/^v/i, '');
    const current = String(currentVersion || '0.0.0').trim().replace(/^v/i, '');
    const hasUpdate = compareSemver(latestVersion, current) > 0;
    const assets = Array.isArray(releasePayload.assets) ? releasePayload.assets : [];
    const zipAsset = assets.find(
      (a) =>
        a &&
        sanitizeHttpUrl(a.browser_download_url) &&
        /\.zip$/i.test(a.name || a.browser_download_url)
    );
    const releaseUrl = sanitizeHttpUrl(releasePayload.html_url);
    const zipUrl =
      (zipAsset && sanitizeHttpUrl(zipAsset.browser_download_url)) ||
      sanitizeHttpUrl(releasePayload.zipball_url) ||
      releaseUrl;
    return {
      hasUpdate,
      currentVersion: current,
      latestVersion,
      releaseUrl,
      zipUrl,
      publishedAt: releasePayload.published_at || '',
      notes: typeof releasePayload.body === 'string' ? releasePayload.body : ''
    };
  }

  const SUPPORTED_LANGUAGES = new Set([
    'ru', 'en', 'es', 'pt', 'de', 'fr', 'it', 'tr', 'pl', 'uk', 'ja', 'ko', 'zh', 'hi'
  ]);

  function normalizeLanguageCode(code) {
    if (!code || typeof code !== 'string') return 'ru';
    const clean = code.trim().replace(/_/g, '-').toLowerCase();
    if (SUPPORTED_LANGUAGES.has(clean)) return clean;
    const base = clean.split('-')[0];
    if (SUPPORTED_LANGUAGES.has(base)) return base;
    return 'ru';
  }

  const STARTER_PRESETS = [
    {
      ru: 'Технологии',
      en: 'Tech & Dev',
      names: {
        ru: 'Технологии',
        en: 'Tech & Dev',
        es: 'Tecnología',
        pt: 'Tecnologia',
        de: 'Technik',
        fr: 'Tech & Dev',
        it: 'Tecnologia',
        tr: 'Teknoloji',
        pl: 'Technologia',
        uk: 'Технології',
        ja: 'テクノロジー',
        ko: '테크・개발',
        zh: '科技数码',
        hi: 'टेक्नोलॉजी'
      },
      icon: '💻',
      color: '#3ea6ff',
      keywords: 'tech, dev, code, programming, software, gadget, гаджет, техно, прогр, разработ'
    },
    {
      ru: 'Игры',
      en: 'Gaming',
      names: {
        ru: 'Игры',
        en: 'Gaming',
        es: 'Juegos',
        pt: 'Jogos',
        de: 'Gaming',
        fr: 'Jeux vidéo',
        it: 'Gaming',
        tr: 'Oyun',
        pl: 'Gry',
        uk: 'Ігри',
        ja: 'ゲーム',
        ko: '게임',
        zh: '游戏',
        hi: 'गेमिंग'
      },
      icon: '🎮',
      color: '#7c6cff',
      keywords: 'game, gaming, play, esports, игр, гейм, стрим'
    },
    {
      ru: 'Музыка',
      en: 'Music',
      names: {
        ru: 'Музыка',
        en: 'Music',
        es: 'Música',
        pt: 'Música',
        de: 'Musik',
        fr: 'Musique',
        it: 'Musica',
        tr: 'Müzik',
        pl: 'Muzyka',
        uk: 'Музика',
        ja: '音楽',
        ko: '음악',
        zh: '音乐',
        hi: 'संगीत'
      },
      icon: '🎵',
      color: '#ff4e45',
      keywords: 'music, vevo, records, sound, audio, музык, трек'
    },
    {
      ru: 'Обучение',
      en: 'Education',
      names: {
        ru: 'Обучение',
        en: 'Education',
        es: 'Educación',
        pt: 'Educação',
        de: 'Bildung',
        fr: 'Éducation',
        it: 'Istruzione',
        tr: 'Eğitim',
        pl: 'Edukacja',
        uk: 'Навчання',
        ja: '教育・学習',
        ko: '교육・학습',
        zh: '教育科普',
        hi: 'शिक्षा'
      },
      icon: '📚',
      color: '#2ba640',
      keywords: 'science, learn, academy, course, tutorial, наук, обучен, лекц, урок'
    },
    {
      ru: 'Подкасты',
      en: 'Podcasts',
      names: {
        ru: 'Подкасты',
        en: 'Podcasts',
        es: 'Podcasts',
        pt: 'Podcasts',
        de: 'Podcasts',
        fr: 'Podcasts',
        it: 'Podcast',
        tr: 'Podcast',
        pl: 'Podcasty',
        uk: 'Подкасти',
        ja: 'ポッドキャスト',
        ko: '팟캐스트',
        zh: '播客访谈',
        hi: 'पॉडकास्ट'
      },
      icon: '🎙️',
      color: '#ff8a00',
      keywords: 'podcast, talk, interview, подкаст, интервью, шоу'
    },
    {
      ru: 'Новости',
      en: 'News',
      names: {
        ru: 'Новости',
        en: 'News',
        es: 'Noticias',
        pt: 'Notícias',
        de: 'Nachrichten',
        fr: 'Actualités',
        it: 'Notizie',
        tr: 'Haberler',
        pl: 'Wiadomości',
        uk: 'Новини',
        ja: 'ニュース',
        ko: '뉴스',
        zh: '新闻资讯',
        hi: 'समाचार'
      },
      icon: '📰',
      color: '#f5c518',
      keywords: 'news, report, media, новост, медиа'
    },
    {
      ru: 'Кино',
      en: 'Movies',
      names: {
        ru: 'Кино',
        en: 'Movies',
        es: 'Cine',
        pt: 'Filmes',
        de: 'Filme',
        fr: 'Cinéma',
        it: 'Cinema',
        tr: 'Sinema',
        pl: 'Kino',
        uk: 'Кіно',
        ja: '映画',
        ko: '영화',
        zh: '影视',
        hi: 'फिल्में'
      },
      icon: '🎬',
      color: '#e040fb',
      keywords: 'movie, cinema, film, trailer, кино, фильм, сериал'
    }
  ];

  const DEFAULT_SETTINGS = {
    language: 'ko',
    multiFolderMode: false,
    hideFolderedInSidebar: false,
    showSidebarFolders: true,
    showFeedFilterBar: true,
    showChannelBadges: true,
    autoOpenPickerOnSubscribe: true,
    autoApplyRulesOnSync: true,
    hideShortsInFeed: false,
    hideWatchedInFeed: false,
    hideLiveAndPremieres: false,
    hideMutedInFeed: true,
    durationFilter: 'all',
    showHomeAndSearchBadges: true,
    enablePlaylistFilter: true,
    uiTheme: 'dark',
    githubRepo: '',
    resetFilterOnVisit: false,
    autoLoadFeed: true,
    autoSyncIntervalHours: 24,
    cloudSyncEnabled: false,
    activeFilterFolderId: null
  };

  function createDefaultState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      settings: { ...DEFAULT_SETTINGS },
      folders: [],
      channels: {},
      folderChannels: {},
      aliases: {},
      autoRules: [],
      lastSyncAt: null,
      lastSyncError: null,
      cloudUpdatedAt: 0
    };
  }

  function cloneState(state) {
    return JSON.parse(JSON.stringify(state || createDefaultState()));
  }

  function safeDecodeURIComponent(value) {
    if (typeof value !== 'string') return '';
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }

  function isSafeKey(key) {
    return typeof key === 'string' && key.length > 0 && key !== '__proto__' && key !== 'constructor' && key !== 'prototype';
  }

  function parseChannelIdentifier(input) {
    if (!input || typeof input !== 'string') return null;
    let raw = input.trim();
    if (!raw) return null;

    // Bare channel ID: UC... (typically 24 chars, UC + 22 base64url chars)
    if (/^UC[A-Za-z0-9_-]{18,}$/.test(raw)) {
      return {
        key: raw,
        channelId: raw,
        handle: null,
        customPath: null,
        url: 'https://www.youtube.com/channel/' + raw
      };
    }

    // Bare @handle
    if (raw.startsWith('@') && !raw.includes('/')) {
      const cleanHandle = '@' + safeDecodeURIComponent(raw.slice(1)).trim();
      if (cleanHandle.length < 2) return null;
      const normalizedHandle = cleanHandle.toLowerCase();
      return {
        key: normalizedHandle,
        channelId: null,
        handle: normalizedHandle,
        customPath: null,
        url: 'https://www.youtube.com/' + encodeURI(cleanHandle)
      };
    }

    // Parse full or relative URL
    let pathname = '';
    try {
      if (/^https?:\/\//i.test(raw)) {
        const u = new URL(raw);
        if (!/(^|\.)youtube\.com$/i.test(u.hostname) && !/(^|\.)youtu\.be$/i.test(u.hostname)) {
          return null;
        }
        pathname = u.pathname;
      } else if (/^(www\.)?youtube\.com\//i.test(raw)) {
        const u = new URL('https://' + raw);
        pathname = u.pathname;
      } else {
        const withoutQuery = raw.split(/[?#]/)[0];
        pathname = withoutQuery.startsWith('/') ? withoutQuery : '/' + withoutQuery;
      }
    } catch {
      return null;
    }

    const segments = pathname.split('/').filter(Boolean);
    if (segments.length === 0) return null;

    const first = safeDecodeURIComponent(segments[0]);

    // /channel/UC...
    if (first.toLowerCase() === 'channel' && segments[1]) {
      const id = safeDecodeURIComponent(segments[1]).trim();
      if (/^UC[A-Za-z0-9_-]{10,}$/.test(id)) {
        return {
          key: id,
          channelId: id,
          handle: null,
          customPath: null,
          url: 'https://www.youtube.com/channel/' + id
        };
      }
      return null;
    }

    // /@handle
    if (first.startsWith('@') && first.length > 1) {
      const cleanHandle = first.toLowerCase();
      return {
        key: cleanHandle,
        channelId: null,
        handle: cleanHandle,
        customPath: null,
        url: 'https://www.youtube.com/' + first
      };
    }

    // /c/CustomName
    if (first.toLowerCase() === 'c' && segments[1]) {
      const slug = safeDecodeURIComponent(segments[1]).trim().toLowerCase();
      if (!slug) return null;
      const customPath = 'c:' + slug;
      return {
        key: customPath,
        channelId: null,
        handle: null,
        customPath,
        url: 'https://www.youtube.com/c/' + encodeURIComponent(segments[1])
      };
    }

    // /user/Username
    if (first.toLowerCase() === 'user' && segments[1]) {
      const slug = safeDecodeURIComponent(segments[1]).trim().toLowerCase();
      if (!slug) return null;
      const customPath = 'user:' + slug;
      return {
        key: customPath,
        channelId: null,
        handle: null,
        customPath,
        url: 'https://www.youtube.com/user/' + encodeURIComponent(segments[1])
      };
    }

    return null;
  }

  function normalizeChannelInput(item) {
    if (!item) return null;
    if (typeof item === 'string') {
      const parsed = parseChannelIdentifier(item);
      if (!parsed) return null;
      return {
        key: parsed.key,
        channelId: parsed.channelId,
        handle: parsed.handle,
        customPath: parsed.customPath,
        url: parsed.url,
        title: parsed.handle || parsed.channelId || parsed.key,
        avatar: '',
        subscribed: true
      };
    }

    const fromChannelId = item.channelId ? parseChannelIdentifier(item.channelId) : null;
    const fromUrl = item.url ? parseChannelIdentifier(item.url) : null;
    const fromHandle = item.handle ? parseChannelIdentifier(item.handle) : null;
    const fromKey = item.key ? parseChannelIdentifier(item.key) : null;

    const channelId =
      (fromChannelId && fromChannelId.channelId) ||
      (fromUrl && fromUrl.channelId) ||
      (fromKey && fromKey.channelId) ||
      null;

    const handle =
      (fromHandle && fromHandle.handle) ||
      (fromUrl && fromUrl.handle) ||
      (fromKey && fromKey.handle) ||
      null;

    const customPath =
      (fromUrl && fromUrl.customPath) ||
      (fromKey && fromKey.customPath) ||
      (item.customPath ? String(item.customPath).toLowerCase() : null) ||
      null;

    const key = channelId || handle || customPath;
    if (!isSafeKey(key)) return null;

    const url =
      (fromHandle && fromHandle.url) ||
      (fromUrl && fromUrl.url) ||
      (fromChannelId && fromChannelId.url) ||
      ('https://www.youtube.com/' + (channelId ? 'channel/' + channelId : handle || ''));

    return {
      key,
      channelId,
      handle,
      customPath,
      url,
      title: typeof item.title === 'string' && item.title.trim() ? item.title.trim() : (handle || channelId || key),
      avatar: typeof item.avatar === 'string' ? item.avatar.trim() : '',
      subscribed: item.subscribed !== undefined ? Boolean(item.subscribed) : true
    };
  }

  function resolveChannelKey(state, candidate) {
    if (!state || !candidate) return null;

    const identifiers = [];
    if (typeof candidate === 'string') {
      if (isSafeKey(candidate)) identifiers.push(candidate);
      const parsed = parseChannelIdentifier(candidate);
      if (parsed) {
        if (parsed.channelId) identifiers.push(parsed.channelId);
        if (parsed.handle) identifiers.push(parsed.handle);
        if (parsed.customPath) identifiers.push(parsed.customPath);
        if (parsed.key) identifiers.push(parsed.key);
      }
    } else if (typeof candidate === 'object') {
      const norm = normalizeChannelInput(candidate);
      if (norm) {
        if (norm.channelId) identifiers.push(norm.channelId);
        if (norm.handle) identifiers.push(norm.handle);
        if (norm.customPath) identifiers.push(norm.customPath);
        if (norm.key) identifiers.push(norm.key);
      }
      if (candidate.url) {
        const parsedUrl = parseChannelIdentifier(candidate.url);
        if (parsedUrl) {
          if (parsedUrl.channelId) identifiers.push(parsedUrl.channelId);
          if (parsedUrl.handle) identifiers.push(parsedUrl.handle);
          if (parsedUrl.customPath) identifiers.push(parsedUrl.customPath);
        }
      }
    }

    const seen = new Set();
    for (const id of identifiers) {
      if (!isSafeKey(id) || seen.has(id)) continue;
      seen.add(id);
      if (state.channels[id]) return id;
      const aliased = state.aliases && state.aliases[id];
      if (isSafeKey(aliased) && state.channels[aliased]) return aliased;
    }

    // Secondary scan across channels for handle/channelId/customPath match
    for (const [k, ch] of Object.entries(state.channels)) {
      if (!ch) continue;
      for (const id of seen) {
        if (ch.channelId === id || ch.handle === id || ch.customPath === id) {
          return k;
        }
      }
    }

    return null;
  }

  function replaceChannelKeyInFolders(state, oldKey, newKey) {
    if (!oldKey || !newKey || oldKey === newKey) return;
    for (const folderId of Object.keys(state.folderChannels)) {
      const list = state.folderChannels[folderId];
      if (!Array.isArray(list)) continue;
      let changed = false;
      const next = [];
      const seen = new Set();
      for (const item of list) {
        const mapped = item === oldKey ? newKey : item;
        if (item === oldKey) changed = true;
        if (!seen.has(mapped)) {
          seen.add(mapped);
          next.push(mapped);
        }
      }
      if (changed) {
        state.folderChannels[folderId] = next;
      }
    }
  }

  function registerAliases(state, channel) {
    if (!channel || !isSafeKey(channel.key)) return;
    state.aliases = state.aliases || {};
    if (channel.handle && channel.handle !== channel.key && isSafeKey(channel.handle)) {
      state.aliases[channel.handle] = channel.key;
    }
    if (channel.customPath && channel.customPath !== channel.key && isSafeKey(channel.customPath)) {
      state.aliases[channel.customPath] = channel.key;
    }
    if (channel.channelId && channel.channelId !== channel.key && isSafeKey(channel.channelId)) {
      state.aliases[channel.channelId] = channel.key;
    }
  }

  function upsertOneChannel(state, rawItem, now) {
    const norm = normalizeChannelInput(rawItem);
    if (!norm) return null;

    const existingKeys = new Set();
    const byKey = resolveChannelKey(state, norm);
    if (byKey) existingKeys.add(byKey);
    if (norm.channelId) {
      const k1 = resolveChannelKey(state, norm.channelId);
      if (k1) existingKeys.add(k1);
    }
    if (norm.handle) {
      const k2 = resolveChannelKey(state, norm.handle);
      if (k2) existingKeys.add(k2);
    }
    if (norm.customPath) {
      const k3 = resolveChannelKey(state, norm.customPath);
      if (k3) existingKeys.add(k3);
    }

    // Prefer UC... key if any record or incoming item has a channelId
    let canonicalKey = norm.key;
    let firstSeenAt = typeof rawItem.firstSeenAt === 'number' ? rawItem.firstSeenAt : now;
    let merged = {
      ...norm,
      muted: rawItem.muted !== undefined ? Boolean(rawItem.muted) : false,
      note: typeof rawItem.note === 'string' ? rawItem.note : '',
      lastVideoAt: typeof rawItem.lastVideoAt === 'number' ? rawItem.lastVideoAt : null,
      firstSeenAt,
      updatedAt: now
    };

    for (const oldKey of existingKeys) {
      const old = state.channels[oldKey];
      if (!old) continue;
      if (typeof old.firstSeenAt === 'number' && old.firstSeenAt < firstSeenAt) {
        firstSeenAt = old.firstSeenAt;
        merged.firstSeenAt = firstSeenAt;
      }
      if (rawItem.muted === undefined && old.muted) {
        merged.muted = true;
      }
      if (rawItem.note === undefined && typeof old.note === 'string' && old.note) {
        merged.note = old.note;
      }
      if (rawItem.lastVideoAt === undefined && typeof old.lastVideoAt === 'number') {
        merged.lastVideoAt = old.lastVideoAt;
      }
      if (typeof old.lastVideoAt === 'number' && typeof merged.lastVideoAt === 'number' && old.lastVideoAt > merged.lastVideoAt) {
        merged.lastVideoAt = old.lastVideoAt;
      }
      if (old.channelId && !merged.channelId) {
        merged.channelId = old.channelId;
      }
      if (old.handle && !merged.handle) {
        merged.handle = old.handle;
      }
      if (old.customPath && !merged.customPath) {
        merged.customPath = old.customPath;
      }
      if (!merged.avatar && old.avatar) {
        merged.avatar = old.avatar;
      }
      // Prefer real display title over placeholder handle/ID
      const isNormTitlePlaceholder =
        !merged.title || merged.title === merged.handle || merged.title === merged.channelId || merged.title === merged.key;
      if (isNormTitlePlaceholder && old.title) {
        merged.title = old.title;
      }
      if (!merged.url && old.url) {
        merged.url = old.url;
      } else if (old.handle && merged.url && merged.url.includes('/channel/')) {
        // Keep friendly @handle URL if available, or either works
      }
    }

    canonicalKey = merged.channelId || merged.handle || merged.customPath || canonicalKey;
    merged.key = canonicalKey;

    for (const oldKey of existingKeys) {
      if (oldKey !== canonicalKey) {
        replaceChannelKeyInFolders(state, oldKey, canonicalKey);
        delete state.channels[oldKey];
        if (isSafeKey(oldKey)) {
          state.aliases[oldKey] = canonicalKey;
        }
      }
    }

    state.channels[canonicalKey] = merged;
    registerAliases(state, merged);
    return canonicalKey;
  }

  function upsertChannels(prevState, discoveredList, options) {
    const state = cloneState(prevState);
    const opts = options || {};
    const now = Date.now();
    const discoveredKeys = new Set();

    if (Array.isArray(discoveredList)) {
      for (const item of discoveredList) {
        const key = upsertOneChannel(state, item, now);
        if (key) discoveredKeys.add(key);
      }
    }

    if (opts.markMissingUnsubscribed && discoveredKeys.size > 0) {
      for (const [key, ch] of Object.entries(state.channels)) {
        if (!discoveredKeys.has(key)) {
          ch.subscribed = false;
        }
      }
    }

    if (opts.updateSyncTimestamp) {
      state.lastSyncAt = now;
    }

    return state;
  }

  function generateFolderId() {
    return 'fld_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function normalizeFolderOrder(folders) {
    return folders
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.createdAt ?? 0) - (b.createdAt ?? 0))
      .map((f, idx) => ({ ...f, order: idx }));
  }

  function createFolder(prevState, payload) {
    const state = cloneState(prevState);
    const name = payload && typeof payload.name === 'string' ? payload.name.trim() : '';
    if (!name) {
      throw new Error('Folder name cannot be empty');
    }

    const id = payload.id && isSafeKey(payload.id) ? payload.id : generateFolderId();
    const fallbackColor = FOLDER_COLORS[state.folders.length % FOLDER_COLORS.length];
    const color = normalizeFolderColor(payload && payload.color, fallbackColor);
    const icon = normalizeFolderIcon(payload && payload.icon, '📁');
    const rawParentId =
      payload.parentId && isSafeKey(payload.parentId) && payload.parentId !== id && state.folders.some((f) => f.id === payload.parentId)
        ? payload.parentId
        : null;

    const folder = {
      id,
      name,
      color,
      icon,
      parentId: rawParentId,
      collapsed: false,
      order: state.folders.length,
      createdAt: Date.now()
    };

    state.folders.push(folder);
    state.folders = normalizeFolderOrder(state.folders);
    state.folderChannels[id] = state.folderChannels[id] || [];
    return { state, folder };
  }

  function getFolderDescendantIds(state, rootFolderId) {
    if (!state || !Array.isArray(state.folders) || !rootFolderId) return [];
    const ids = [];
    const seen = new Set();
    const queue = [rootFolderId];
    while (queue.length > 0) {
      const curr = queue.shift();
      if (!curr || seen.has(curr)) continue;
      if (!state.folders.some((f) => f.id === curr)) continue;
      seen.add(curr);
      ids.push(curr);
      for (const f of state.folders) {
        if (f.parentId === curr && !seen.has(f.id)) {
          queue.push(f.id);
        }
      }
    }
    return ids;
  }

  function getOrderedFolderTree(state) {
    if (!state || !Array.isArray(state.folders)) return [];
    const folderSet = new Set(state.folders.map((f) => f.id));
    const childrenMap = new Map();
    const roots = [];

    for (const f of state.folders) {
      const pid = f.parentId && folderSet.has(f.parentId) && f.parentId !== f.id ? f.parentId : null;
      if (!pid) {
        roots.push(f);
      } else {
        if (!childrenMap.has(pid)) childrenMap.set(pid, []);
        childrenMap.get(pid).push(f);
      }
    }

    const out = [];
    const visited = new Set();
    function visit(folder, depth) {
      if (!folder || visited.has(folder.id)) return;
      visited.add(folder.id);
      out.push({ folder, depth });
      const kids = childrenMap.get(folder.id) || [];
      for (const kid of kids) {
        visit(kid, Math.min(depth + 1, 3));
      }
    }

    for (const r of roots) visit(r, 0);
    for (const f of state.folders) {
      if (!visited.has(f.id)) visit(f, 0);
    }
    return out;
  }

  function updateFolder(prevState, folderId, patch) {
    const state = cloneState(prevState);
    const idx = state.folders.findIndex((f) => f.id === folderId);
    if (idx === -1) return state;

    const current = state.folders[idx];
    const next = { ...current };

    if (patch && typeof patch.name === 'string') {
      const trimmed = patch.name.trim();
      if (trimmed) next.name = trimmed;
    }
    if (patch && typeof patch.color === 'string' && patch.color.trim()) {
      next.color = normalizeFolderColor(patch.color, next.color);
    }
    if (patch && typeof patch.icon === 'string' && patch.icon.trim()) {
      next.icon = normalizeFolderIcon(patch.icon, next.icon);
    }
    if (patch && typeof patch.collapsed === 'boolean') {
      next.collapsed = patch.collapsed;
    }
    if (patch && patch.parentId !== undefined) {
      const targetParent = patch.parentId || null;
      if (!targetParent) {
        next.parentId = null;
      } else if (
        targetParent !== folderId &&
        state.folders.some((f) => f.id === targetParent) &&
        !getFolderDescendantIds(state, folderId).includes(targetParent)
      ) {
        next.parentId = targetParent;
      }
    }

    state.folders[idx] = next;
    return state;
  }

  function deleteFolder(prevState, folderId) {
    const state = cloneState(prevState);
    const target = state.folders.find((f) => f.id === folderId);
    const fallbackParent = target ? target.parentId || null : null;
    state.folders = normalizeFolderOrder(
      state.folders
        .filter((f) => f.id !== folderId)
        .map((f) => (f.parentId === folderId ? { ...f, parentId: fallbackParent } : f))
    );
    delete state.folderChannels[folderId];
    if (Array.isArray(state.autoRules)) {
      state.autoRules = state.autoRules.filter((r) => r.folderId !== folderId);
    }
    if (state.settings.activeFilterFolderId === folderId) {
      state.settings.activeFilterFolderId = null;
    }
    return state;
  }

  function reorderFolders(prevState, orderedIds) {
    const state = cloneState(prevState);
    if (!Array.isArray(orderedIds)) return state;
    const orderMap = new Map();
    orderedIds.forEach((id, index) => orderMap.set(id, index));
    state.folders = state.folders
      .map((f) => ({
        ...f,
        order: orderMap.has(f.id) ? orderMap.get(f.id) : 10000 + (f.order ?? 0)
      }))
      .sort((a, b) => a.order - b.order)
      .map((f, idx) => ({ ...f, order: idx }));
    return state;
  }

  function ensureChannelInState(state, channelInput) {
    let key = resolveChannelKey(state, channelInput);
    if (!key && channelInput && typeof channelInput === 'object') {
      key = upsertOneChannel(state, channelInput, Date.now());
    } else if (key && channelInput && typeof channelInput === 'object') {
      key = upsertOneChannel(state, channelInput, Date.now()) || key;
    } else if (!key && typeof channelInput === 'string') {
      key = upsertOneChannel(state, channelInput, Date.now());
    }
    return key;
  }

  function moveChannelToFolder(prevState, channelInput, targetFolderId) {
    const state = cloneState(prevState);
    const key = ensureChannelInState(state, channelInput);
    if (!key) return state;

    if (!state.settings.multiFolderMode) {
      for (const fid of Object.keys(state.folderChannels)) {
        const list = state.folderChannels[fid];
        if (Array.isArray(list)) {
          state.folderChannels[fid] = list.filter((k) => k !== key);
        }
      }
    }

    if (targetFolderId && state.folders.some((f) => f.id === targetFolderId)) {
      const list = Array.isArray(state.folderChannels[targetFolderId])
        ? state.folderChannels[targetFolderId]
        : [];
      if (!list.includes(key)) {
        list.push(key);
      }
      state.folderChannels[targetFolderId] = list;
    }

    return state;
  }

  function removeChannelFromFolder(prevState, channelInput, folderId) {
    const state = cloneState(prevState);
    const key = resolveChannelKey(state, channelInput);
    if (!key) return state;

    if (folderId) {
      if (Array.isArray(state.folderChannels[folderId])) {
        state.folderChannels[folderId] = state.folderChannels[folderId].filter((k) => k !== key);
      }
    } else {
      for (const fid of Object.keys(state.folderChannels)) {
        if (Array.isArray(state.folderChannels[fid])) {
          state.folderChannels[fid] = state.folderChannels[fid].filter((k) => k !== key);
        }
      }
    }
    return state;
  }

  function toggleChannelInFolder(prevState, channelInput, folderId) {
    const state = cloneState(prevState);
    const key = ensureChannelInState(state, channelInput);
    if (!key || !folderId || !state.folders.some((f) => f.id === folderId)) return state;

    const currentList = Array.isArray(state.folderChannels[folderId]) ? state.folderChannels[folderId] : [];
    const alreadyInFolder = currentList.includes(key);

    if (state.settings.multiFolderMode) {
      if (alreadyInFolder) {
        return removeChannelFromFolder(state, key, folderId);
      }
      return moveChannelToFolder(state, key, folderId);
    }

    if (alreadyInFolder) {
      return removeChannelFromFolder(state, key, null);
    }
    return moveChannelToFolder(state, key, folderId);
  }

  function bulkMoveChannels(prevState, channelInputs, targetFolderId) {
    let state = cloneState(prevState);
    if (!Array.isArray(channelInputs)) return state;
    for (const input of channelInputs) {
      state = moveChannelToFolder(state, input, targetFolderId);
    }
    return state;
  }

  function updateSettings(prevState, patch) {
    const state = cloneState(prevState);
    if (!patch || typeof patch !== 'object') return state;
    const allowed = [
      'language',
      'multiFolderMode',
      'hideFolderedInSidebar',
      'showSidebarFolders',
      'showFeedFilterBar',
      'showChannelBadges',
      'autoOpenPickerOnSubscribe',
      'autoApplyRulesOnSync',
      'hideShortsInFeed',
      'hideWatchedInFeed',
      'hideLiveAndPremieres',
      'hideMutedInFeed',
      'durationFilter',
      'showHomeAndSearchBadges',
      'enablePlaylistFilter',
      'uiTheme',
      'githubRepo',
      'resetFilterOnVisit',
      'autoLoadFeed',
      'autoSyncIntervalHours',
      'cloudSyncEnabled',
      'activeFilterFolderId'
    ];
    for (const key of allowed) {
      if (patch[key] !== undefined) {
        if (key === 'language') state.settings[key] = normalizeLanguageCode(patch[key]);
        else if (key === 'uiTheme') {
          state.settings[key] =
            patch[key] === 'light' || patch[key] === 'auto' || patch[key] === 'dark' ? patch[key] : 'dark';
        } else if (key === 'githubRepo') {
          state.settings[key] = typeof patch[key] === 'string' ? patch[key].trim() : '';
        } else {
          state.settings[key] = patch[key];
        }
      }
    }
    return state;
  }

  function setChannelMeta(prevState, channelInput, patch) {
    const state = cloneState(prevState);
    const key = ensureChannelInState(state, channelInput);
    if (!key || !state.channels[key]) return state;
    const ch = { ...state.channels[key] };
    if (patch && typeof patch.muted === 'boolean') {
      ch.muted = patch.muted;
    }
    if (patch && typeof patch.note === 'string') {
      ch.note = patch.note.trim().slice(0, 240);
    }
    if (patch && typeof patch.lastVideoAt === 'number') {
      ch.lastVideoAt = patch.lastVideoAt;
    }
    state.channels[key] = ch;
    return state;
  }

  function updateChannelActivity(prevState, activityMap) {
    const state = cloneState(prevState);
    if (!activityMap || typeof activityMap !== 'object') return state;
    for (const [idOrKey, ts] of Object.entries(activityMap)) {
      if (typeof ts !== 'number' || !Number.isFinite(ts) || ts <= 0) continue;
      const key = resolveChannelKey(state, idOrKey);
      if (key && state.channels[key]) {
        const prevTs = typeof state.channels[key].lastVideoAt === 'number' ? state.channels[key].lastVideoAt : 0;
        state.channels[key].lastVideoAt = Math.max(prevTs, ts);
      }
    }
    return state;
  }

  function purgeUnsubscribedChannels(prevState) {
    const state = cloneState(prevState);
    const removedKeys = new Set();
    for (const [key, ch] of Object.entries(state.channels)) {
      if (ch && ch.subscribed === false) {
        removedKeys.add(key);
        delete state.channels[key];
      }
    }
    if (removedKeys.size > 0) {
      for (const fid of Object.keys(state.folderChannels)) {
        if (Array.isArray(state.folderChannels[fid])) {
          state.folderChannels[fid] = state.folderChannels[fid].filter((k) => !removedKeys.has(k));
        }
      }
      for (const [alias, target] of Object.entries(state.aliases || {})) {
        if (removedKeys.has(target) || removedKeys.has(alias)) {
          delete state.aliases[alias];
        }
      }
    }
    return { state, removedCount: removedKeys.size };
  }

  function applyStarterFolders(prevState, lang) {
    let state = cloneState(prevState);
    const existingNames = new Set(state.folders.map((f) => f.name.trim().toLowerCase()));
    let createdCount = 0;
    const normLang = normalizeLanguageCode(lang);

    for (const preset of STARTER_PRESETS) {
      const name = (preset.names && preset.names[normLang]) || preset.en || preset.ru;
      if (existingNames.has(name.toLowerCase())) continue;
      const res = createFolder(state, {
        name,
        color: preset.color,
        icon: preset.icon
      });
      state = res.state;
      existingNames.add(name.toLowerCase());
      createdCount++;
    }

    return { state, createdCount };
  }

  function generateRuleId() {
    return 'rule_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function addAutoRule(prevState, payload) {
    const state = cloneState(prevState);
    const keyword = payload && typeof payload.keyword === 'string' ? payload.keyword.trim() : '';
    const folderId = payload && payload.folderId;
    if (!keyword || !folderId || !state.folders.some((f) => f.id === folderId)) {
      return state;
    }
    state.autoRules = Array.isArray(state.autoRules) ? state.autoRules : [];
    state.autoRules.push({
      id: generateRuleId(),
      keyword,
      folderId
    });
    return state;
  }

  function deleteAutoRule(prevState, ruleId) {
    const state = cloneState(prevState);
    state.autoRules = (state.autoRules || []).filter((r) => r.id !== ruleId);
    return state;
  }

  function tokenMatchesText(token, haystack) {
    if (!token || !haystack) return false;
    const clean = token.trim().toLowerCase();
    if (!clean) return false;
    if (clean.length <= 3 && /^[a-z0-9]+$/i.test(clean)) {
      const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp('\\b' + escaped + '\\b', 'i').test(haystack);
    }
    return haystack.includes(clean);
  }

  function matchAutoRuleForChannel(state, channel) {
    if (!state || !Array.isArray(state.autoRules) || !channel) return null;
    const validFolderIds = new Set(state.folders.map((f) => f.id));
    const haystack = `${channel.title || ''} ${channel.handle || ''}`.toLowerCase();
    if (!haystack.trim()) return null;

    for (const rule of state.autoRules) {
      if (!rule || !validFolderIds.has(rule.folderId) || !rule.keyword) continue;
      const tokens = rule.keyword.split(',');
      for (const tok of tokens) {
        if (tokenMatchesText(tok, haystack)) {
          return rule.folderId;
        }
      }
    }
    return null;
  }

  function applyAutoRulesToUnsorted(prevState) {
    let state = cloneState(prevState);
    if (!Array.isArray(state.autoRules) || state.autoRules.length === 0) {
      return { state, movedCount: 0 };
    }
    const foldered = getAllFolderedChannelKeys(state);
    let movedCount = 0;

    for (const ch of Object.values(state.channels)) {
      if (!ch || foldered.has(ch.key)) continue;
      const targetFolderId = matchAutoRuleForChannel(state, ch);
      if (targetFolderId) {
        state = moveChannelToFolder(state, ch.key, targetFolderId);
        foldered.add(ch.key);
        movedCount++;
      }
    }

    return { state, movedCount };
  }

  function createSuggestedAutoRules(prevState) {
    let state = cloneState(prevState);
    state.autoRules = Array.isArray(state.autoRules) ? state.autoRules : [];
    const existingByFolder = new Set(state.autoRules.map((r) => r.folderId));
    let addedCount = 0;

    for (const folder of state.folders) {
      if (existingByFolder.has(folder.id)) continue;
      const lowerName = folder.name.trim().toLowerCase();
      const matchedPreset = STARTER_PRESETS.find((p) => {
        const variants = Object.values(p.names || { ru: p.ru, en: p.en }).map((v) => v.toLowerCase());
        return variants.some((v) => lowerName === v || lowerName.includes(v) || v.includes(lowerName));
      });
      if (matchedPreset) {
        state = addAutoRule(state, { keyword: matchedPreset.keywords, folderId: folder.id });
        existingByFolder.add(folder.id);
        addedCount++;
      }
    }

    return { state, addedCount };
  }

  function getChannelFolderIds(state, channelInput) {
    const key = resolveChannelKey(state, channelInput);
    if (!key) return [];
    const result = [];
    for (const folder of state.folders) {
      const list = state.folderChannels[folder.id];
      if (Array.isArray(list) && list.includes(key)) {
        result.push(folder.id);
      }
    }
    return result;
  }

  function getAllFolderedChannelKeys(state) {
    const set = new Set();
    for (const folder of state.folders) {
      const list = state.folderChannels[folder.id];
      if (Array.isArray(list)) {
        for (const key of list) set.add(key);
      }
    }
    return set;
  }

  function buildChannelMatchLookup(state) {
    const keyToFolders = new Map();
    const allFoldered = new Set();

    for (const folder of state.folders) {
      const list = state.folderChannels[folder.id] || [];
      for (const key of list) {
        allFoldered.add(key);
        if (!keyToFolders.has(key)) keyToFolders.set(key, new Set());
        keyToFolders.get(key).add(folder.id);
      }
    }

    const identifierMap = new Map();
    for (const [key, ch] of Object.entries(state.channels)) {
      identifierMap.set(key, key);
      if (ch.channelId) identifierMap.set(ch.channelId, key);
      if (ch.handle) identifierMap.set(ch.handle.toLowerCase(), key);
      if (ch.customPath) identifierMap.set(ch.customPath.toLowerCase(), key);
    }
    if (state.aliases) {
      for (const [alias, target] of Object.entries(state.aliases)) {
        if (state.channels[target]) {
          identifierMap.set(alias, target);
        }
      }
    }

    // Unique title lookup as last resort when a card only exposes channel name
    const titleCounts = new Map();
    const titleToKey = new Map();
    for (const [key, ch] of Object.entries(state.channels)) {
      if (!ch || !ch.title) continue;
      const normTitle = ch.title.trim().toLowerCase();
      if (!normTitle) continue;
      titleCounts.set(normTitle, (titleCounts.get(normTitle) || 0) + 1);
      titleToKey.set(normTitle, key);
    }

    function matchCandidate(candidate) {
      if (!candidate) return null;
      const urlsOrIds = [];
      if (typeof candidate === 'string') {
        urlsOrIds.push(candidate);
      } else {
        if (candidate.channelId) urlsOrIds.push(candidate.channelId);
        if (candidate.url) urlsOrIds.push(candidate.url);
        if (candidate.handle) urlsOrIds.push(candidate.handle);
        if (candidate.key) urlsOrIds.push(candidate.key);
      }

      for (const raw of urlsOrIds) {
        if (identifierMap.has(raw)) return identifierMap.get(raw);
        const parsed = parseChannelIdentifier(raw);
        if (parsed) {
          if (parsed.channelId && identifierMap.has(parsed.channelId)) return identifierMap.get(parsed.channelId);
          if (parsed.handle && identifierMap.has(parsed.handle)) return identifierMap.get(parsed.handle);
          if (parsed.customPath && identifierMap.has(parsed.customPath)) return identifierMap.get(parsed.customPath);
          if (parsed.key && identifierMap.has(parsed.key)) return identifierMap.get(parsed.key);
        }
      }

      if (candidate && typeof candidate === 'object' && typeof candidate.title === 'string') {
        const normTitle = candidate.title.trim().toLowerCase();
        if (normTitle && titleCounts.get(normTitle) === 1) {
          return titleToKey.get(normTitle);
        }
      }

      return null;
    }

    const subtreeCache = new Map();
    function getSubtreeSet(folderId) {
      if (subtreeCache.has(folderId)) return subtreeCache.get(folderId);
      const set = new Set(getFolderDescendantIds(state, folderId));
      subtreeCache.set(folderId, set);
      return set;
    }

    return {
      matchCandidate,
      isCandidateMuted(candidate) {
        const key = matchCandidate(candidate);
        return Boolean(key && state.channels[key] && state.channels[key].muted);
      },
      getFolderIdsForCandidate(candidate) {
        const key = matchCandidate(candidate);
        if (!key) return [];
        const set = keyToFolders.get(key);
        return set ? Array.from(set) : [];
      },
      isCandidateInFolder(candidate, folderId) {
        if (!folderId) return true;
        const key = matchCandidate(candidate);
        if (folderId === '__unsorted__') {
          return !key || !allFoldered.has(key);
        }
        if (!key) return false;
        const set = keyToFolders.get(key);
        if (!set) return false;
        const allowedFolders = getSubtreeSet(folderId);
        for (const fid of allowedFolders) {
          if (set.has(fid)) return true;
        }
        return false;
      }
    };
  }

  function sanitizeAndMigrateState(raw) {
    const base = createDefaultState();
    if (!raw || typeof raw !== 'object') return base;

    if (raw.settings && typeof raw.settings === 'object') {
      const uiTheme =
        raw.settings.uiTheme === 'light' || raw.settings.uiTheme === 'auto' || raw.settings.uiTheme === 'dark'
          ? raw.settings.uiTheme
          : DEFAULT_SETTINGS.uiTheme;
      base.settings = {
        ...DEFAULT_SETTINGS,
        ...raw.settings,
        uiTheme,
        githubRepo: typeof raw.settings.githubRepo === 'string' ? raw.settings.githubRepo.trim() : '',
        language: normalizeLanguageCode(raw.settings.language)
      };
    }

    const folderIdSet = new Set();
    if (Array.isArray(raw.folders)) {
      for (const f of raw.folders) {
        if (!f || !isSafeKey(f.id) || typeof f.name !== 'string' || !f.name.trim()) continue;
        if (folderIdSet.has(f.id)) continue;
        folderIdSet.add(f.id);
        base.folders.push({
          id: f.id,
          name: f.name.trim(),
          color: normalizeFolderColor(f.color, FOLDER_COLORS[base.folders.length % FOLDER_COLORS.length]),
          icon: normalizeFolderIcon(f.icon, '📁'),
          parentId: typeof f.parentId === 'string' && isSafeKey(f.parentId) && f.parentId !== f.id ? f.parentId : null,
          collapsed: Boolean(f.collapsed),
          order: typeof f.order === 'number' ? f.order : base.folders.length,
          createdAt: typeof f.createdAt === 'number' ? f.createdAt : Date.now()
        });
      }
      // Clear dangling parentId or circular parent chains
      for (const f of base.folders) {
        if (f.parentId && !folderIdSet.has(f.parentId)) {
          f.parentId = null;
        }
      }
      for (const f of base.folders) {
        const seenAnc = new Set([f.id]);
        let curr = f.parentId;
        while (curr) {
          if (seenAnc.has(curr)) {
            f.parentId = null;
            break;
          }
          seenAnc.add(curr);
          const p = base.folders.find((item) => item.id === curr);
          curr = p ? p.parentId : null;
        }
      }
      base.folders = normalizeFolderOrder(base.folders);
    }

    if (raw.channels && typeof raw.channels === 'object') {
      for (const [rawKey, ch] of Object.entries(raw.channels)) {
        if (!isSafeKey(rawKey) || !ch || typeof ch !== 'object') continue;
        const key = upsertOneChannel(base, { ...ch, key: ch.key || rawKey }, ch.updatedAt || Date.now());
        if (key && isSafeKey(rawKey) && rawKey !== key) {
          base.aliases[rawKey] = key;
        }
      }
    }

    if (raw.aliases && typeof raw.aliases === 'object') {
      for (const [alias, target] of Object.entries(raw.aliases)) {
        if (isSafeKey(alias) && isSafeKey(target) && base.channels[target]) {
          base.aliases[alias] = target;
        }
      }
    }

    for (const f of base.folders) {
      base.folderChannels[f.id] = [];
      const rawList = raw.folderChannels && Array.isArray(raw.folderChannels[f.id]) ? raw.folderChannels[f.id] : [];
      const seen = new Set();
      for (const itemKey of rawList) {
        const resolved = resolveChannelKey(base, itemKey);
        if (resolved && !seen.has(resolved)) {
          seen.add(resolved);
          base.folderChannels[f.id].push(resolved);
        }
      }
    }

    if (
      base.settings.activeFilterFolderId &&
      base.settings.activeFilterFolderId !== '__unsorted__' &&
      !folderIdSet.has(base.settings.activeFilterFolderId)
    ) {
      base.settings.activeFilterFolderId = null;
    }

    if (Array.isArray(raw.autoRules)) {
      for (const r of raw.autoRules) {
        if (
          r &&
          isSafeKey(r.id) &&
          typeof r.keyword === 'string' &&
          r.keyword.trim() &&
          folderIdSet.has(r.folderId)
        ) {
          base.autoRules.push({
            id: r.id,
            keyword: r.keyword.trim(),
            folderId: r.folderId
          });
        }
      }
    }

    base.lastSyncAt = typeof raw.lastSyncAt === 'number' ? raw.lastSyncAt : null;
    base.lastSyncError = typeof raw.lastSyncError === 'string' && raw.lastSyncError ? raw.lastSyncError : null;
    base.cloudUpdatedAt = typeof raw.cloudUpdatedAt === 'number' ? raw.cloudUpdatedAt : 0;
    return base;
  }

  function exportStateJson(state) {
    const clean = sanitizeAndMigrateState(state);
    return JSON.stringify(
      {
        app: 'TubeFolders',
        exportedAt: new Date().toISOString(),
        ...clean
      },
      null,
      2
    );
  }

  function parseImportJson(jsonText) {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Invalid JSON structure');
    }
    if (!Array.isArray(parsed.folders) && !parsed.channels) {
      throw new Error('Not a TubeFolders backup file');
    }
    return sanitizeAndMigrateState(parsed);
  }

  function parseCsvRows(csvText) {
    const text = String(csvText || '').replace(/^\uFEFF/, '');
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
        continue;
      }
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r') {
        if (text[i + 1] === '\n') i++;
        row.push(field.trim());
        if (row.some((c) => c.length > 0)) rows.push(row);
        row = [];
        field = '';
      } else if (ch === '\n') {
        row.push(field.trim());
        if (row.some((c) => c.length > 0)) rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
    }
    return rows;
  }

  function parseTakeoutCsv(prevState, csvText) {
    const rows = parseCsvRows(csvText);
    if (rows.length === 0) throw new Error('Empty CSV file');

    let startIdx = 0;
    let idCol = 0;
    let urlCol = 1;
    let titleCol = 2;

    const header = rows[0].map((h) => h.toLowerCase());
    const hasHeader =
      header.some((h) => h.includes('channel') || h.includes('канал') || h.includes('url')) &&
      !/^UC[A-Za-z0-9_-]{18,}$/.test(rows[0][0] || '');

    if (hasHeader) {
      startIdx = 1;
      const foundId = header.findIndex((h) => h.includes('id') || h.includes('идентификатор'));
      const foundUrl = header.findIndex((h) => h.includes('url'));
      const foundTitle = header.findIndex((h) => h.includes('title') || h.includes('назв') || h.includes('имя'));
      if (foundId !== -1) idCol = foundId;
      if (foundUrl !== -1) urlCol = foundUrl;
      if (foundTitle !== -1) titleCol = foundTitle;
    }

    const discovered = [];
    for (let i = startIdx; i < rows.length; i++) {
      const r = rows[i];
      const rawId = r[idCol] || '';
      const rawUrl = r[urlCol] || (rawId ? 'https://www.youtube.com/channel/' + rawId : '');
      const rawTitle = r[titleCol] || '';
      const parsed = parseChannelIdentifier(rawUrl) || parseChannelIdentifier(rawId);
      if (!parsed) continue;
      discovered.push({
        channelId: parsed.channelId,
        handle: parsed.handle,
        url: parsed.url,
        title: rawTitle || parsed.handle || parsed.channelId,
        subscribed: true
      });
    }

    if (discovered.length === 0) {
      throw new Error('No YouTube channels found in CSV');
    }

    const beforeCount = Object.keys(prevState.channels || {}).length;
    const nextState = upsertChannels(prevState, discovered, { markMissingUnsubscribed: false });
    const afterCount = Object.keys(nextState.channels || {}).length;
    return {
      state: nextState,
      format: 'csv',
      foldersAdded: 0,
      channelsAdded: Math.max(0, afterCount - beforeCount),
      channelsTotal: discovered.length
    };
  }

  function parseYouTubeAiResult(prevState, parsed) {
    if (!parsed || parsed.format !== 'yt-sub-manager-ai-result-v1' || !Array.isArray(parsed.groups)) {
      throw new Error('Invalid YouTube AI result format');
    }

    let state = cloneState(prevState);
    // This import adds memberships; it must not remove a channel from its existing folders.
    state.settings.multiFolderMode = true;

    const beforeCount = Object.keys(state.channels || {}).length;
    const touchedChannels = new Set();
    let foldersAdded = 0;

    function getOrCreateFolder(name) {
      const cleanName = String(name || '').trim();
      if (!cleanName || !isSafeKey(cleanName)) return null;
      let folder = state.folders.find((f) => f.name.trim().toLowerCase() === cleanName.toLowerCase());
      if (!folder) {
        const created = createFolder(state, { name: cleanName });
        state = created.state;
        folder = created.folder;
        foldersAdded++;
      }
      return folder;
    }

    function addMembers(folder, members) {
      if (!folder || !Array.isArray(members)) return;
      for (const rawId of members) {
        if (typeof rawId !== 'string') continue;
        const parsedChannel = parseChannelIdentifier(rawId);
        if (!parsedChannel || !parsedChannel.channelId) continue;
        const keyBefore = resolveChannelKey(state, parsedChannel.channelId);
        state = moveChannelToFolder(state, parsedChannel.channelId, folder.id);
        const keyAfter = keyBefore || resolveChannelKey(state, parsedChannel.channelId);
        if (keyAfter) touchedChannels.add(keyAfter);
      }
    }

    for (const group of parsed.groups) {
      if (!group || typeof group.title !== 'string' || !Array.isArray(group.members)) continue;
      addMembers(getOrCreateFolder(group.title), group.members);
    }

    const reviewMembers = Array.isArray(parsed.review) ? parsed.review : [];
    if (reviewMembers.length) {
      addMembers(getOrCreateFolder('검토 필요'), reviewMembers);
    }

    return {
      state,
      format: 'youtube-ai-result',
      foldersAdded,
      channelsAdded: Math.max(0, Object.keys(state.channels || {}).length - beforeCount),
      channelsTotal: touchedChannels.size,
      reviewChannels: reviewMembers.length
    };
  }

  function parsePocketTubeJson(prevState, parsed) {
    let state = cloneState(prevState);
    const groupsObj = {};
    const iconsMeta = parsed.ytsub_icons && typeof parsed.ytsub_icons === 'object' ? parsed.ytsub_icons : {};
    const colorsMeta = parsed.ytsub_colors && typeof parsed.ytsub_colors === 'object' ? parsed.ytsub_colors : {};

    if (parsed.ytsub_groups && typeof parsed.ytsub_groups === 'object' && !Array.isArray(parsed.ytsub_groups)) {
      Object.assign(groupsObj, parsed.ytsub_groups);
    } else if (Array.isArray(parsed.ytsub_groups)) {
      for (const g of parsed.ytsub_groups) {
        if (g && typeof g.name === 'string' && Array.isArray(g.channels || g.items)) {
          groupsObj[g.name] = g.channels || g.items;
        }
      }
    } else if (parsed.groups && typeof parsed.groups === 'object' && !Array.isArray(parsed.groups)) {
      Object.assign(groupsObj, parsed.groups);
    } else if (Array.isArray(parsed.groups)) {
      for (const g of parsed.groups) {
        if (g && typeof g.name === 'string' && Array.isArray(g.channels || g.items)) {
          groupsObj[g.name] = g.channels || g.items;
        }
      }
    } else {
      for (const [k, v] of Object.entries(parsed)) {
        if (Array.isArray(v) && k !== 'folders' && k !== 'autoRules' && isSafeKey(k)) {
          groupsObj[k] = v;
        }
      }
    }

    const entries = Object.entries(groupsObj);
    if (entries.length === 0) {
      throw new Error('No PocketTube groups found in JSON');
    }

    let foldersAdded = 0;
    const touchedChannels = new Set();

    for (const [groupName, rawChannels] of entries) {
      if (!isSafeKey(groupName) || !groupName.trim() || !Array.isArray(rawChannels)) continue;
      let folder = state.folders.find((f) => f.name.trim().toLowerCase() === groupName.trim().toLowerCase());
      if (!folder) {
        const iconHint = typeof iconsMeta[groupName] === 'string' ? iconsMeta[groupName] : iconsMeta[groupName]?.icon;
        const colorHint = typeof colorsMeta[groupName] === 'string' ? colorsMeta[groupName] : iconsMeta[groupName]?.color;
        const created = createFolder(state, {
          name: groupName.trim(),
          icon: typeof iconHint === 'string' && iconHint.trim() ? iconHint.trim() : undefined,
          color: typeof colorHint === 'string' && /^#[0-9a-f]{3,8}$/i.test(colorHint) ? colorHint : undefined
        });
        state = created.state;
        folder = created.folder;
        foldersAdded++;
      }

      for (const item of rawChannels) {
        const candidate =
          typeof item === 'string'
            ? item
            : item && typeof item === 'object'
              ? {
                  channelId: item.channelId || item.id,
                  url: item.url,
                  handle: item.handle,
                  title: item.title || item.name
                }
              : null;
        if (!candidate) continue;
        const beforeKey = resolveChannelKey(state, candidate);
        state = moveChannelToFolder(state, candidate, folder.id);
        const afterKey = beforeKey || resolveChannelKey(state, candidate);
        if (afterKey) touchedChannels.add(afterKey);
      }
    }

    return {
      state,
      format: 'pockettube',
      foldersAdded,
      channelsAdded: touchedChannels.size
    };
  }

  function importFromText(prevState, rawText, fileName) {
    const trimmed = String(rawText || '').replace(/^\uFEFF/, '').trim();
    if (!trimmed) throw new Error('Empty file');

    const looksLikeJson = trimmed.startsWith('{') || trimmed.startsWith('[') || (fileName && /\.json$/i.test(fileName));
    if (!looksLikeJson) {
      return parseTakeoutCsv(prevState, trimmed);
    }

    const parsed = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Invalid JSON structure');
    }

    if (parsed.format === 'yt-sub-manager-ai-result-v1') {
      return parseYouTubeAiResult(prevState, parsed);
    }

    const isNativeTubeFolders =
      parsed.app === 'TubeFolders' ||
      (Array.isArray(parsed.folders) && parsed.channels && typeof parsed.channels === 'object' && !parsed.ytsub_groups);

    if (isNativeTubeFolders) {
      const next = sanitizeAndMigrateState(parsed);
      return {
        state: next,
        format: 'tubefolders',
        foldersAdded: next.folders.length,
        channelsAdded: Object.keys(next.channels).length
      };
    }

    return parsePocketTubeJson(prevState, parsed);
  }

  function buildCompactSyncPayload(state) {
    const clean = sanitizeAndMigrateState(state);
    const muted = [];
    const notes = {};
    for (const [key, ch] of Object.entries(clean.channels)) {
      if (ch.muted) muted.push(key);
      if (ch.note) notes[key] = ch.note;
    }
    return {
      v: 1,
      ts: clean.cloudUpdatedAt || Date.now(),
      folders: clean.folders.map((f) => [f.id, f.name, f.color, f.icon, f.order, f.parentId || null]),
      fc: clean.folderChannels,
      rules: clean.autoRules.map((r) => [r.id, r.keyword, r.folderId]),
      muted,
      notes,
      prefs: {
        m: clean.settings.multiFolderMode ? 1 : 0,
        hs: clean.settings.hideFolderedInSidebar ? 1 : 0,
        hsh: clean.settings.hideShortsInFeed ? 1 : 0,
        hw: clean.settings.hideWatchedInFeed ? 1 : 0,
        hl: clean.settings.hideLiveAndPremieres ? 1 : 0,
        hm: clean.settings.hideMutedInFeed ? 1 : 0,
        rf: clean.settings.resetFilterOnVisit ? 1 : 0
      }
    };
  }

  function splitSyncChunks(payload, maxChunkBytes) {
    const limit = typeof maxChunkBytes === 'number' ? maxChunkBytes : 5500;
    const json = JSON.stringify(payload);
    const totalBytes = new TextEncoder().encode(json).length;
    if (totalBytes > 90000) {
      throw new Error('SYNC_QUOTA_EXCEEDED');
    }

    const chunks = [];
    let current = '';
    let currentBytes = 0;
    const encoder = new TextEncoder();

    for (let i = 0; i < json.length; i++) {
      const code = json.charCodeAt(i);
      // Keep surrogate pairs together
      let charStr = json[i];
      if (code >= 0xd800 && code <= 0xdbff && i + 1 < json.length) {
        charStr += json[i + 1];
        i++;
      }
      const charBytes = encoder.encode(charStr).length;
      if (currentBytes + charBytes > limit && current.length > 0) {
        chunks.push(current);
        current = charStr;
        currentBytes = charBytes;
      } else {
        current += charStr;
        currentBytes += charBytes;
      }
    }
    if (current.length > 0) chunks.push(current);

    const out = {
      tfSyncMeta: {
        v: 1,
        ts: payload.ts || Date.now(),
        chunks: chunks.length
      }
    };
    chunks.forEach((chunkStr, idx) => {
      out['tfSync_' + idx] = chunkStr;
    });
    return out;
  }

  function reassembleSyncChunks(syncData) {
    if (!syncData || !syncData.tfSyncMeta || typeof syncData.tfSyncMeta.chunks !== 'number') {
      return null;
    }
    const count = syncData.tfSyncMeta.chunks;
    if (count <= 0 || count > 40) return null;
    let combined = '';
    for (let i = 0; i < count; i++) {
      const part = syncData['tfSync_' + i];
      if (typeof part !== 'string') return null;
      combined += part;
    }
    const parsed = JSON.parse(combined);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.folders)) return null;
    return parsed;
  }

  function mergeCompactSyncPayload(localState, remotePayload) {
    const state = cloneState(localState);
    if (!remotePayload || !Array.isArray(remotePayload.folders)) return state;

    const nextFolders = [];
    const folderIdSet = new Set();
    for (const row of remotePayload.folders) {
      if (!Array.isArray(row)) continue;
      const [id, name, color, icon, order, parentId] = row;
      if (!isSafeKey(id) || typeof name !== 'string' || !name.trim() || folderIdSet.has(id)) continue;
      folderIdSet.add(id);
      const localFolder = state.folders.find((f) => f.id === id);
      nextFolders.push({
        id,
        name: name.trim(),
        color: typeof color === 'string' && color ? color : FOLDER_COLORS[nextFolders.length % FOLDER_COLORS.length],
        icon: typeof icon === 'string' && icon ? icon : '📁',
        parentId: typeof parentId === 'string' && isSafeKey(parentId) && parentId !== id ? parentId : null,
        collapsed: localFolder ? Boolean(localFolder.collapsed) : false,
        order: typeof order === 'number' ? order : nextFolders.length,
        createdAt: localFolder ? localFolder.createdAt : Date.now()
      });
    }
    state.folders = normalizeFolderOrder(nextFolders);

    const nextFolderChannels = {};
    const remoteFc = remotePayload.fc && typeof remotePayload.fc === 'object' ? remotePayload.fc : {};
    const now = Date.now();

    for (const f of state.folders) {
      const rawList = Array.isArray(remoteFc[f.id]) ? remoteFc[f.id] : [];
      const seen = new Set();
      nextFolderChannels[f.id] = [];
      for (const rawKey of rawList) {
        if (!isSafeKey(rawKey)) continue;
        let resolved = resolveChannelKey(state, rawKey);
        if (!resolved) {
          resolved = upsertOneChannel(state, rawKey, now);
        }
        if (resolved && !seen.has(resolved)) {
          seen.add(resolved);
          nextFolderChannels[f.id].push(resolved);
        }
      }
    }
    state.folderChannels = nextFolderChannels;

    const nextRules = [];
    if (Array.isArray(remotePayload.rules)) {
      for (const r of remotePayload.rules) {
        if (!Array.isArray(r)) continue;
        const [id, keyword, folderId] = r;
        if (isSafeKey(id) && typeof keyword === 'string' && keyword.trim() && folderIdSet.has(folderId)) {
          nextRules.push({ id, keyword: keyword.trim(), folderId });
        }
      }
    }
    state.autoRules = nextRules;

    if (Array.isArray(remotePayload.muted)) {
      const mutedSet = new Set(remotePayload.muted);
      for (const [k, ch] of Object.entries(state.channels)) {
        if (ch) ch.muted = mutedSet.has(k);
      }
      for (const mk of mutedSet) {
        if (isSafeKey(mk) && !resolveChannelKey(state, mk)) {
          const created = upsertOneChannel(state, mk, now);
          if (created && state.channels[created]) state.channels[created].muted = true;
        }
      }
    }

    if (remotePayload.notes && typeof remotePayload.notes === 'object') {
      for (const [nk, noteVal] of Object.entries(remotePayload.notes)) {
        if (!isSafeKey(nk) || typeof noteVal !== 'string') continue;
        const resolved = resolveChannelKey(state, nk) || upsertOneChannel(state, nk, now);
        if (resolved && state.channels[resolved]) {
          state.channels[resolved].note = noteVal.slice(0, 240);
        }
      }
    }

    if (remotePayload.prefs && typeof remotePayload.prefs === 'object') {
      const p = remotePayload.prefs;
      if (p.m !== undefined) state.settings.multiFolderMode = Boolean(p.m);
      if (p.hs !== undefined) state.settings.hideFolderedInSidebar = Boolean(p.hs);
      if (p.hsh !== undefined) state.settings.hideShortsInFeed = Boolean(p.hsh);
      if (p.hw !== undefined) state.settings.hideWatchedInFeed = Boolean(p.hw);
      if (p.hl !== undefined) state.settings.hideLiveAndPremieres = Boolean(p.hl);
      if (p.hm !== undefined) state.settings.hideMutedInFeed = Boolean(p.hm);
      if (p.rf !== undefined) state.settings.resetFilterOnVisit = Boolean(p.rf);
    }

    state.cloudUpdatedAt = typeof remotePayload.ts === 'number' ? remotePayload.ts : Date.now();
    return sanitizeAndMigrateState(state);
  }

  function escapeXml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function exportStateOpml(state) {
    const clean = sanitizeAndMigrateState(state);
    const lines = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<opml version="2.0">',
      '  <head><title>TubeFolders YouTube Subscriptions</title></head>',
      '  <body>'
    ];

    const folderedKeys = getAllFolderedChannelKeys(clean);

    function channelOutline(ch, indent) {
      const rssUrl = ch.channelId
        ? 'https://www.youtube.com/feeds/videos.xml?channel_id=' + ch.channelId
        : null;
      if (!rssUrl) return null;
      const htmlUrl = ch.url || 'https://www.youtube.com/channel/' + ch.channelId;
      return `${indent}<outline type="rss" text="${escapeXml(ch.title || ch.channelId)}" title="${escapeXml(ch.title || ch.channelId)}" xmlUrl="${escapeXml(rssUrl)}" htmlUrl="${escapeXml(htmlUrl)}" />`;
    }

    const validIds = new Set(clean.folders.map((f) => f.id));

    function buildFolderOutlines(parentId, indent) {
      const out = [];
      const children = clean.folders.filter((f) => {
        const pid = f.parentId && validIds.has(f.parentId) ? f.parentId : null;
        return pid === parentId;
      });
      for (const folder of children) {
        const keys = clean.folderChannels[folder.id] || [];
        const items = keys
          .map((k) => clean.channels[k])
          .filter((ch) => ch && ch.channelId)
          .map((ch) => channelOutline(ch, indent + '  '))
          .filter(Boolean);
        const subOutlines = buildFolderOutlines(folder.id, indent + '  ');
        if (items.length === 0 && subOutlines.length === 0) continue;
        out.push(`${indent}<outline text="${escapeXml(folder.name)}" title="${escapeXml(folder.name)}">`);
        out.push(...items, ...subOutlines);
        out.push(`${indent}</outline>`);
      }
      return out;
    }

    lines.push(...buildFolderOutlines(null, '    '));

    const unsorted = Object.values(clean.channels)
      .filter((ch) => ch && ch.channelId && !folderedKeys.has(ch.key))
      .map((ch) => channelOutline(ch, '    '))
      .filter(Boolean);
    lines.push(...unsorted);
    lines.push('  </body>', '</opml>');
    return lines.join('\n');
  }

  function escapeCsvCell(val) {
    const s = String(val || '');
    if (/[",\r\n]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function exportChannelsCsv(state) {
    const clean = sanitizeAndMigrateState(state);
    const folderMap = new Map(clean.folders.map((f) => [f.id, f.name]));
    const rows = [['Channel Id', 'Channel Url', 'Channel Title', 'Folders', 'Muted', 'Note'].join(',')];

    const list = Object.values(clean.channels).sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    for (const ch of list) {
      const fNames = getChannelFolderIds(clean, ch.key)
        .map((fid) => folderMap.get(fid))
        .filter(Boolean)
        .join('; ');
      rows.push(
        [
          escapeCsvCell(ch.channelId || ch.key),
          escapeCsvCell(ch.url || ''),
          escapeCsvCell(ch.title || ''),
          escapeCsvCell(fNames),
          ch.muted ? '1' : '0',
          escapeCsvCell(ch.note || '')
        ].join(',')
      );
    }
    return '\uFEFF' + rows.join('\n');
  }

  return {
    SCHEMA_VERSION,
    DONATE_WALLETS,
    FOLDER_COLORS,
    FOLDER_ICONS,
    STARTER_PRESETS,
    DEFAULT_SETTINGS,
    normalizeFolderColor,
    normalizeFolderIcon,
    resolveUiTheme,
    normalizeGitHubRepo,
    compareSemver,
    evaluateReleaseUpdate,
    createDefaultState,
    cloneState,
    parseChannelIdentifier,
    normalizeChannelInput,
    resolveChannelKey,
    upsertChannels,
    createFolder,
    updateFolder,
    deleteFolder,
    reorderFolders,
    moveChannelToFolder,
    removeChannelFromFolder,
    toggleChannelInFolder,
    bulkMoveChannels,
    updateSettings,
    setChannelMeta,
    updateChannelActivity,
    purgeUnsubscribedChannels,
    applyStarterFolders,
    addAutoRule,
    deleteAutoRule,
    matchAutoRuleForChannel,
    applyAutoRulesToUnsorted,
    createSuggestedAutoRules,
    getFolderDescendantIds,
    getOrderedFolderTree,
    getChannelFolderIds,
    getAllFolderedChannelKeys,
    buildChannelMatchLookup,
    sanitizeAndMigrateState,
    exportStateJson,
    exportStateOpml,
    exportChannelsCsv,
    parseImportJson,
    parseTakeoutCsv,
    parsePocketTubeJson,
    importFromText,
    buildCompactSyncPayload,
    splitSyncChunks,
    reassembleSyncChunks,
    mergeCompactSyncPayload
  };
});
