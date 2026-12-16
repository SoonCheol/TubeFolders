(function (root, factory) {
  const api = factory(root);
  root.TubeFolders = root.TubeFolders || {};
  Object.assign(root.TubeFolders, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  let wasOnFeed = false;
  let resetCheckPending = false;
  let autoLoadSessionKey = '';
  let autoLoadAttempts = 0;
  let autoLoadLastTotal = 0;
  let autoLoadWaitingUntil = 0;
  let autoLoadExhausted = false;
  let autoLoadTimer = null;
  let autoLoadInProgress = false;

  // Playlist page local filter state
  let playlistFilterFolderId = null;
  let playlistHideWatched = false;
  let playlistDuration = 'all';

  function isSubscriptionsFeedPage() {
    return window.location.pathname.startsWith('/feed/subscriptions');
  }

  function isPlaylistPage() {
    return window.location.pathname.startsWith('/playlist');
  }

  function isHomeOrSearchPage() {
    const p = window.location.pathname;
    return p === '/' || p.startsWith('/results');
  }

  function extractChannelFromVideoCard(card) {
    if (!card) return null;
    const { parseChannelIdentifier, getYouTubeAvatarSrc } = root.TubeFolders;

    const anchor =
      card.querySelector('ytd-channel-name a, #channel-name a, a#avatar-link, yt-decorated-avatar-view-model a, a#main-link') ||
      card.querySelector('a[href^="/@"], a[href^="/channel/"], a[href^="/c/"], a[href^="/user/"]');

    const href = anchor ? anchor.getAttribute('href') || '' : '';
    const parsed = href ? parseChannelIdentifier(href) : null;

    const titleEl = card.querySelector(
      '#channel-title yt-formatted-string, ytd-channel-name #text, #channel-name #text, yt-content-metadata-view-model a[href^="/@"], yt-content-metadata-view-model a[href^="/channel/"], yt-content-metadata-view-model a[href^="/c/"], yt-content-metadata-view-model a[href^="/user/"]'
    );
    const title = (titleEl && titleEl.textContent.trim()) || (anchor && anchor.textContent.trim()) || '';

    if (!parsed && !title) return null;

    const img = card.querySelector('#avatar img, #channel-thumbnail img, yt-decorated-avatar-view-model img, yt-img-shadow img');
    const avatar = getYouTubeAvatarSrc(img);

    return {
      key: parsed ? parsed.key : null,
      channelId: parsed ? parsed.channelId : null,
      handle: parsed ? parsed.handle : null,
      customPath: parsed ? parsed.customPath : null,
      url: href ? (href.startsWith('http') ? href : 'https://www.youtube.com' + href) : '',
      title,
      avatar,
      subscribed: true
    };
  }

  function extractVideoIdFromCard(card) {
    if (!card) return null;
    const { extractVideoIdFromUrl } = root.TubeFolders;
    const link = card.querySelector('a#thumbnail[href], a#video-title-link[href], a#video-title[href], a[href*="/watch?v="], a[href^="/shorts/"]');
    if (!link) return null;
    return extractVideoIdFromUrl(link.getAttribute('href') || '');
  }

  function extractCardDurationSeconds(card) {
    if (!card) return null;
    const { parseDurationSeconds } = root.TubeFolders;
    const badgeNodes = card.querySelectorAll(
      'ytd-thumbnail-overlay-time-status-renderer #text, ytd-thumbnail-overlay-time-status-renderer span, .yt-badge-shape__text, badge-shape .badge-shape-wiz__text'
    );
    for (const n of badgeNodes) {
      const secs = parseDurationSeconds(n.textContent || '');
      if (secs !== null) return secs;
    }
    return null;
  }

  function matchesDurationFilter(card, durationMode) {
    if (!durationMode || durationMode === 'all') return true;
    const secs = extractCardDurationSeconds(card);
    if (secs === null) return false;
    if (durationMode === 'short') return secs < 300;
    if (durationMode === 'medium') return secs >= 300 && secs <= 1200;
    if (durationMode === 'long') return secs > 1200;
    return true;
  }

  function isVideoCardShorts(card) {
    if (!card) return false;
    if (card.matches('ytd-reel-item-renderer, ytm-shorts-lockup-view-model')) return true;
    if (card.querySelector('a[href^="/shorts/"], [overlay-style="SHORTS"]')) return true;
    const shelf = card.closest('ytd-rich-shelf-renderer');
    return Boolean(shelf && shelf.hasAttribute('is-shorts'));
  }

  function isVideoCardWatched(card) {
    if (!card) return false;
    if (card.hasAttribute('is-watched')) return true;
    const progressBars = card.querySelectorAll(
      'ytd-thumbnail-overlay-resume-playback-renderer #progress, yt-thumbnail-overlay-progress-bar-view-model .ytThumbnailOverlayProgressBarHostWatchedProgressBarSegment, .yt-thumbnail-overlay-progress-bar-view-model-wiz__segment'
    );
    for (const bar of progressBars) {
      const w = bar.style && bar.style.width ? parseFloat(bar.style.width) : 0;
      if (w >= 80) return true;
    }
    return false;
  }

  function isVideoCardLiveOrPremiere(card) {
    if (!card) return false;
    if (
      card.querySelector(
        '[overlay-style="LIVE"], [overlay-style="UPCOMING"], .badge-style-type-live-now-alternate, .yt-badge-shape--live'
      )
    ) {
      return true;
    }
    const badges = card.querySelectorAll(
      'ytd-thumbnail-overlay-time-status-renderer, ytd-badge-supported-renderer, .yt-badge-shape__text, badge-shape'
    );
    for (const b of badges) {
      const txt = (b.textContent || '').trim().toUpperCase();
      if (/^(LIVE|ПРЕМЬЕРА|PREMIERE|В ЭФИРЕ|UPCOMING|СКОРО)$/.test(txt)) {
        return true;
      }
    }
    return false;
  }

  function openPlayAllUrl(videoIds) {
    const unique = Array.from(new Set(videoIds.filter(Boolean))).slice(0, 50);
    if (unique.length === 0) return;
    const url = 'https://www.youtube.com/watch_videos?video_ids=' + unique.join(',');
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function enhanceVideoCard(card, candidate, state, lookup, folderMap, onStateChange) {
    const TF = root.TubeFolders;
    const { el, clearEl, svgIcon, ICONS, getLang, t, openFolderPicker } = TF;
    if (!candidate || (!candidate.url && !candidate.channelId && !candidate.handle)) return;

    const folderIds = lookup.getFolderIdsForCandidate(candidate);
    const isMuted = lookup.isCandidateMuted(candidate);
    const lang = getLang(state.settings);

    const anchorHost =
      card.querySelector('ytd-channel-name, #channel-name, #info-section') ||
      card.querySelector('yt-content-metadata-view-model, #metadata-line, #meta');
    if (!anchorHost) return;

    let btn = card.querySelector('.tf-card-folder-btn');
    if (!btn) {
      btn = el('button', {
        type: 'button',
        className: 'tf-card-folder-btn'
      });
      anchorHost.appendChild(btn);
    }

    btn._tfState = state;
    btn._tfChannel = candidate;

    const folderSig = folderIds
      .map((id) => {
        const f = folderMap.get(id);
        return f ? `${f.id}|${f.name}|${f.color}` : id;
      })
      .join(',');
    const sig = `${candidate.key || candidate.title || ''}:${folderSig}:${lang}:${isMuted ? 'm' : ''}`;
    if (btn.dataset.tfSig !== sig) {
      btn.dataset.tfSig = sig;
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        openFolderPicker({
          anchorEl: btn,
          channel: extractChannelFromVideoCard(card) || btn._tfChannel,
          state: btn._tfState,
          onStateChange
        });
      };

      clearEl(btn);
      if (folderIds.length > 0) {
        const f = folderMap.get(folderIds[0]);
        btn.classList.add('tf-has-folder');
        btn.title = folderIds.map((id) => (folderMap.get(id) ? folderMap.get(id).name : '')).filter(Boolean).join(', ');
        btn.appendChild(el('span', { className: 'tf-dot', style: { backgroundColor: f ? f.color : '#3ea6ff' } }));
        btn.appendChild(el('span', { text: f ? f.name : t(lang, 'inFolders') }));
      } else {
        btn.classList.remove('tf-has-folder');
        btn.title = t(lang, 'moveToFolder');
        btn.appendChild(svgIcon(ICONS.folder, 12));
      }
      if (isMuted) {
        btn.appendChild(el('span', { text: '🔇', style: { marginLeft: '2px' } }));
      }
    }
  }

  function applyFeedFilter(browseEl, state, onStateChange) {
    const { buildChannelMatchLookup, getFolderDescendantIds } = root.TubeFolders;
    const activeId = state.settings.activeFilterFolderId;
    const hideShorts = Boolean(state.settings.hideShortsInFeed);
    const hideWatched = Boolean(state.settings.hideWatchedInFeed);
    const hideLive = Boolean(state.settings.hideLiveAndPremieres);
    const hideMuted = state.settings.hideMutedInFeed !== false;
    const durationMode = state.settings.durationFilter || 'all';
    const isFiltering = Boolean(activeId || hideShorts || hideWatched || hideLive || durationMode !== 'all');

    const lookup = buildChannelMatchLookup(state);
    const folderMap = new Map(state.folders.map((f) => [f.id, f]));
    const unwatchedByFolder = new Map();

    browseEl.classList.toggle('tf-feed-filtering-active', isFiltering);

    const cards = browseEl.querySelectorAll(
      'ytd-rich-item-renderer, ytd-grid-video-renderer, ytd-video-renderer'
    );

    let total = 0;
    let shown = 0;
    const visibleVideoIds = [];

    for (const card of cards) {
      if (card.parentElement && card.parentElement.closest('ytd-rich-item-renderer, ytd-grid-video-renderer, ytd-video-renderer')) {
        continue;
      }

      const candidate = extractChannelFromVideoCard(card);
      total++;

      const watched = isVideoCardWatched(card);
      if (candidate && !watched) {
        const directFids = lookup.getFolderIdsForCandidate(candidate);
        for (const fid of directFids) {
          unwatchedByFolder.set(fid, (unwatchedByFolder.get(fid) || 0) + 1);
        }
      }

      let visible = true;
      if (activeId) {
        visible = candidate ? lookup.isCandidateInFolder(candidate, activeId) : false;
      } else if (hideMuted && candidate && lookup.isCandidateMuted(candidate)) {
        visible = false;
      }

      if (visible && hideShorts && isVideoCardShorts(card)) {
        visible = false;
      }
      if (visible && hideWatched && watched) {
        visible = false;
      }
      if (visible && hideLive && isVideoCardLiveOrPremiere(card)) {
        visible = false;
      }
      if (visible && durationMode !== 'all' && !matchesDurationFilter(card, durationMode)) {
        visible = false;
      }

      if (visible) {
        shown++;
        const vid = extractVideoIdFromCard(card);
        if (vid) visibleVideoIds.push(vid);
      }

      if (card.classList.contains('tf-feed-hidden') === visible) {
        card.classList.toggle('tf-feed-hidden', !visible);
      }

      if (candidate) {
        enhanceVideoCard(card, candidate, state, lookup, folderMap, onStateChange);
      }
    }

    // Aggregate subtree unwatched counts for parent folders
    const subtreeUnwatched = new Map();
    for (const f of state.folders) {
      const descendants = getFolderDescendantIds(state, f.id);
      let sum = 0;
      for (const id of descendants) {
        sum += unwatchedByFolder.get(id) || 0;
      }
      subtreeUnwatched.set(f.id, sum);
    }

    const shelves = browseEl.querySelectorAll('ytd-rich-section-renderer, ytd-item-section-renderer');
    for (const shelf of shelves) {
      if (!isFiltering) {
        shelf.classList.remove('tf-feed-hidden');
        continue;
      }
      if (hideShorts && shelf.querySelector('ytd-rich-shelf-renderer[is-shorts]')) {
        shelf.classList.add('tf-feed-hidden');
        continue;
      }

      const items = shelf.querySelectorAll(
        'ytd-rich-item-renderer, ytd-grid-video-renderer, ytd-video-renderer, ytd-reel-item-renderer, ytm-shorts-lockup-view-model'
      );
      if (items.length === 0) continue;

      let anyVisible = false;
      for (const item of items) {
        if (item.matches('ytd-reel-item-renderer, ytm-shorts-lockup-view-model')) {
          let match = activeId ? false : true;
          if (activeId) {
            const cand = extractChannelFromVideoCard(item);
            match = cand ? lookup.isCandidateInFolder(cand, activeId) : false;
          }
          if (match && hideShorts) match = false;
          if (match && hideWatched && isVideoCardWatched(item)) match = false;
          if (match && hideLive && isVideoCardLiveOrPremiere(item)) match = false;
          item.classList.toggle('tf-feed-hidden', !match);
          if (match) anyVisible = true;
        } else if (!item.classList.contains('tf-feed-hidden')) {
          anyVisible = true;
        }
      }
      shelf.classList.toggle('tf-feed-hidden', !anyVisible);
    }

    return {
      total,
      shown,
      isFiltering,
      activeId,
      hideShorts,
      hideWatched,
      hideLive,
      durationMode,
      visibleVideoIds,
      subtreeUnwatched
    };
  }

  function maybeCheckFeedEntryReset(state, onStateChange) {
    if (!state.settings.resetFilterOnVisit || !state.settings.activeFilterFolderId || resetCheckPending) return;
    resetCheckPending = true;

    let keepLocal = false;
    try {
      const ts = Number(sessionStorage.getItem('tfKeepFilterUntil') || 0);
      if (ts > Date.now()) {
        keepLocal = true;
        sessionStorage.removeItem('tfKeepFilterUntil');
      }
    } catch {
      // Ignore storage access errors
    }

    if (keepLocal) {
      resetCheckPending = false;
      return;
    }

    chrome.storage.local.get('tfSkipResetUntil', async (data) => {
      try {
        const skipUntil = Number(data && data.tfSkipResetUntil ? data.tfSkipResetUntil : 0);
        if (skipUntil > Date.now()) {
          await chrome.storage.local.remove('tfSkipResetUntil');
          return;
        }
        const next = await root.TubeFolders.Storage.updateSettings({ activeFilterFolderId: null });
        if (typeof onStateChange === 'function') onStateChange(next);
      } catch {
        // Ignore if invalidated
      } finally {
        resetCheckPending = false;
      }
    });
  }

  function maybeAutoLoadMore(browseEl, state, stats, onStateChange) {
    const key = `${stats.activeId || ''}|${stats.hideShorts}|${stats.hideWatched}|${stats.hideLive}|${stats.durationMode}`;
    if (autoLoadSessionKey !== key) {
      autoLoadSessionKey = key;
      autoLoadAttempts = 0;
      autoLoadLastTotal = 0;
      autoLoadWaitingUntil = 0;
      autoLoadExhausted = false;
      autoLoadInProgress = false;
      if (autoLoadTimer) {
        clearTimeout(autoLoadTimer);
        autoLoadTimer = null;
      }
    }

    if (!state.settings.autoLoadFeed || !stats.activeId || stats.shown >= 8 || stats.total === 0) {
      autoLoadInProgress = false;
      return;
    }

    if (stats.total > autoLoadLastTotal && autoLoadWaitingUntil > 0) {
      autoLoadWaitingUntil = 0;
    }

    if (Date.now() < autoLoadWaitingUntil) {
      autoLoadInProgress = true;
      return;
    }

    if (autoLoadExhausted || autoLoadAttempts >= 4) {
      autoLoadInProgress = false;
      return;
    }

    if (autoLoadAttempts > 0 && stats.total <= autoLoadLastTotal) {
      autoLoadExhausted = true;
      autoLoadInProgress = false;
      return;
    }

    if (autoLoadTimer) return;

    const continuation = browseEl.querySelector('ytd-continuation-item-renderer');
    if (!continuation) {
      autoLoadExhausted = true;
      autoLoadInProgress = false;
      return;
    }

    autoLoadInProgress = true;
    autoLoadLastTotal = stats.total;
    autoLoadAttempts++;

    autoLoadTimer = setTimeout(() => {
      autoLoadTimer = null;
      const prevY = window.scrollY;
      try {
        continuation.scrollIntoView({ behavior: 'auto', block: 'end' });
      } catch {
        // Ignore scroll errors
      }
      autoLoadWaitingUntil = Date.now() + 2200;
      setTimeout(() => {
        if (prevY < 350 && window.scrollY > 500) {
          window.scrollTo({ top: prevY, behavior: 'auto' });
        }
      }, 250);
      setTimeout(() => {
        if (typeof onStateChange === 'function') {
          onStateChange(state);
        }
      }, 2250);
    }, 550);
  }

  function renderPlaylistFilterBar(state, onStateChange) {
    if (!isPlaylistPage()) return;
    const browseEl =
      document.querySelector('ytd-browse[page-subtype="playlist"]:not([hidden])') ||
      document.querySelector('ytd-browse[page-subtype="playlist"]');
    if (!browseEl) return;

    const TF = root.TubeFolders;
    const { el, clearEl, getLang, t, buildChannelMatchLookup, getOrderedFolderTree } = TF;

    const existingBar = browseEl.querySelector('#tf-playlist-bar');
    if (!state.settings.enablePlaylistFilter) {
      if (existingBar) existingBar.remove();
      browseEl.querySelectorAll('.tf-feed-hidden').forEach((n) => n.classList.remove('tf-feed-hidden'));
      return;
    }

    const lookup = buildChannelMatchLookup(state);
    const rows = browseEl.querySelectorAll('ytd-playlist-video-renderer');
    const visibleVideoIds = [];
    let total = 0;
    let shown = 0;

    for (const row of rows) {
      total++;
      const candidate = extractChannelFromVideoCard(row);
      let visible = true;
      if (playlistFilterFolderId) {
        visible = candidate ? lookup.isCandidateInFolder(candidate, playlistFilterFolderId) : false;
      }
      if (visible && playlistHideWatched && isVideoCardWatched(row)) {
        visible = false;
      }
      if (visible && playlistDuration !== 'all' && !matchesDurationFilter(row, playlistDuration)) {
        visible = false;
      }
      if (visible) {
        shown++;
        const vid = extractVideoIdFromCard(row);
        if (vid) visibleVideoIds.push(vid);
      }
      row.classList.toggle('tf-feed-hidden', !visible);
    }

    const contentsHost =
      browseEl.querySelector('ytd-playlist-video-list-renderer #contents') ||
      browseEl.querySelector('ytd-section-list-renderer #contents') ||
      browseEl.querySelector('#primary');
    if (!contentsHost) return;

    let bar = existingBar;
    if (!bar) {
      bar = el('div', { id: 'tf-playlist-bar', className: 'tf-feed-bar' });
      contentsHost.parentNode.insertBefore(bar, contentsHost);
    }

    const lang = getLang(state.settings);
    const sig = JSON.stringify({
      lang,
      playlistFilterFolderId,
      playlistHideWatched,
      playlistDuration,
      shown,
      total,
      folders: state.folders.map((f) => [f.id, f.name, f.color, f.icon, f.parentId || null])
    });
    if (bar.dataset.tfSig === sig) return;
    bar.dataset.tfSig = sig;

    clearEl(bar);
    const chipsRow = el('div', { className: 'tf-chips-row' });

    function makePlaylistChip(label, folderId, extra) {
      const active = (playlistFilterFolderId || null) === (folderId || null);
      return el(
        'button',
        {
          type: 'button',
          className: 'tf-chip' + (active ? ' tf-chip-active' : ''),
          on: {
            click: () => {
              playlistFilterFolderId = folderId || null;
              renderPlaylistFilterBar(state, onStateChange);
            }
          }
        },
        [
          extra && extra.color ? el('span', { className: 'tf-dot', style: { backgroundColor: extra.color } }) : null,
          extra && extra.icon ? el('span', { className: 'tf-folder-emoji', text: extra.icon }) : null,
          el('span', { text: label })
        ]
      );
    }

    chipsRow.appendChild(makePlaylistChip(t(lang, 'all'), null));
    for (const { folder, depth } of getOrderedFolderTree(state)) {
      const prefix = depth > 0 ? '└ ' : '';
      chipsRow.appendChild(makePlaylistChip(prefix + folder.name, folder.id, { color: folder.color, icon: folder.icon }));
    }

    chipsRow.appendChild(
      el('button', {
        type: 'button',
        className: 'tf-chip tf-chip-toggle' + (playlistHideWatched ? ' tf-chip-active' : ''),
        text: '✓ ' + t(lang, 'hideWatched'),
        on: {
          click: () => {
            playlistHideWatched = !playlistHideWatched;
            renderPlaylistFilterBar(state, onStateChange);
          }
        }
      })
    );

    const durSel = el('select', {
      className: 'tf-select tf-chip-select',
      on: {
        change: (e) => {
          playlistDuration = e.target.value;
          renderPlaylistFilterBar(state, onStateChange);
        }
      }
    });
    durSel.appendChild(el('option', { value: 'all', text: t(lang, 'durationAll'), selected: playlistDuration === 'all' }));
    durSel.appendChild(el('option', { value: 'short', text: t(lang, 'durationShort'), selected: playlistDuration === 'short' }));
    durSel.appendChild(el('option', { value: 'medium', text: t(lang, 'durationMedium'), selected: playlistDuration === 'medium' }));
    durSel.appendChild(el('option', { value: 'long', text: t(lang, 'durationLong'), selected: playlistDuration === 'long' }));
    chipsRow.appendChild(durSel);

    if (visibleVideoIds.length > 0) {
      chipsRow.appendChild(
        el('button', {
          type: 'button',
          className: 'tf-chip tf-chip-action',
          text: '▶ ' + t(lang, 'playAllFeed') + ` (${Math.min(visibleVideoIds.length, 50)})`,
          on: { click: () => openPlayAllUrl(visibleVideoIds) }
        })
      );
    }

    bar.appendChild(chipsRow);
  }

  function renderHomeAndSearchBadges(state, onStateChange) {
    if (!state.settings.showHomeAndSearchBadges || !isHomeOrSearchPage()) return;
    const { buildChannelMatchLookup } = root.TubeFolders;
    const lookup = buildChannelMatchLookup(state);
    const folderMap = new Map(state.folders.map((f) => [f.id, f]));

    const cards = document.querySelectorAll(
      'ytd-browse[page-subtype="home"]:not([hidden]) ytd-rich-item-renderer, ytd-search ytd-video-renderer, ytd-search ytd-channel-renderer'
    );
    let processed = 0;
    for (const card of cards) {
      if (processed >= 80) break;
      const candidate = extractChannelFromVideoCard(card);
      if (!candidate) continue;
      enhanceVideoCard(card, candidate, state, lookup, folderMap, onStateChange);
      processed++;
    }
  }

  function renderFeedFilterBar(state, options) {
    const onStateChange = options && options.onStateChange;

    if (isPlaylistPage()) {
      renderPlaylistFilterBar(state, onStateChange);
    }
    if (isHomeOrSearchPage()) {
      renderHomeAndSearchBadges(state, onStateChange);
    }

    const onFeed = isSubscriptionsFeedPage();
    if (!onFeed) {
      wasOnFeed = false;
      autoLoadInProgress = false;
      if (autoLoadTimer) {
        clearTimeout(autoLoadTimer);
        autoLoadTimer = null;
      }
      return;
    }

    if (!wasOnFeed) {
      wasOnFeed = true;
      maybeCheckFeedEntryReset(state, onStateChange);
    }

    const browseEl =
      document.querySelector('ytd-browse[page-subtype="subscriptions"]:not([hidden])') ||
      document.querySelector('ytd-browse[page-subtype="subscriptions"]');
    if (!browseEl) return;

    const TF = root.TubeFolders;
    const { el, clearEl, svgIcon, ICONS, getLang, t, Storage, getOrderedFolderTree } = TF;

    const existingBar = browseEl.querySelector('#tf-feed-bar');
    if (!state.settings.showFeedFilterBar) {
      if (existingBar) existingBar.remove();
      browseEl.classList.remove('tf-feed-filtering-active');
      browseEl.querySelectorAll('.tf-feed-hidden').forEach((n) => n.classList.remove('tf-feed-hidden'));
      return;
    }

    const stats = applyFeedFilter(browseEl, state, onStateChange);
    maybeAutoLoadMore(browseEl, state, stats, onStateChange);

    const primary = browseEl.querySelector('#primary') || browseEl;
    let bar = existingBar;
    if (!bar) {
      bar = el('div', { id: 'tf-feed-bar', className: 'tf-feed-bar' });
      const anchorTarget =
        primary.querySelector('ytd-rich-grid-renderer, ytd-section-list-renderer') ||
        primary.firstElementChild;
      if (anchorTarget && anchorTarget.parentNode) {
        anchorTarget.parentNode.insertBefore(bar, anchorTarget);
      } else {
        primary.prepend(bar);
      }
    }

    const lang = getLang(state.settings);
    const activeId = state.settings.activeFilterFolderId;
    const folderTree = getOrderedFolderTree(state);

    const sig = JSON.stringify({
      lang,
      activeId,
      hideShorts: stats.hideShorts,
      hideWatched: stats.hideWatched,
      hideLive: stats.hideLive,
      durationMode: stats.durationMode,
      autoLoadInProgress,
      shown: stats.shown,
      total: stats.total,
      unwatched: Array.from(stats.subtreeUnwatched.entries()),
      folders: folderTree.map(({ folder, depth }) => [
        folder.id,
        folder.name,
        folder.color,
        folder.icon,
        depth,
        (state.folderChannels[folder.id] || []).length
      ])
    });
    if (bar.dataset.tfSig === sig) return;
    bar.dataset.tfSig = sig;

    clearEl(bar);

    const chipsRow = el('div', { className: 'tf-chips-row' });

    function makeChip(label, folderId, extra) {
      const active = (activeId || null) === (folderId || null);
      return el(
        'button',
        {
          type: 'button',
          className: 'tf-chip' + (active ? ' tf-chip-active' : ''),
          on: {
            click: async () => {
              const next = await Storage.updateSettings({ activeFilterFolderId: folderId || null });
              if (typeof onStateChange === 'function') onStateChange(next);
            }
          }
        },
        [
          extra && extra.color ? el('span', { className: 'tf-dot', style: { backgroundColor: extra.color } }) : null,
          extra && extra.icon ? el('span', { className: 'tf-folder-emoji', text: extra.icon }) : null,
          el('span', { text: label }),
          extra && extra.unwatched > 0
            ? el('span', { className: 'tf-chip-unwatched', text: String(extra.unwatched) })
            : extra && extra.count !== undefined
              ? el('span', { className: 'tf-chip-count', text: String(extra.count) })
              : null
        ]
      );
    }

    chipsRow.appendChild(makeChip(t(lang, 'all'), null));
    chipsRow.appendChild(makeChip(t(lang, 'unsorted'), '__unsorted__'));

    for (const { folder, depth } of folderTree) {
      const count = (state.folderChannels[folder.id] || []).length;
      const unwatched = stats.subtreeUnwatched.get(folder.id) || 0;
      const prefix = depth > 0 ? '└ ' : '';
      chipsRow.appendChild(
        makeChip(prefix + folder.name, folder.id, {
          color: folder.color,
          icon: folder.icon || '📁',
          count,
          unwatched
        })
      );
    }

    chipsRow.appendChild(
      el('button', {
        type: 'button',
        className: 'tf-chip tf-chip-toggle' + (stats.hideShorts ? ' tf-chip-active' : ''),
        text: '🚫 ' + t(lang, 'hideShorts'),
        on: {
          click: async () => {
            const next = await Storage.updateSettings({ hideShortsInFeed: !stats.hideShorts });
            if (typeof onStateChange === 'function') onStateChange(next);
          }
        }
      })
    );

    chipsRow.appendChild(
      el('button', {
        type: 'button',
        className: 'tf-chip tf-chip-toggle' + (stats.hideWatched ? ' tf-chip-active' : ''),
        text: '✓ ' + t(lang, 'hideWatched'),
        on: {
          click: async () => {
            const next = await Storage.updateSettings({ hideWatchedInFeed: !stats.hideWatched });
            if (typeof onStateChange === 'function') onStateChange(next);
          }
        }
      })
    );

    chipsRow.appendChild(
      el('button', {
        type: 'button',
        className: 'tf-chip tf-chip-toggle' + (stats.hideLive ? ' tf-chip-active' : ''),
        text: '📡 ' + t(lang, 'hideLive'),
        on: {
          click: async () => {
            const next = await Storage.updateSettings({ hideLiveAndPremieres: !stats.hideLive });
            if (typeof onStateChange === 'function') onStateChange(next);
          }
        }
      })
    );

    const durSel = el('select', {
      className: 'tf-select tf-chip-select',
      on: {
        change: async (e) => {
          const next = await Storage.updateSettings({ durationFilter: e.target.value });
          if (typeof onStateChange === 'function') onStateChange(next);
        }
      }
    });
    durSel.appendChild(el('option', { value: 'all', text: t(lang, 'durationAll'), selected: stats.durationMode === 'all' }));
    durSel.appendChild(el('option', { value: 'short', text: t(lang, 'durationShort'), selected: stats.durationMode === 'short' }));
    durSel.appendChild(el('option', { value: 'medium', text: t(lang, 'durationMedium'), selected: stats.durationMode === 'medium' }));
    durSel.appendChild(el('option', { value: 'long', text: t(lang, 'durationLong'), selected: stats.durationMode === 'long' }));
    chipsRow.appendChild(durSel);

    if (stats.visibleVideoIds.length > 0 && stats.isFiltering) {
      chipsRow.appendChild(
        el('button', {
          type: 'button',
          className: 'tf-chip tf-chip-playall',
          text: '▶ ' + t(lang, 'playAllFeed') + ` (${Math.min(stats.visibleVideoIds.length, 50)})`,
          on: { click: () => openPlayAllUrl(stats.visibleVideoIds) }
        })
      );
    }

    const manageBtn = el(
      'button',
      {
        type: 'button',
        className: 'tf-chip tf-chip-action',
        title: t(lang, 'openManager'),
        on: { click: () => Storage.openManager() }
      },
      [svgIcon(ICONS.settings, 14), el('span', { text: t(lang, 'openManager') })]
    );
    chipsRow.appendChild(manageBtn);

    bar.appendChild(chipsRow);

    if (stats.isFiltering) {
      const statusText = autoLoadInProgress
        ? t(lang, 'autoLoadingFeed') + ' (' + t(lang, 'showingVideos', { shown: stats.shown, total: stats.total }) + ')'
        : stats.shown > 0
          ? t(lang, 'showingVideos', { shown: stats.shown, total: stats.total })
          : t(lang, 'noVideosForFolder');

      const statusRow = el('div', { className: 'tf-feed-status-row' }, [
        el('span', { className: 'tf-feed-status-text', text: statusText }),
        el('div', { style: { display: 'flex', gap: '6px' } }, [
          el('button', {
            type: 'button',
            className: 'tf-btn-secondary tf-btn-sm',
            text: t(lang, 'resetFilterBtn'),
            on: {
              click: async () => {
                const next = await Storage.updateSettings({
                  activeFilterFolderId: null,
                  hideShortsInFeed: false,
                  hideWatchedInFeed: false,
                  hideLiveAndPremieres: false,
                  durationFilter: 'all'
                });
                if (typeof onStateChange === 'function') onStateChange(next);
              }
            }
          }),
          el('button', {
            type: 'button',
            className: 'tf-btn-secondary tf-btn-sm',
            text: t(lang, 'loadMoreHint'),
            on: {
              click: () => {
                window.scrollTo({ top: document.documentElement.scrollHeight - 400, behavior: 'smooth' });
              }
            }
          })
        ])
      ]);
      bar.appendChild(statusRow);
    }
  }

  return {
    isSubscriptionsFeedPage,
    renderFeedFilterBar
  };
});
