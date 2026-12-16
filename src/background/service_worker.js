importScripts(
  '../shared/i18n.js',
  '../shared/models.js',
  '../shared/youtubeParser.js',
  '../shared/storage.js'
);

(function () {
  'use strict';

  const {
    t,
    getLang,
    normalizeLang,
    createDefaultState,
    sanitizeAndMigrateState,
    parseChannelIdentifier,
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
    applyAutoRulesToUnsorted,
    createSuggestedAutoRules,
    parseImportJson,
    importFromText,
    buildCompactSyncPayload,
    splitSyncChunks,
    reassembleSyncChunks,
    mergeCompactSyncPayload,
    fetchAllSubscribedChannels,
    fetchRssForChannels,
    Storage
  } = globalThis.TubeFolders;

  const STORAGE_KEY = Storage.STORAGE_KEY;
  const AUTO_SYNC_ALARM = 'tf_auto_sync';
  const CLOUD_SYNC_ACTIONS = new Set([
    'CREATE_FOLDER',
    'UPDATE_FOLDER',
    'DELETE_FOLDER',
    'REORDER_FOLDERS',
    'MOVE_CHANNEL',
    'TOGGLE_CHANNEL_FOLDER',
    'REMOVE_CHANNEL_FROM_FOLDER',
    'BULK_MOVE_CHANNELS',
    'SET_CHANNEL_META',
    'CREATE_STARTER_FOLDERS',
    'ADD_AUTO_RULE',
    'DELETE_AUTO_RULE',
    'APPLY_AUTO_RULES',
    'CREATE_SUGGESTED_RULES',
    'PURGE_UNSUBSCRIBED',
    'IMPORT_DATA',
    'IMPORT_UNIVERSAL',
    'RESET_DATA'
  ]);

  let mutationChain = Promise.resolve();
  let cloudPushTimer = null;
  let applyingCloudPull = false;
  let lastMenuSignature = '';
  let menuRebuildChain = Promise.resolve();

  function enqueueMutation(mutator, options) {
    const opts = options || {};
    const task = mutationChain.then(async () => {
      const data = await chrome.storage.local.get(STORAGE_KEY);
      const current = sanitizeAndMigrateState(data[STORAGE_KEY]);
      const result = await mutator(current);
      const nextState = result && result.state ? result.state : result;
      const clean = sanitizeAndMigrateState(nextState);
      if (opts.markCloudUpdated) {
        clean.cloudUpdatedAt = Date.now();
      }
      await chrome.storage.local.set({ [STORAGE_KEY]: clean });
      return {
        state: clean,
        extra: result && result.extra ? result.extra : undefined
      };
    });

    mutationChain = task.catch(() => {});
    return task;
  }

  async function pushToCloudSync(state) {
    if (!state || !state.settings || !state.settings.cloudSyncEnabled) return;
    if (!chrome.storage || !chrome.storage.sync) return;

    const payload = buildCompactSyncPayload(state);
    const chunksObj = splitSyncChunks(payload);
    const existingSync = await chrome.storage.sync.get(null);
    const keysToRemove = Object.keys(existingSync).filter(
      (k) => k.startsWith('tfSync_') && chunksObj[k] === undefined
    );
    if (keysToRemove.length > 0) {
      await chrome.storage.sync.remove(keysToRemove);
    }
    await chrome.storage.sync.set(chunksObj);
  }

  function scheduleCloudPush(state) {
    if (applyingCloudPull || !state || !state.settings || !state.settings.cloudSyncEnabled) return;
    if (cloudPushTimer) clearTimeout(cloudPushTimer);
    cloudPushTimer = setTimeout(async () => {
      cloudPushTimer = null;
      try {
        const latestData = await chrome.storage.local.get(STORAGE_KEY);
        const latestState = sanitizeAndMigrateState(latestData[STORAGE_KEY]);
        await pushToCloudSync(latestState);
      } catch {
        // Non-fatal if sync quota or browser sign-in is unavailable
      }
    }, 600);
  }

  async function pullFromCloudSync(forcePull) {
    if (!chrome.storage || !chrome.storage.sync) return null;
    const syncData = await chrome.storage.sync.get(null);
    const remotePayload = reassembleSyncChunks(syncData);
    if (!remotePayload) return null;

    applyingCloudPull = true;
    try {
      const { state } = await enqueueMutation((current) => {
        if (!forcePull && !current.settings.cloudSyncEnabled) {
          return current;
        }
        const localTs = current.cloudUpdatedAt || 0;
        if (!forcePull && (remotePayload.ts || 0) <= localTs) {
          return current;
        }
        return mergeCompactSyncPayload(current, remotePayload);
      });
      return state;
    } finally {
      applyingCloudPull = false;
    }
  }

  function scheduleAutoSyncAlarm(hours) {
    if (!chrome.alarms) return;
    chrome.alarms.clear(AUTO_SYNC_ALARM, () => {
      const interval = Number(hours) || 0;
      if (interval > 0) {
        chrome.alarms.create(AUTO_SYNC_ALARM, {
          periodInMinutes: interval * 60
        });
      }
    });
  }

  function rebuildContextMenus(state) {
    if (!chrome.contextMenus) return;
    const lang = getLang(state && state.settings);
    const folders = state && Array.isArray(state.folders) ? state.folders : [];
    const sig = lang + ':' + folders.map((f) => `${f.id}|${f.name}|${f.icon || ''}`).join(';');
    if (sig === lastMenuSignature) return;
    lastMenuSignature = sig;

    menuRebuildChain = menuRebuildChain
      .then(
        () =>
          new Promise((resolve) => {
            chrome.contextMenus.removeAll(() => {
              void chrome.runtime.lastError;
              const targetPatterns = [
                'https://www.youtube.com/@*',
                'https://www.youtube.com/channel/*',
                'https://www.youtube.com/c/*',
                'https://www.youtube.com/user/*'
              ];

              chrome.contextMenus.create(
                {
                  id: 'tf_root',
                  title: t(lang, 'contextMenuRoot'),
                  contexts: ['link'],
                  targetUrlPatterns: targetPatterns
                },
                () => void chrome.runtime.lastError
              );

              for (const f of folders) {
                chrome.contextMenus.create(
                  {
                    id: 'tf_move_' + f.id,
                    parentId: 'tf_root',
                    title: `${f.icon || '📁'} ${f.name}`,
                    contexts: ['link'],
                    targetUrlPatterns: targetPatterns
                  },
                  () => void chrome.runtime.lastError
                );
              }

              if (folders.length > 0) {
                chrome.contextMenus.create(
                  {
                    id: 'tf_sep',
                    parentId: 'tf_root',
                    type: 'separator',
                    contexts: ['link'],
                    targetUrlPatterns: targetPatterns
                  },
                  () => void chrome.runtime.lastError
                );
              }

              chrome.contextMenus.create(
                {
                  id: 'tf_remove_all',
                  parentId: 'tf_root',
                  title: t(lang, 'contextMenuRemove'),
                  contexts: ['link'],
                  targetUrlPatterns: targetPatterns
                },
                () => {
                  void chrome.runtime.lastError;
                  resolve();
                }
              );
            });
          })
      )
      .catch(() => {});
  }

  async function applyAction(action, payload) {
    const syncRelevant =
      CLOUD_SYNC_ACTIONS.has(action) ||
      (action === 'UPDATE_SETTINGS' &&
        payload &&
        ['multiFolderMode', 'hideFolderedInSidebar', 'hideShortsInFeed', 'hideWatchedInFeed', 'resetFilterOnVisit'].some(
          (k) => payload[k] !== undefined
        ));

    let res;
    switch (action) {
      case 'CREATE_FOLDER':
        res = await enqueueMutation(
          (state) => {
            const { state: next, folder } = createFolder(state, payload || {});
            return { state: next, extra: { folder } };
          },
          { markCloudUpdated: true }
        );
        break;

      case 'UPDATE_FOLDER':
        res = await enqueueMutation(
          (state) => updateFolder(state, payload.folderId, payload.patch),
          { markCloudUpdated: true }
        );
        break;

      case 'DELETE_FOLDER':
        res = await enqueueMutation(
          (state) => deleteFolder(state, payload.folderId),
          { markCloudUpdated: true }
        );
        break;

      case 'REORDER_FOLDERS':
        res = await enqueueMutation(
          (state) => reorderFolders(state, payload.orderedIds),
          { markCloudUpdated: true }
        );
        break;

      case 'MOVE_CHANNEL':
        res = await enqueueMutation(
          (state) => moveChannelToFolder(state, payload.channel, payload.folderId),
          { markCloudUpdated: true }
        );
        break;

      case 'TOGGLE_CHANNEL_FOLDER':
        res = await enqueueMutation(
          (state) => toggleChannelInFolder(state, payload.channel, payload.folderId),
          { markCloudUpdated: true }
        );
        break;

      case 'REMOVE_CHANNEL_FROM_FOLDER':
        res = await enqueueMutation(
          (state) => removeChannelFromFolder(state, payload.channel, payload.folderId),
          { markCloudUpdated: true }
        );
        break;

      case 'BULK_MOVE_CHANNELS':
        res = await enqueueMutation(
          (state) => bulkMoveChannels(state, payload.channels, payload.folderId),
          { markCloudUpdated: true }
        );
        break;

      case 'UPSERT_CHANNELS':
        res = await enqueueMutation((state) => upsertChannels(state, payload.channels, payload.options));
        break;

      case 'UPDATE_SETTINGS': {
        const enablingCloud = payload && payload.cloudSyncEnabled === true;
        res = await enqueueMutation(
          (state) => updateSettings(state, payload),
          { markCloudUpdated: syncRelevant }
        );
        if (payload && payload.autoSyncIntervalHours !== undefined) {
          scheduleAutoSyncAlarm(res.state.settings.autoSyncIntervalHours);
        }
        if (enablingCloud) {
          const pulled = await pullFromCloudSync(false);
          if (pulled) {
            res.state = pulled;
          } else {
            await pushToCloudSync(res.state);
          }
        }
        break;
      }

      case 'SET_CHANNEL_META':
        res = await enqueueMutation(
          (state) => setChannelMeta(state, payload.channel, payload.patch),
          { markCloudUpdated: true }
        );
        break;

      case 'PURGE_UNSUBSCRIBED':
        res = await enqueueMutation(
          (state) => {
            const { state: next, removedCount } = purgeUnsubscribedChannels(state);
            return { state: next, extra: { removedCount } };
          },
          { markCloudUpdated: true }
        );
        break;

      case 'CREATE_STARTER_FOLDERS':
        res = await enqueueMutation(
          (state) => {
            const { state: next, createdCount } = applyStarterFolders(state, payload && payload.lang);
            return { state: next, extra: { createdCount } };
          },
          { markCloudUpdated: true }
        );
        break;

      case 'ADD_AUTO_RULE':
        res = await enqueueMutation(
          (state) => addAutoRule(state, payload),
          { markCloudUpdated: true }
        );
        break;

      case 'DELETE_AUTO_RULE':
        res = await enqueueMutation(
          (state) => deleteAutoRule(state, payload.ruleId),
          { markCloudUpdated: true }
        );
        break;

      case 'APPLY_AUTO_RULES':
        res = await enqueueMutation(
          (state) => {
            const { state: next, movedCount } = applyAutoRulesToUnsorted(state);
            return { state: next, extra: { movedCount } };
          },
          { markCloudUpdated: true }
        );
        break;

      case 'CREATE_SUGGESTED_RULES':
        res = await enqueueMutation(
          (state) => {
            const { state: next, addedCount } = createSuggestedAutoRules(state);
            return { state: next, extra: { addedCount } };
          },
          { markCloudUpdated: true }
        );
        break;

      case 'IMPORT_DATA':
        res = await enqueueMutation(() => parseImportJson(payload.rawJson), { markCloudUpdated: true });
        break;

      case 'IMPORT_UNIVERSAL':
        res = await enqueueMutation(
          (state) => {
            const imported = importFromText(state, payload.rawText, payload.fileName);
            return {
              state: imported.state,
              extra: {
                format: imported.format,
                foldersAdded: imported.foldersAdded,
                channelsAdded: imported.channelsAdded
              }
            };
          },
          { markCloudUpdated: true }
        );
        break;

      case 'SET_SYNC_ERROR':
        res = await enqueueMutation((state) => ({
          ...state,
          lastSyncError: payload && payload.error ? String(payload.error) : null
        }));
        break;

      case 'RESET_DATA':
        res = await enqueueMutation(() => createDefaultState(), { markCloudUpdated: true });
        break;

      default:
        throw new Error('Unknown mutation action: ' + action);
    }

    if (res && res.state) {
      rebuildContextMenus(res.state);
      if (syncRelevant) {
        scheduleCloudPush(res.state);
      }
    }
    return res;
  }

  function sendTabMessage(tabId, msg) {
    return new Promise((resolve) => {
      try {
        chrome.tabs.sendMessage(tabId, msg, (resp) => {
          if (chrome.runtime.lastError) {
            resolve(null);
            return;
          }
          resolve(resp || null);
        });
      } catch {
        resolve(null);
      }
    });
  }

  async function syncSubscriptions() {
    let result = null;

    // Prefer running the fetch inside an active YouTube tab so 1st-party cookies/session are guaranteed
    try {
      const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
      const orderedTabs = tabs.slice().sort((a, b) => Number(b.active) - Number(a.active));
      for (const tab of orderedTabs) {
        if (!tab.id) continue;
        const tabResp = await sendTabMessage(tab.id, { type: 'TF_FETCH_CHANNELS_IN_PAGE' });
        if (tabResp && tabResp.ok && Array.isArray(tabResp.channels)) {
          result = tabResp;
          break;
        }
        if (tabResp && tabResp.reason === 'NOT_LOGGED_IN') {
          await applyAction('SET_SYNC_ERROR', { error: 'NOT_LOGGED_IN' });
          return tabResp;
        }
      }
    } catch {
      // Fall back to direct service worker fetch
    }

    if (!result) {
      result = await fetchAllSubscribedChannels();
    }

    if (!result || !result.ok) {
      const errMsg = (result && (result.reason === 'NOT_LOGGED_IN' ? 'NOT_LOGGED_IN' : result.error)) || 'Sync failed';
      await applyAction('SET_SYNC_ERROR', { error: errMsg });
      return result || { ok: false, reason: 'UNKNOWN', error: 'Sync failed' };
    }

    let rulesMoved = false;
    const { state } = await enqueueMutation((current) => {
      let next = upsertChannels(current, result.channels, {
        markMissingUnsubscribed: Boolean(result.complete && result.channels.length > 0),
        updateSyncTimestamp: true
      });
      next.lastSyncError = null;
      if (next.settings.autoApplyRulesOnSync && Array.isArray(next.autoRules) && next.autoRules.length > 0) {
        const applied = applyAutoRulesToUnsorted(next);
        next = applied.state;
        if (applied.movedCount > 0) {
          rulesMoved = true;
          next.cloudUpdatedAt = Date.now();
        }
      }
      return next;
    });

    if (rulesMoved) {
      scheduleCloudPush(state);
    }

    return {
      ok: true,
      count: result.channels.length,
      complete: Boolean(result.complete),
      state
    };
  }

  async function syncCloudNow() {
    const data = await chrome.storage.local.get(STORAGE_KEY);
    const localState = sanitizeAndMigrateState(data[STORAGE_KEY]);
    const syncData = await chrome.storage.sync.get(null);
    const remotePayload = reassembleSyncChunks(syncData);

    if (remotePayload && (remotePayload.ts || 0) > (localState.cloudUpdatedAt || 0)) {
      const merged = await pullFromCloudSync(true);
      if (merged) rebuildContextMenus(merged);
      return { ok: true, direction: 'pull', state: merged || localState };
    }

    const withCloud = localState.settings.cloudSyncEnabled
      ? localState
      : (await applyAction('UPDATE_SETTINGS', { cloudSyncEnabled: true })).state;
    await pushToCloudSync(withCloud);
    return { ok: true, direction: 'push', state: withCloud };
  }

  async function openManagerTab() {
    const managerUrl = chrome.runtime.getURL('src/manager/manager.html');
    const existing = await chrome.tabs.query({ url: managerUrl });
    if (existing && existing.length > 0) {
      const tab = existing[0];
      await chrome.tabs.update(tab.id, { active: true });
      if (tab.windowId !== undefined) {
        await chrome.windows.update(tab.windowId, { focused: true });
      }
      return { ok: true, tabId: tab.id };
    }
    const created = await chrome.tabs.create({ url: managerUrl });
    return { ok: true, tabId: created.id };
  }

  async function openSubscriptionsFeed(folderId) {
    await chrome.storage.local.set({ tfSkipResetUntil: Date.now() + 12000 });
    await applyAction('UPDATE_SETTINGS', {
      activeFilterFolderId: folderId || null
    });

    const targetUrl = 'https://www.youtube.com/feed/subscriptions';
    const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
    const activeTab = tabs.find((t) => t.active) || tabs[0];

    if (activeTab && activeTab.id) {
      const updateProps =
        activeTab.url && activeTab.url.startsWith(targetUrl)
          ? { active: true }
          : { url: targetUrl, active: true };
      await chrome.tabs.update(activeTab.id, updateProps);
      if (activeTab.windowId !== undefined) {
        await chrome.windows.update(activeTab.windowId, { focused: true });
      }
      return { ok: true, tabId: activeTab.id };
    }

    const created = await chrome.tabs.create({ url: targetUrl });
    return { ok: true, tabId: created.id };
  }

  async function fetchFolderRss(channelIds) {
    const data = await chrome.storage.local.get(STORAGE_KEY);
    const localState = sanitizeAndMigrateState(data[STORAGE_KEY]);
    const idSet = new Set(Array.isArray(channelIds) ? channelIds : []);
    const targets = Object.values(localState.channels).filter(
      (c) => c && c.channelId && (idSet.size === 0 || idSet.has(c.key) || idSet.has(c.channelId))
    );

    const res = await fetchRssForChannels(targets, { maxChannels: 80 });
    if (res.latestByChannel && Object.keys(res.latestByChannel).length > 0) {
      const updated = await enqueueMutation((st) => updateChannelActivity(st, res.latestByChannel));
      return { ok: true, videos: res.videos, state: updated.state };
    }
    return { ok: true, videos: res.videos, state: localState };
  }

  async function bootstrapWorker() {
    const data = await chrome.storage.local.get(STORAGE_KEY);
    let state;
    if (!data[STORAGE_KEY]) {
      state = createDefaultState();
      try {
        if (chrome.i18n && typeof chrome.i18n.getUILanguage === 'function') {
          state.settings.language = normalizeLang(chrome.i18n.getUILanguage());
        }
      } catch {
        // Keep default language
      }
      await chrome.storage.local.set({ [STORAGE_KEY]: state });
    } else {
      state = sanitizeAndMigrateState(data[STORAGE_KEY]);
      await chrome.storage.local.set({ [STORAGE_KEY]: state });
    }
    rebuildContextMenus(state);
    scheduleAutoSyncAlarm(state.settings.autoSyncIntervalHours);
    if (state.settings.cloudSyncEnabled) {
      pullFromCloudSync(false).catch(() => {});
    }
  }

  chrome.runtime.onInstalled.addListener(() => {
    bootstrapWorker().catch(() => {});
  });

  chrome.runtime.onStartup.addListener(() => {
    bootstrapWorker().catch(() => {});
  });

  if (chrome.alarms) {
    chrome.alarms.onAlarm.addListener((alarm) => {
      if (alarm && alarm.name === AUTO_SYNC_ALARM) {
        syncSubscriptions().catch(() => {});
      }
    });
  }

  if (chrome.contextMenus) {
    chrome.contextMenus.onClicked.addListener(async (info) => {
      if (!info || !info.linkUrl) return;
      const parsed = parseChannelIdentifier(info.linkUrl);
      if (!parsed) return;
      const menuId = String(info.menuItemId || '');
      if (menuId === 'tf_remove_all') {
        await applyAction('REMOVE_CHANNEL_FROM_FOLDER', { channel: parsed, folderId: null }).catch(() => {});
      } else if (menuId.startsWith('tf_move_')) {
        const folderId = menuId.slice('tf_move_'.length);
        await applyAction('MOVE_CHANNEL', { channel: parsed, folderId }).catch(() => {});
      }
    });
  }

  if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'sync' && (changes.tfSyncMeta || Object.keys(changes).some((k) => k.startsWith('tfSync_')))) {
        pullFromCloudSync(false)
          .then((st) => {
            if (st) rebuildContextMenus(st);
          })
          .catch(() => {});
      }
    });
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== 'object') return false;

    if (message.type === 'TF_MUTATE') {
      applyAction(message.action, message.payload)
        .then((res) => sendResponse({ ok: true, state: res.state, extra: res.extra }))
        .catch((err) => sendResponse({ ok: false, error: err && err.message ? err.message : String(err) }));
      return true;
    }

    if (message.type === 'TF_SYNC_SUBSCRIPTIONS') {
      syncSubscriptions()
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ ok: false, reason: 'ERROR', error: err && err.message ? err.message : String(err) }));
      return true;
    }

    if (message.type === 'TF_CLOUD_SYNC_NOW') {
      syncCloudNow()
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ ok: false, error: err && err.message ? err.message : String(err) }));
      return true;
    }

    if (message.type === 'TF_FETCH_RSS_FEED') {
      fetchFolderRss(message.channelIds)
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ ok: false, error: err && err.message ? err.message : String(err) }));
      return true;
    }

    if (message.type === 'TF_OPEN_MANAGER') {
      openManagerTab()
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ ok: false, error: err && err.message ? err.message : String(err) }));
      return true;
    }

    if (message.type === 'TF_OPEN_FEED') {
      openSubscriptionsFeed(message.folderId)
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ ok: false, error: err && err.message ? err.message : String(err) }));
      return true;
    }

    return false;
  });
})();
