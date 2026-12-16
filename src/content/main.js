(function (root) {
  'use strict';

  const TF = root.TubeFolders;
  const {
    Storage,
    fetchAllSubscribedChannels,
    isOwnNode,
    findSubscriptionsSection,
    collectSidebarChannels,
    renderSidebarFolders,
    renderFeedFilterBar,
    collectChannelsPageItems,
    renderChannelsPage,
    renderChannelBadges,
    initSubscribeWatcher,
    initGlobalChannelDragHandlers,
    closeFolderPicker
  } = TF;

  let currentState = null;
  let renderTimer = null;
  let passiveSyncTimer = null;
  let initialSyncTriggered = false;
  const seenPassiveFingerprints = new Map();

  function onStateChange(nextState) {
    if (!nextState) return;
    currentState = nextState;
    scheduleRender();
  }

  function runRender() {
    if (!currentState || !Storage.isRuntimeAvailable()) return;

    try {
      renderSidebarFolders(currentState, { onStateChange });
      renderFeedFilterBar(currentState, { onStateChange });
      renderChannelsPage(currentState, { onStateChange });
      renderChannelBadges(currentState, { onStateChange });
    } catch {
      // Protect YouTube page if transient DOM transition occurs
    }

    schedulePassiveDiscovery();
  }

  function scheduleRender() {
    if (renderTimer) clearTimeout(renderTimer);
    renderTimer = setTimeout(() => {
      renderTimer = null;
      runRender();
    }, 100);
  }

  function schedulePassiveDiscovery() {
    if (passiveSyncTimer) clearTimeout(passiveSyncTimer);
    passiveSyncTimer = setTimeout(async () => {
      passiveSyncTimer = null;
      if (!currentState || !Storage.isRuntimeAvailable()) return;

      const section = findSubscriptionsSection();
      const sidebarList = section ? collectSidebarChannels(section) : [];
      const pageList = collectChannelsPageItems();
      const combined = [...sidebarList, ...pageList];
      if (combined.length === 0) return;

      const fresh = [];
      for (const ch of combined) {
        const fp = `${ch.channelId || ''}|${ch.handle || ''}|${ch.title || ''}|${ch.avatar || ''}`;
        if (seenPassiveFingerprints.get(ch.key) !== fp) {
          seenPassiveFingerprints.set(ch.key, fp);
          // Also check if already stored identically
          const existing = currentState.channels[ch.key] || (ch.handle && currentState.channels[currentState.aliases?.[ch.handle]]);
          if (
            !existing ||
            (ch.title && existing.title !== ch.title) ||
            (ch.avatar && !existing.avatar)
          ) {
            fresh.push(ch);
          }
        }
      }

      if (fresh.length > 0) {
        try {
          const next = await Storage.upsertChannels(fresh, { markMissingUnsubscribed: false });
          currentState = next;
        } catch {
          // Ignore if context invalidated
        }
      }
    }, 600);
  }

  async function maybeRunInitialSync() {
    if (initialSyncTriggered || !currentState || currentState.lastSyncAt !== null) return;
    initialSyncTriggered = true;
    setTimeout(async () => {
      try {
        const res = await fetchAllSubscribedChannels();
        if (res && res.ok && Array.isArray(res.channels) && res.channels.length > 0) {
          let next = await Storage.upsertChannels(res.channels, {
            markMissingUnsubscribed: Boolean(res.complete),
            updateSyncTimestamp: true
          });
          if (next.lastSyncError) {
            next = await Storage.setLastSyncError(null);
          }
          onStateChange(next);
        } else if (res && !res.ok) {
          const errMsg = res.reason === 'NOT_LOGGED_IN' ? 'NOT_LOGGED_IN' : (res.error || 'Sync failed');
          const next = await Storage.setLastSyncError(errMsg);
          onStateChange(next);
        }
      } catch {
        // Non-fatal: user can manually trigger sync anytime
      }
    }, 1200);
  }

  function registerMessageListener() {
    if (!Storage.isRuntimeAvailable()) return;
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || typeof message !== 'object') return false;
      if (message.type === 'TF_FETCH_CHANNELS_IN_PAGE') {
        fetchAllSubscribedChannels()
          .then((res) => sendResponse(res))
          .catch((err) =>
            sendResponse({ ok: false, reason: 'ERROR', error: err && err.message ? err.message : String(err) })
          );
        return true;
      }
      return false;
    });
  }

  function observeDomMutations() {
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (isOwnNode(m.target)) continue;
        let onlyOwn = true;
        if (m.addedNodes && m.addedNodes.length > 0) {
          for (const n of m.addedNodes) {
            if (!isOwnNode(n)) {
              onlyOwn = false;
              break;
            }
          }
        } else if (m.type === 'attributes') {
          onlyOwn = false;
        }
        if (!onlyOwn) {
          scheduleRender();
          return;
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  async function init() {
    if (!Storage.isRuntimeAvailable()) return;

    registerMessageListener();
    currentState = await Storage.getState();

    Storage.subscribe((next) => {
      currentState = next;
      scheduleRender();
    });

    window.addEventListener('yt-navigate-finish', () => {
      closeFolderPicker();
      scheduleRender();
    });
    window.addEventListener('yt-page-data-updated', scheduleRender);
    window.addEventListener('popstate', () => {
      closeFolderPicker();
      scheduleRender();
    });

    observeDomMutations();
    initGlobalChannelDragHandlers();
    if (typeof initSubscribeWatcher === 'function') {
      initSubscribeWatcher({
        getState: () => currentState,
        onStateChange
      });
    }

    document.addEventListener('keydown', (e) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.code !== 'KeyF') return;
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
      const badge =
        document.getElementById('tf-watch-page-badge') ||
        document.getElementById('tf-channel-page-badge');
      if (badge) {
        e.preventDefault();
        badge.click();
      }
    });

    runRender();
    maybeRunInitialSync();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
