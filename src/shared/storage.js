(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.TubeFolders = root.TubeFolders || {};
  Object.assign(root.TubeFolders, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const STORAGE_KEY = 'tubeFoldersState';

  function getModels() {
    return root.TubeFolders || (typeof require === 'function' ? require('./models') : {});
  }

  function isRuntimeAvailable() {
    try {
      return Boolean(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id);
    } catch {
      return false;
    }
  }

  async function getState() {
    const Models = getModels();
    if (!isRuntimeAvailable() || !chrome.storage || !chrome.storage.local) {
      return Models.createDefaultState();
    }
    try {
      const data = await chrome.storage.local.get(STORAGE_KEY);
      return Models.sanitizeAndMigrateState(data[STORAGE_KEY]);
    } catch {
      return Models.createDefaultState();
    }
  }

  function sendRuntimeMessage(message) {
    return new Promise((resolve, reject) => {
      if (!isRuntimeAvailable()) {
        reject(new Error('Extension context invalidated'));
        return;
      }
      try {
        chrome.runtime.sendMessage(message, (response) => {
          const err = chrome.runtime.lastError;
          if (err) {
            reject(new Error(err.message || 'Runtime message failed'));
            return;
          }
          if (response && response.ok === false && response.error && !response.reason) {
            reject(new Error(response.error));
            return;
          }
          resolve(response);
        });
      } catch (e) {
        reject(e);
      }
    });
  }

  async function mutateWithMeta(action, payload) {
    const resp = await sendRuntimeMessage({
      type: 'TF_MUTATE',
      action,
      payload
    });
    return {
      state: resp && resp.state ? resp.state : await getState(),
      extra: (resp && resp.extra) || {}
    };
  }

  async function mutate(action, payload) {
    const res = await mutateWithMeta(action, payload);
    return res.state;
  }

  function subscribe(onChange) {
    if (!isRuntimeAvailable() || !chrome.storage || !chrome.storage.onChanged) {
      return () => {};
    }
    const Models = getModels();
    const handler = (changes, areaName) => {
      if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
      const next = Models.sanitizeAndMigrateState(changes[STORAGE_KEY].newValue);
      onChange(next);
    };
    chrome.storage.onChanged.addListener(handler);
    return () => {
      try {
        chrome.storage.onChanged.removeListener(handler);
      } catch {
        // Ignore if context already torn down
      }
    };
  }

  const Storage = {
    STORAGE_KEY,
    isRuntimeAvailable,
    getState,
    mutate,
    subscribe,
    createFolder: (payload) => mutate('CREATE_FOLDER', payload),
    updateFolder: (folderId, patch) => mutate('UPDATE_FOLDER', { folderId, patch }),
    deleteFolder: (folderId) => mutate('DELETE_FOLDER', { folderId }),
    reorderFolders: (orderedIds) => mutate('REORDER_FOLDERS', { orderedIds }),
    moveChannel: (channel, folderId) => mutate('MOVE_CHANNEL', { channel, folderId }),
    toggleChannelFolder: (channel, folderId) => mutate('TOGGLE_CHANNEL_FOLDER', { channel, folderId }),
    removeChannelFromFolder: (channel, folderId) => mutate('REMOVE_CHANNEL_FROM_FOLDER', { channel, folderId }),
    bulkMoveChannels: (channels, folderId) => mutate('BULK_MOVE_CHANNELS', { channels, folderId }),
    upsertChannels: (channels, options) => mutate('UPSERT_CHANNELS', { channels, options }),
    updateSettings: (patch) => mutate('UPDATE_SETTINGS', patch),
    setChannelMeta: (channel, patch) => mutate('SET_CHANNEL_META', { channel, patch }),
    createStarterFolders: (lang) => mutateWithMeta('CREATE_STARTER_FOLDERS', { lang }),
    addAutoRule: (keyword, folderId) => mutate('ADD_AUTO_RULE', { keyword, folderId }),
    deleteAutoRule: (ruleId) => mutate('DELETE_AUTO_RULE', { ruleId }),
    applyAutoRules: () => mutateWithMeta('APPLY_AUTO_RULES', {}),
    createSuggestedRules: () => mutateWithMeta('CREATE_SUGGESTED_RULES', {}),
    purgeUnsubscribed: () => mutateWithMeta('PURGE_UNSUBSCRIBED', {}),
    importData: (rawJson) => mutate('IMPORT_DATA', { rawJson }),
    importUniversal: (rawText, fileName) => mutateWithMeta('IMPORT_UNIVERSAL', { rawText, fileName }),
    setLastSyncError: (error) => mutate('SET_SYNC_ERROR', { error }),
    resetData: () => mutate('RESET_DATA', {}),
    syncSubscriptions: () => sendRuntimeMessage({ type: 'TF_SYNC_SUBSCRIPTIONS' }),
    syncCloudNow: () => sendRuntimeMessage({ type: 'TF_CLOUD_SYNC_NOW' }),
    fetchRssFeed: (channelIds) => sendRuntimeMessage({ type: 'TF_FETCH_RSS_FEED', channelIds }),
    openManager: () => sendRuntimeMessage({ type: 'TF_OPEN_MANAGER' }),
    openSubscriptionsFeed: (folderId) => sendRuntimeMessage({ type: 'TF_OPEN_FEED', folderId }),
    async checkGitHubUpdate(repoInput) {
      const repo = root.TubeFolders.normalizeGitHubRepo(repoInput);
      if (!repo) {
        throw new Error('INVALID_REPO');
      }
      if (chrome.permissions && typeof chrome.permissions.request === 'function') {
        const granted = await chrome.permissions.request({
          origins: ['https://api.github.com/*']
        });
        if (!granted) {
          throw new Error('PERMISSION_DENIED');
        }
      }
      const url = 'https://api.github.com/repos/' + repo + '/releases/latest';
      const resp = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store'
      });
      if (!resp.ok) {
        throw new Error('HTTP ' + resp.status);
      }
      const payload = await resp.json();
      const currentVersion =
        chrome.runtime && typeof chrome.runtime.getManifest === 'function'
          ? chrome.runtime.getManifest().version
          : '1.0.0';
      const evaluated = root.TubeFolders.evaluateReleaseUpdate(currentVersion, payload);
      if (!evaluated) {
        throw new Error('NO_RELEASE_FOUND');
      }
      return { repo, ...evaluated };
    }
  };

  return { Storage };
});
