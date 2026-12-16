(function () {
  'use strict';

  const {
    DONATE_WALLETS,
    FOLDER_COLORS,
    FOLDER_ICONS,
    LANGUAGES,
    getLang,
    t,
    normalizeFolderColor,
    normalizeFolderIcon,
    resolveUiTheme,
    parseChannelIdentifier,
    getAllFolderedChannelKeys,
    getChannelFolderIds,
    getFolderDescendantIds,
    getOrderedFolderTree,
    exportStateJson,
    exportStateOpml,
    exportChannelsCsv,
    Storage
  } = globalThis.TubeFolders;

  const app = document.getElementById('app');

  let state = null;
  let activeView = 'all'; // 'all' | '__unsorted__' | folderId
  let searchQuery = '';
  let sortMode = 'az'; // 'az' | 'za' | 'recent'
  let selectedKeys = new Set();
  let lastShiftClickedKey = null;
  let bulkTargetFolderId = '';
  let draggedChannelKeys = [];
  let editingFolderId = null;
  let editDraft = null;
  let openEmojiTarget = null;
  let showManualAdd = false;
  let showSettingsModal = false;
  let showSpeedSortModal = false;
  let showAutoRulesModal = false;
  let showRssModal = false;
  let rssLoading = false;
  let rssVideos = [];
  let rssScopeTitle = '';
  let checkingUpdate = false;
  let updateResult = null;
  let updateError = '';
  let speedSortSkipped = new Set();
  let speedSortHistory = [];
  let speedSortSortedCount = 0;
  let speedSortNewFolderOpen = false;
  let speedSortNewFolderName = '';
  let ruleKeywordInput = '';
  let ruleFolderId = '';
  let syncing = false;
  let statusBanner = null;
  let renderLimit = 200;

  let newFolderName = '';
  let newFolderColor = FOLDER_COLORS[0];
  let newFolderIcon = FOLDER_ICONS[0];
  let newFolderParentId = '';

  function applyUiTheme(themeMode) {
    const prefersLight =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: light)').matches;
    document.documentElement.dataset.theme = resolveUiTheme(themeMode, prefersLight);
  }

  function createEmojiPickerBlock({ icon, targetKey, onSelect, lang }) {
    const isOpen = openEmojiTarget === targetKey;
    const currentIcon = normalizeFolderIcon(icon, FOLDER_ICONS[0]);
    const button = el('button', {
      type: 'button',
      className: 'emoji-btn' + (isOpen ? ' open' : ''),
      title: t(lang, 'iconLabel'),
      text: currentIcon,
      on: {
        click: () => {
          openEmojiTarget = isOpen ? null : targetKey;
          render();
        }
      }
    });

    if (!isOpen) return { button, popover: null };

    let customVal = '';
    const customInput = el('input', {
      type: 'text',
      className: 'input emoji-custom-input',
      placeholder: t(lang, 'customEmojiPlaceholder'),
      on: {
        input: (e) => {
          customVal = e.target.value;
        },
        keydown: (e) => {
          if (e.key === 'Enter' && customVal.trim()) {
            e.preventDefault();
            onSelect(normalizeFolderIcon(customVal));
            openEmojiTarget = null;
            render();
          }
        }
      }
    });

    const grid = el(
      'div',
      { className: 'emoji-grid' },
      FOLDER_ICONS.map((ic) =>
        el('button', {
          type: 'button',
          className: 'emoji-choice' + (ic === currentIcon ? ' selected' : ''),
          text: ic,
          on: {
            click: () => {
              onSelect(ic);
              openEmojiTarget = null;
              render();
            }
          }
        })
      )
    );

    const popover = el('div', { className: 'emoji-popover' }, [
      grid,
      el('div', { className: 'emoji-custom-row' }, [
        customInput,
        el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          text: 'OK',
          on: {
            click: () => {
              if (!customVal.trim()) return;
              onSelect(normalizeFolderIcon(customVal));
              openEmojiTarget = null;
              render();
            }
          }
        })
      ])
    ]);

    return { button, popover };
  }

  function createColorSwatches({ color, onSelect, lang }) {
    const normColor = normalizeFolderColor(color, FOLDER_COLORS[0]);
    const isPreset = FOLDER_COLORS.some((c) => c.toLowerCase() === normColor);
    const items = FOLDER_COLORS.map((c) =>
      el('button', {
        type: 'button',
        className: 'swatch' + (c.toLowerCase() === normColor ? ' selected' : ''),
        style: { backgroundColor: c },
        title: c,
        on: {
          click: () => onSelect(c)
        }
      })
    );

    const colorInput = el('input', {
      type: 'color',
      className: 'swatch-color-input',
      value: normColor,
      title: t(lang, 'customColor'),
      on: {
        change: (e) => onSelect(normalizeFolderColor(e.target.value, normColor))
      }
    });

    items.push(
      el(
        'label',
        {
          className: 'swatch swatch-custom' + (!isPreset ? ' selected' : ''),
          title: t(lang, 'customColor'),
          style: !isPreset ? { background: normColor } : undefined
        },
        colorInput
      )
    );

    return el('div', { className: 'swatches' }, items);
  }

  function downloadTextFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: filename });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function runRssFetch({ checkActivityOnly = false } = {}) {
    if (rssLoading) return;
    const lang = getLang(state.settings);
    const scopedChannels = getFilteredChannels();
    const channelIds = Array.from(
      new Set(
        scopedChannels
          .map((ch) => ch.channelId)
          .filter((id) => typeof id === 'string' && id.startsWith('UC'))
      )
    );

    if (channelIds.length === 0) {
      statusBanner = { text: t(lang, 'rssNoChannelIds'), isError: true };
      render();
      return;
    }

    const activeFolder = state.folders.find((f) => f.id === activeView);
    rssScopeTitle = activeFolder ? `${activeFolder.icon || '📁'} ${activeFolder.name}` : t(lang, 'allChannels');
    rssLoading = true;
    if (!checkActivityOnly) {
      rssVideos = [];
      showRssModal = true;
    } else {
      statusBanner = { text: t(lang, 'rssLoading'), isError: false };
    }
    render();

    try {
      const res = await Storage.fetchRssFeed(channelIds);
      if (res && res.state) state = res.state;
      rssVideos = (res && Array.isArray(res.videos) ? res.videos : []);
      if (checkActivityOnly) {
        const inactiveThreshold = Date.now() - 180 * 24 * 60 * 60 * 1000;
        const inactiveCount = Object.values(state.channels).filter(
          (c) => typeof c.lastVideoAt === 'number' && c.lastVideoAt < inactiveThreshold
        ).length;
        statusBanner = {
          text: `${t(lang, 'rssCheckActivity')}: ${rssVideos.length} / ${inactiveCount} (${t(lang, 'inactiveNav')})`,
          isError: false
        };
      }
    } catch (err) {
      statusBanner = {
        text: err && err.message ? err.message : String(err),
        isError: true
      };
      if (!checkActivityOnly) showRssModal = false;
    } finally {
      rssLoading = false;
      render();
    }
  }

  let manualUrlInput = '';
  let manualTitleInput = '';

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null) continue;
        if (k === 'className') node.className = v;
        else if (k === 'text') node.textContent = String(v);
        else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
        else if (k === 'on' && typeof v === 'object') {
          for (const [ev, fn] of Object.entries(v)) node.addEventListener(ev, fn);
        } else if (k === 'checked' || k === 'disabled' || k === 'value' || k === 'selected' || k === 'draggable') {
          node[k] = v;
        } else {
          node.setAttribute(k, String(v));
        }
      }
    }
    append(node, children);
    return node;
  }

  function append(parent, children) {
    if (children === undefined || children === null || children === false) return;
    if (Array.isArray(children)) {
      children.forEach((c) => append(parent, c));
    } else if (typeof children === 'string' || typeof children === 'number') {
      parent.appendChild(document.createTextNode(String(children)));
    } else if (children instanceof Node) {
      parent.appendChild(children);
    }
  }

  function makeAvatar(ch) {
    if (ch.avatar) {
      return el('img', { className: 'channel-avatar', src: ch.avatar, alt: '' });
    }
    return el('div', {
      className: 'channel-avatar avatar-fallback',
      text: (ch.title || '?').slice(0, 1).toUpperCase()
    });
  }

  async function handleSync() {
    if (syncing) return;
    const lang = getLang(state.settings);
    syncing = true;
    statusBanner = { text: t(lang, 'syncing'), isError: false };
    render();

    try {
      const res = await Storage.syncSubscriptions();
      if (res && res.ok) {
        if (res.state) state = res.state;
        statusBanner = { text: t(lang, 'syncDone', { count: res.count }), isError: false };
      } else if (res && res.reason === 'NOT_LOGGED_IN') {
        statusBanner = { text: t(lang, 'syncNotLoggedIn'), isError: true };
      } else {
        statusBanner = {
          text: t(lang, 'syncError', { error: (res && res.error) || 'Unknown error' }),
          isError: true
        };
      }
    } catch (err) {
      statusBanner = {
        text: t(lang, 'syncError', { error: err && err.message ? err.message : String(err) }),
        isError: true
      };
    } finally {
      syncing = false;
      render();
    }
  }

  function getFilteredChannels() {
    const folderedSet = getAllFolderedChannelKeys(state);
    const q = searchQuery.trim().toLowerCase();
    const newThreshold = Date.now() - 14 * 24 * 60 * 60 * 1000;
    const inactiveThreshold = Date.now() - 180 * 24 * 60 * 60 * 1000;

    const list = Object.values(state.channels).filter((ch) => {
      if (q) {
        const hay = `${ch.title || ''} ${ch.handle || ''} ${ch.channelId || ''} ${ch.note || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (activeView === '__unsorted__') {
        return !folderedSet.has(ch.key);
      }
      if (activeView === '__new__') {
        return typeof ch.firstSeenAt === 'number' && ch.firstSeenAt >= newThreshold;
      }
      if (activeView === '__unsubscribed__') {
        return ch.subscribed === false;
      }
      if (activeView === '__muted__') {
        return Boolean(ch.muted);
      }
      if (activeView === '__inactive__') {
        return typeof ch.lastVideoAt === 'number' && ch.lastVideoAt < inactiveThreshold;
      }
      if (activeView !== 'all') {
        const ids = getFolderDescendantIds(state, activeView);
        return ids.some((fid) => (state.folderChannels[fid] || []).includes(ch.key));
      }
      return true;
    });

    if (sortMode === 'za') {
      list.sort((a, b) => (b.title || '').localeCompare(a.title || ''));
    } else if (sortMode === 'recent') {
      list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    } else {
      list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    }

    return list;
  }

  function renderTopBar(lang) {
    const iconUrl = chrome.runtime.getURL('assets/icon48.png');

    const fileInput = el('input', {
      type: 'file',
      accept: 'application/json,.json,text/csv,.csv',
      style: { display: 'none' },
      on: {
        change: async (e) => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          try {
            const text = await file.text();
            const res = await Storage.importUniversal(text, file.name);
            state = res.state;
            statusBanner = {
              text: t(lang, 'importSuccess', {
                folders: res.extra.foldersAdded ?? state.folders.length,
                channels: res.extra.channelsAdded ?? Object.keys(state.channels).length
              }),
              isError: false
            };
          } catch (err) {
            statusBanner = {
              text: t(lang, 'importError', { error: err && err.message ? err.message : String(err) }),
              isError: true
            };
          } finally {
            fileInput.value = '';
            render();
          }
        }
      }
    });

    return el('header', { className: 'topbar' }, [
      el('div', { className: 'brand' }, [
        el('img', { src: iconUrl, alt: 'TubeFolders' }),
        el('div', {}, [
          el('div', { className: 'brand-name', text: t(lang, 'appName') }),
          el('div', { className: 'brand-sub', text: t(lang, 'localInfo') })
        ])
      ]),
      el('div', { className: 'topbar-actions' }, [
        fileInput,
        el('button', {
          type: 'button',
          className: 'btn btn-primary',
          disabled: syncing,
          text: syncing ? t(lang, 'syncing') : '🔄 ' + t(lang, 'syncSubscriptions'),
          on: { click: handleSync }
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          text: '⚡ ' + t(lang, 'speedSort'),
          on: {
            click: () => {
              speedSortSkipped.clear();
              speedSortNewFolderOpen = false;
              showSpeedSortModal = true;
              render();
            }
          }
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          text: '🤖 ' + t(lang, 'autoRules'),
          on: {
            click: () => {
              showAutoRulesModal = true;
              render();
            }
          }
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          text: '📡 ' + t(lang, 'rssFeedTab'),
          disabled: rssLoading,
          on: {
            click: () => runRssFetch({ checkActivityOnly: false })
          }
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          text: '▶ ' + t(lang, 'openSubscriptionsFeed'),
          on: {
            click: () => {
              const isValidFeedFilter =
                activeView === '__unsorted__' || state.folders.some((f) => f.id === activeView);
              Storage.openSubscriptionsFeed(isValidFeedFilter ? activeView : null);
            }
          }
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          text: t(lang, 'exportBackup'),
          on: {
            click: () => downloadTextFile('tubefolders-backup.json', exportStateJson(state), 'application/json')
          }
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          text: t(lang, 'exportOpml'),
          on: {
            click: () =>
              downloadTextFile('tubefolders-subscriptions.opml', exportStateOpml(state), 'application/xml')
          }
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          text: t(lang, 'exportCsv'),
          on: {
            click: () =>
              downloadTextFile('tubefolders-channels.csv', exportChannelsCsv(state), 'text/csv;charset=utf-8')
          }
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          title: t(lang, 'importUniversalHint'),
          text: t(lang, 'importUniversal'),
          on: { click: () => fileInput.click() }
        }),
        (() => {
          const langSel = el('select', {
            className: 'select',
            title: t(lang, 'settingLanguage'),
            on: {
              change: async (e) => {
                state = await Storage.updateSettings({ language: e.target.value });
                render();
              }
            }
          });
          for (const item of LANGUAGES) {
            langSel.appendChild(
              el('option', {
                value: item.code,
                text: '🌐 ' + item.label,
                selected: lang === item.code
              })
            );
          }
          return langSel;
        })(),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          title: t(lang, 'themeLabel'),
          text:
            (state.settings.uiTheme || 'dark') === 'light'
              ? '☀️'
              : (state.settings.uiTheme || 'dark') === 'auto'
                ? '🌓'
                : '🌙',
          on: {
            click: async () => {
              const order = ['dark', 'light', 'auto'];
              const cur = state.settings.uiTheme || 'dark';
              const nextTheme = order[(order.indexOf(cur) + 1) % order.length];
              state = await Storage.updateSettings({ uiTheme: nextTheme });
              render();
            }
          }
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          text: '⚙ ' + t(lang, 'settings'),
          on: {
            click: () => {
              showSettingsModal = true;
              render();
            }
          }
        })
      ])
    ]);
  }

  function renderFoldersPane(lang) {
    const pane = el('aside', { className: 'folders-pane' });
    const allCount = Object.keys(state.channels).length;
    const folderedSet = getAllFolderedChannelKeys(state);
    const unsortedCount = Object.values(state.channels).filter((c) => !folderedSet.has(c.key)).length;

    // Create Folder Panel
    const nameInput = el('input', {
      type: 'text',
      className: 'input',
      placeholder: t(lang, 'folderNamePlaceholder'),
      value: newFolderName,
      on: {
        input: (e) => {
          newFolderName = e.target.value;
        },
        keydown: (e) => {
          if (e.key === 'Enter') handleCreateFolder();
        }
      }
    });

    const emojiPicker = createEmojiPickerBlock({
      icon: newFolderIcon,
      targetKey: 'create',
      lang,
      onSelect: (ic) => {
        newFolderIcon = ic;
      }
    });

    async function handleCreateFolder() {
      const trimmed = newFolderName.trim();
      if (!trimmed) {
        nameInput.focus();
        return;
      }
      state = await Storage.createFolder({
        name: trimmed,
        color: newFolderColor,
        icon: newFolderIcon,
        parentId: newFolderParentId || null
      });
      newFolderName = '';
      newFolderParentId = '';
      newFolderIcon = FOLDER_ICONS[0];
      openEmojiTarget = null;
      newFolderColor = FOLDER_COLORS[state.folders.length % FOLDER_COLORS.length];
      render();
    }

    const parentSelect = el('select', {
      className: 'select',
      title: t(lang, 'parentFolder'),
      on: {
        change: (e) => {
          newFolderParentId = e.target.value;
        }
      }
    });
    parentSelect.appendChild(
      el('option', {
        value: '',
        text: `${t(lang, 'parentFolder')}: ${t(lang, 'rootFolderNone')}`,
        selected: !newFolderParentId
      })
    );
    for (const { folder: pf, depth } of getOrderedFolderTree(state)) {
      const prefix = depth > 0 ? '— '.repeat(Math.min(depth, 4)) : '';
      parentSelect.appendChild(
        el('option', {
          value: pf.id,
          text: `${prefix}${pf.icon || '📁'} ${pf.name}`,
          selected: newFolderParentId === pf.id
        })
      );
    }

    const swatches = createColorSwatches({
      color: newFolderColor,
      lang,
      onSelect: (c) => {
        newFolderColor = c;
        render();
      }
    });

    pane.appendChild(
      el('div', { className: 'panel' }, [
        el('div', { className: 'panel-title' }, [
          el('span', { text: t(lang, 'createFolder') }),
          el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-sm',
            text: '✨ ' + t(lang, 'starterFoldersBtn'),
            on: {
              click: async () => {
                const res = await Storage.createStarterFolders(lang);
                state = res.state;
                statusBanner = {
                  text: t(lang, 'starterFoldersDone', { count: res.extra.createdCount || 0 }),
                  isError: false
                };
                render();
              }
            }
          })
        ]),
        el('div', { className: 'create-row' }, [
          emojiPicker.button,
          nameInput,
          el('button', {
            type: 'button',
            className: 'btn btn-primary btn-sm',
            text: t(lang, 'create'),
            on: { click: handleCreateFolder }
          })
        ]),
        emojiPicker.popover,
        parentSelect,
        swatches
      ])
    );

    // Folder Navigation & Drop Targets Panel
    const listPanel = el('div', { className: 'panel' });
    listPanel.appendChild(el('div', { className: 'panel-title', text: t(lang, 'folders') }));

    listPanel.appendChild(
      el(
        'div',
        {
          className: 'nav-folder-item' + (activeView === 'all' ? ' active' : ''),
          on: {
            click: () => {
              activeView = 'all';
              renderLimit = 200;
              render();
            }
          }
        },
        [
          el('span', { text: '📺' }),
          el('span', { className: 'nav-folder-name', text: t(lang, 'allChannels') }),
          el('span', { className: 'count-pill', text: String(allCount) })
        ]
      )
    );

    const unsortedItem = el(
      'div',
      {
        className: 'nav-folder-item' + (activeView === '__unsorted__' ? ' active' : ''),
        on: {
          click: () => {
            activeView = '__unsorted__';
            renderLimit = 200;
            render();
          },
          dragover: (e) => {
            if (draggedChannelKeys.length > 0) {
              e.preventDefault();
              unsortedItem.classList.add('drop-target');
            }
          },
          dragleave: () => unsortedItem.classList.remove('drop-target'),
          drop: async (e) => {
            e.preventDefault();
            unsortedItem.classList.remove('drop-target');
            const keys = draggedChannelKeys.slice();
            draggedChannelKeys = [];
            if (keys.length === 0) return;
            state = await Storage.bulkMoveChannels(keys, null);
            selectedKeys.clear();
            render();
          }
        }
      },
      [
        el('span', { text: '📥' }),
        el('span', { className: 'nav-folder-name', text: t(lang, 'unsorted') }),
        el('span', { className: 'count-pill', text: String(unsortedCount) })
      ]
    );
    listPanel.appendChild(unsortedItem);

    const newThreshold = Date.now() - 14 * 24 * 60 * 60 * 1000;
    const inactiveThreshold = Date.now() - 180 * 24 * 60 * 60 * 1000;
    const newCount = Object.values(state.channels).filter(
      (c) => typeof c.firstSeenAt === 'number' && c.firstSeenAt >= newThreshold
    ).length;
    const unsubCount = Object.values(state.channels).filter((c) => c.subscribed === false).length;
    const mutedCount = Object.values(state.channels).filter((c) => Boolean(c.muted)).length;
    const inactiveCount = Object.values(state.channels).filter(
      (c) => typeof c.lastVideoAt === 'number' && c.lastVideoAt < inactiveThreshold
    ).length;

    listPanel.appendChild(
      el(
        'div',
        {
          className: 'nav-folder-item' + (activeView === '__new__' ? ' active' : ''),
          on: {
            click: () => {
              activeView = '__new__';
              renderLimit = 200;
              render();
            }
          }
        },
        [
          el('span', { text: '🆕' }),
          el('span', { className: 'nav-folder-name', text: t(lang, 'newChannelsNav') }),
          el('span', { className: 'count-pill', text: String(newCount) })
        ]
      )
    );

    if (unsubCount > 0 || activeView === '__unsubscribed__') {
      listPanel.appendChild(
        el(
          'div',
          {
            className: 'nav-folder-item' + (activeView === '__unsubscribed__' ? ' active' : ''),
            on: {
              click: () => {
                activeView = '__unsubscribed__';
                renderLimit = 200;
                render();
              }
            }
          },
          [
            el('span', { text: '⚠️' }),
            el('span', { className: 'nav-folder-name', text: t(lang, 'unsubscribedNav') }),
            el('span', { className: 'count-pill', text: String(unsubCount) })
          ]
        )
      );
    }

    if (mutedCount > 0 || activeView === '__muted__') {
      listPanel.appendChild(
        el(
          'div',
          {
            className: 'nav-folder-item' + (activeView === '__muted__' ? ' active' : ''),
            on: {
              click: () => {
                activeView = '__muted__';
                renderLimit = 200;
                render();
              }
            }
          },
          [
            el('span', { text: '🔇' }),
            el('span', { className: 'nav-folder-name', text: t(lang, 'mutedNav') }),
            el('span', { className: 'count-pill', text: String(mutedCount) })
          ]
        )
      );
    }

    listPanel.appendChild(
      el(
        'div',
        {
          className: 'nav-folder-item' + (activeView === '__inactive__' ? ' active' : ''),
          on: {
            click: () => {
              activeView = '__inactive__';
              renderLimit = 200;
              render();
            }
          }
        },
        [
          el('span', { text: '💤' }),
          el('span', { className: 'nav-folder-name', text: t(lang, 'inactiveNav') }),
          el('span', { className: 'count-pill', text: String(inactiveCount) })
        ]
      )
    );

    if (state.folders.length === 0) {
      listPanel.appendChild(el('div', { className: 'drag-hint', text: t(lang, 'noFoldersYet') }));
    } else {
      getOrderedFolderTree(state).forEach(({ folder, depth }) => {
        const idx = state.folders.findIndex((f) => f.id === folder.id);
        const subtreeKeys = new Set();
        for (const fid of getFolderDescendantIds(state, folder.id)) {
          for (const k of state.folderChannels[fid] || []) {
            subtreeKeys.add(k);
          }
        }
        const count = subtreeKeys.size;
        const isEditing = editingFolderId === folder.id;

        const row = el(
          'div',
          {
            className: 'nav-folder-item' + (activeView === folder.id ? ' active' : ''),
            style: depth > 0 ? { marginLeft: `${Math.min(depth, 4) * 14}px` } : undefined,
            on: {
              click: () => {
                activeView = folder.id;
                renderLimit = 200;
                render();
              },
              dragover: (e) => {
                if (draggedChannelKeys.length > 0) {
                  e.preventDefault();
                  row.classList.add('drop-target');
                }
              },
              dragleave: () => row.classList.remove('drop-target'),
              drop: async (e) => {
                e.preventDefault();
                row.classList.remove('drop-target');
                const keys = draggedChannelKeys.slice();
                draggedChannelKeys = [];
                if (keys.length === 0) return;
                state = await Storage.bulkMoveChannels(keys, folder.id);
                selectedKeys.clear();
                render();
              }
            }
          },
          [
            el('span', { className: 'dot', style: { backgroundColor: folder.color } }),
            el('span', { text: folder.icon || '📁' }),
            el('span', { className: 'nav-folder-name', text: folder.name }),
            el('span', { className: 'count-pill', text: String(count) }),
            el('div', { className: 'folder-row-actions' }, [
              idx > 0
                ? el('button', {
                    type: 'button',
                    className: 'icon-btn',
                    title: t(lang, 'moveUp'),
                    text: '↑',
                    on: {
                      click: async (e) => {
                        e.stopPropagation();
                        const ids = state.folders.map((f) => f.id);
                        [ids[idx - 1], ids[idx]] = [ids[idx], ids[idx - 1]];
                        state = await Storage.reorderFolders(ids);
                        render();
                      }
                    }
                  })
                : null,
              idx < state.folders.length - 1
                ? el('button', {
                    type: 'button',
                    className: 'icon-btn',
                    title: t(lang, 'moveDown'),
                    text: '↓',
                    on: {
                      click: async (e) => {
                        e.stopPropagation();
                        const ids = state.folders.map((f) => f.id);
                        [ids[idx + 1], ids[idx]] = [ids[idx], ids[idx + 1]];
                        state = await Storage.reorderFolders(ids);
                        render();
                      }
                    }
                  })
                : null,
              el('button', {
                type: 'button',
                className: 'icon-btn',
                title: t(lang, 'editFolder'),
                text: '✎',
                on: {
                  click: (e) => {
                    e.stopPropagation();
                    if (isEditing) {
                      editingFolderId = null;
                      editDraft = null;
                    } else {
                      editingFolderId = folder.id;
                      editDraft = {
                        id: folder.id,
                        name: folder.name,
                        color: folder.color,
                        icon: folder.icon || '📁',
                        parentId: folder.parentId || ''
                      };
                    }
                    openEmojiTarget = null;
                    render();
                  }
                }
              }),
              el('button', {
                type: 'button',
                className: 'icon-btn',
                title: t(lang, 'deleteFolder'),
                text: '🗑',
                on: {
                  click: async (e) => {
                    e.stopPropagation();
                    if (!window.confirm(t(lang, 'confirmDeleteFolder', { name: folder.name }))) return;
                    if (activeView === folder.id) activeView = 'all';
                    state = await Storage.deleteFolder(folder.id);
                    render();
                  }
                }
              })
            ])
          ]
        );
        listPanel.appendChild(row);

        if (isEditing) {
          if (!editDraft || editDraft.id !== folder.id) {
            editDraft = {
              id: folder.id,
              name: folder.name,
              color: folder.color,
              icon: folder.icon || '📁',
              parentId: folder.parentId || ''
            };
          }
          const blockedParents = new Set(getFolderDescendantIds(state, folder.id));

          const editParentSel = el('select', {
            className: 'select',
            title: t(lang, 'parentFolder'),
            on: {
              change: (e) => {
                editDraft.parentId = e.target.value;
              }
            }
          });
          editParentSel.appendChild(
            el('option', {
              value: '',
              text: `${t(lang, 'parentFolder')}: ${t(lang, 'rootFolderNone')}`,
              selected: !editDraft.parentId
            })
          );
          for (const { folder: pf, depth: pDepth } of getOrderedFolderTree(state)) {
            if (blockedParents.has(pf.id)) continue;
            const prefix = pDepth > 0 ? '— '.repeat(Math.min(pDepth, 4)) : '';
            editParentSel.appendChild(
              el('option', {
                value: pf.id,
                text: `${prefix}${pf.icon || '📁'} ${pf.name}`,
                selected: editDraft.parentId === pf.id
              })
            );
          }

          const editInput = el('input', {
            type: 'text',
            className: 'input',
            value: editDraft.name,
            on: { input: (e) => (editDraft.name = e.target.value) }
          });

          const editEmojiPicker = createEmojiPickerBlock({
            icon: editDraft.icon,
            targetKey: 'edit:' + folder.id,
            lang,
            onSelect: (ic) => {
              editDraft.icon = ic;
            }
          });

          const editSwatches = createColorSwatches({
            color: editDraft.color,
            lang,
            onSelect: (c) => {
              editDraft.color = c;
              render();
            }
          });

          listPanel.appendChild(
            el('div', { className: 'folder-edit-box' }, [
              el('div', { className: 'create-row' }, [
                editEmojiPicker.button,
                editInput,
                el('button', {
                  type: 'button',
                  className: 'btn btn-primary btn-sm',
                  text: t(lang, 'save'),
                  on: {
                    click: async () => {
                      const snapshot = { ...editDraft };
                      editingFolderId = null;
                      editDraft = null;
                      openEmojiTarget = null;
                      state = await Storage.updateFolder(folder.id, {
                        name: (snapshot.name || '').trim() || folder.name,
                        color: snapshot.color,
                        icon: snapshot.icon,
                        parentId: snapshot.parentId || null
                      });
                      render();
                    }
                  }
                })
              ]),
              editEmojiPicker.popover,
              editParentSel,
              editSwatches
            ])
          );
        }
      });

      listPanel.appendChild(el('div', { className: 'drag-hint', text: t(lang, 'dragHint') }));
    }

    pane.appendChild(listPanel);
    return pane;
  }

  function renderMainPane(lang) {
    const main = el('main', { className: 'main-pane' });
    const filtered = getFilteredChannels();
    const folderMap = new Map(state.folders.map((f) => [f.id, f]));

    // Toolbar
    const toolbar = el('div', { className: 'toolbar-card' });

    const searchInput = el('input', {
      type: 'text',
      className: 'input search-input',
      placeholder: t(lang, 'searchChannels'),
      value: searchQuery,
      on: {
        input: (e) => {
          searchQuery = e.target.value;
          renderLimit = 200;
          renderGrid();
        }
      }
    });

    const sortSelect = el('select', {
      className: 'select',
      on: {
        change: (e) => {
          sortMode = e.target.value;
          renderGrid();
        }
      }
    });
    sortSelect.appendChild(el('option', { value: 'az', text: t(lang, 'sortAZ'), selected: sortMode === 'az' }));
    sortSelect.appendChild(el('option', { value: 'za', text: t(lang, 'sortZA'), selected: sortMode === 'za' }));
    sortSelect.appendChild(el('option', { value: 'recent', text: t(lang, 'sortRecent'), selected: sortMode === 'recent' }));

    const unsubCount = Object.values(state.channels).filter((c) => c.subscribed === false).length;

    toolbar.appendChild(
      el('div', { className: 'toolbar-row' }, [
        searchInput,
        sortSelect,
        el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          text: t(lang, 'selectAllVisible'),
          on: {
            click: () => {
              getFilteredChannels().forEach((c) => selectedKeys.add(c.key));
              render();
            }
          }
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          text: '🔍 ' + t(lang, 'rssCheckActivity'),
          disabled: rssLoading,
          on: {
            click: () => runRssFetch({ checkActivityOnly: true })
          }
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          text: '+ ' + t(lang, 'addChannelManual'),
          on: {
            click: () => {
              showManualAdd = !showManualAdd;
              render();
            }
          }
        }),
        unsubCount > 0 && activeView === '__unsubscribed__'
          ? el('button', {
              type: 'button',
              className: 'btn btn-danger btn-sm',
              text: t(lang, 'purgeUnsubscribed', { count: unsubCount }),
              on: {
                click: async () => {
                  if (!window.confirm(t(lang, 'confirmPurgeUnsubscribed', { count: unsubCount }))) return;
                  const res = await Storage.purgeUnsubscribed();
                  state = res.state;
                  activeView = 'all';
                  statusBanner = {
                    text: t(lang, 'purgedDone', { count: res.extra.removedCount || 0 }),
                    isError: false
                  };
                  render();
                }
              }
            })
          : null
      ])
    );

    toolbar.appendChild(el('div', { className: 'shift-hint', text: t(lang, 'shiftSelectHint') }));

    if (showManualAdd) {
      const urlIn = el('input', {
        type: 'text',
        className: 'input',
        placeholder: t(lang, 'channelUrlPlaceholder'),
        value: manualUrlInput,
        on: { input: (e) => (manualUrlInput = e.target.value) }
      });
      const titleIn = el('input', {
        type: 'text',
        className: 'input',
        placeholder: t(lang, 'channelTitleOptional'),
        value: manualTitleInput,
        on: { input: (e) => (manualTitleInput = e.target.value) }
      });

      toolbar.appendChild(
        el('div', { className: 'manual-add-box' }, [
          urlIn,
          titleIn,
          el('button', {
            type: 'button',
            className: 'btn btn-primary btn-sm',
            text: t(lang, 'add'),
            on: {
              click: async () => {
                const parsed = parseChannelIdentifier(manualUrlInput);
                if (!parsed) {
                  statusBanner = { text: t(lang, 'invalidChannelInput'), isError: true };
                  render();
                  return;
                }
                const specialViews = new Set([
                  'all',
                  '__unsorted__',
                  '__new__',
                  '__unsubscribed__',
                  '__muted__',
                  '__inactive__'
                ]);
                const targetFid = !specialViews.has(activeView) ? activeView : null;
                const chObj = {
                  ...parsed,
                  title: manualTitleInput.trim() || parsed.handle || parsed.channelId,
                  subscribed: true
                };
                state = await Storage.upsertChannels([chObj], { markMissingUnsubscribed: false });
                if (targetFid) {
                  state = await Storage.moveChannel(chObj, targetFid);
                }
                manualUrlInput = '';
                manualTitleInput = '';
                showManualAdd = false;
                statusBanner = { text: t(lang, 'channelAdded'), isError: false };
                render();
              }
            }
          })
        ])
      );
    }

    if (selectedKeys.size > 0) {
      const targetSel = el('select', {
        className: 'select',
        on: {
          change: (e) => {
            bulkTargetFolderId = e.target.value;
            moveBulkBtn.disabled = !bulkTargetFolderId;
          }
        }
      });
      targetSel.appendChild(el('option', { value: '', text: t(lang, 'chooseFolder') }));
      for (const { folder: f, depth } of getOrderedFolderTree(state)) {
        const prefix = depth > 0 ? '— '.repeat(Math.min(depth, 4)) : '';
        targetSel.appendChild(
          el('option', {
            value: f.id,
            text: `${prefix}${f.icon || '📁'} ${f.name}`,
            selected: bulkTargetFolderId === f.id
          })
        );
      }

      const moveBulkBtn = el('button', {
        type: 'button',
        className: 'btn btn-primary btn-sm',
        disabled: !bulkTargetFolderId,
        text: t(lang, 'moveSelected', { count: selectedKeys.size }),
        on: {
          click: async () => {
            if (!bulkTargetFolderId) return;
            const items = Array.from(selectedKeys);
            selectedKeys.clear();
            state = await Storage.bulkMoveChannels(items, bulkTargetFolderId);
            render();
          }
        }
      });

      toolbar.appendChild(
        el('div', { className: 'bulk-bar' }, [
          el('strong', { text: t(lang, 'selectedCount', { count: selectedKeys.size }) }),
          targetSel,
          moveBulkBtn,
          el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-sm',
            text: t(lang, 'removeFromAllFolders'),
            on: {
              click: async () => {
                const items = Array.from(selectedKeys);
                selectedKeys.clear();
                state = await Storage.bulkMoveChannels(items, null);
                render();
              }
            }
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-sm',
            text: t(lang, 'clearSelection'),
            on: {
              click: () => {
                selectedKeys.clear();
                render();
              }
            }
          })
        ])
      );
    }

    main.appendChild(toolbar);

    const gridWrap = el('div');
    main.appendChild(gridWrap);

    function renderGrid() {
      gridWrap.replaceChildren();
      const items = getFilteredChannels();

      if (Object.keys(state.channels).length === 0) {
        gridWrap.appendChild(
          el('div', { className: 'empty-state' }, [
            el('div', { text: t(lang, 'noChannelsYet') }),
            el('div', { style: { marginTop: '14px' } }, [
              el('button', {
                type: 'button',
                className: 'btn btn-primary',
                text: '🔄 ' + t(lang, 'syncSubscriptions'),
                on: { click: handleSync }
              })
            ])
          ])
        );
        return;
      }

      if (items.length === 0) {
        gridWrap.appendChild(el('div', { className: 'empty-state', text: t(lang, 'noMatchingChannels') }));
        return;
      }

      const grid = el('div', { className: 'channels-grid' });
      const visible = items.slice(0, renderLimit);

      for (const ch of visible) {
        const fids = getChannelFolderIds(state, ch.key);
        const isSelected = selectedKeys.has(ch.key);

        const card = el(
          'div',
          {
            className:
              'channel-card' + (isSelected ? ' selected' : '') + (ch.muted ? ' muted-card' : ''),
            draggable: true,
            on: {
              dragstart: (e) => {
                if (selectedKeys.has(ch.key) && selectedKeys.size > 0) {
                  draggedChannelKeys = Array.from(selectedKeys);
                } else {
                  draggedChannelKeys = [ch.key];
                }
                if (e.dataTransfer) {
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', draggedChannelKeys.join(','));
                }
                card.classList.add('dragging');
              },
              dragend: () => {
                draggedChannelKeys = [];
                card.classList.remove('dragging');
                document.querySelectorAll('.drop-target').forEach((n) => n.classList.remove('drop-target'));
              }
            }
          },
          [
            el('div', { className: 'channel-card-top' }, [
              el('input', {
                type: 'checkbox',
                className: 'channel-checkbox',
                checked: isSelected,
                on: {
                  click: (e) => {
                    const targetChecked = e.target.checked;
                    if (e.shiftKey && lastShiftClickedKey && lastShiftClickedKey !== ch.key) {
                      const idxA = visible.findIndex((item) => item.key === lastShiftClickedKey);
                      const idxB = visible.findIndex((item) => item.key === ch.key);
                      if (idxA !== -1 && idxB !== -1) {
                        const start = Math.min(idxA, idxB);
                        const end = Math.max(idxA, idxB);
                        for (let i = start; i <= end; i++) {
                          if (targetChecked) selectedKeys.add(visible[i].key);
                          else selectedKeys.delete(visible[i].key);
                        }
                      }
                    } else {
                      if (targetChecked) selectedKeys.add(ch.key);
                      else selectedKeys.delete(ch.key);
                    }
                    lastShiftClickedKey = ch.key;
                    render();
                  }
                }
              }),
              makeAvatar(ch),
              el('div', { className: 'channel-info' }, [
                el('a', {
                  className: 'channel-link',
                  href: ch.url || 'https://www.youtube.com/' + (ch.handle || 'channel/' + ch.channelId),
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  text: ch.title || ch.key
                }),
                el('div', {
                  className: 'channel-handle',
                  text: [
                    ch.handle || ch.channelId || '',
                    typeof ch.lastVideoAt === 'number'
                      ? t(lang, 'lastUploadDate', { date: new Date(ch.lastVideoAt).toLocaleDateString(lang) })
                      : ''
                  ]
                    .filter(Boolean)
                    .join(' • ')
                })
              ])
            ])
          ]
        );

        // Folder badges + unsubscribed + muted badge
        if (fids.length > 0 || ch.subscribed === false || ch.muted) {
          const tagsRow = el('div', { className: 'channel-card-bottom' });
          if (ch.subscribed === false) {
            tagsRow.appendChild(
              el('span', { className: 'folder-tag unsub-tag', text: '⚠️ ' + t(lang, 'unsubscribedBadge') })
            );
          }
          if (ch.muted) {
            tagsRow.appendChild(
              el('span', { className: 'folder-tag muted-tag', text: '🔇 ' + t(lang, 'mutedBadge') })
            );
          }
          for (const fid of fids) {
            const f = folderMap.get(fid);
            if (!f) continue;
            tagsRow.appendChild(
              el('span', { className: 'folder-tag' }, [
                el('span', { className: 'dot', style: { backgroundColor: f.color } }),
                el('span', { text: `${f.icon || '📁'} ${f.name}` }),
                el('button', {
                  type: 'button',
                  className: 'tag-remove',
                  title: t(lang, 'removeFromFolder'),
                  text: '✕',
                  on: {
                    click: async () => {
                      state = await Storage.removeChannelFromFolder(ch.key, f.id);
                      render();
                    }
                  }
                })
              ])
            );
          }
          card.appendChild(tagsRow);
        }

        // Quick Move/Add Dropdown
        const moveSel = el('select', {
          className: 'select channel-select',
          on: {
            change: async (e) => {
              const target = e.target.value || null;
              state = await Storage.moveChannel(ch.key, target);
              render();
            }
          }
        });
        moveSel.appendChild(
          el('option', {
            value: '',
            text: state.settings.multiFolderMode ? t(lang, 'addToFolder') : t(lang, 'unsorted'),
            selected: fids.length === 0
          })
        );
        for (const { folder: f, depth } of getOrderedFolderTree(state)) {
          const prefix = depth > 0 ? '— '.repeat(Math.min(depth, 4)) : '';
          moveSel.appendChild(
            el('option', {
              value: f.id,
              text: `${prefix}${f.icon || '📁'} ${f.name}`,
              selected: !state.settings.multiFolderMode && fids[0] === f.id
            })
          );
        }
        card.appendChild(moveSel);

        card.appendChild(
          el('div', { className: 'channel-meta-controls' }, [
            el('input', {
              type: 'text',
              className: 'channel-note-input',
              placeholder: t(lang, 'channelNotePlaceholder'),
              value: ch.note || '',
              on: {
                change: async (e) => {
                  state = await Storage.setChannelMeta(ch, { note: e.target.value.trim() });
                  render();
                },
                keydown: (e) => {
                  if (e.key === 'Enter') e.target.blur();
                }
              }
            }),
            el('button', {
              type: 'button',
              className: 'icon-btn',
              title: ch.muted ? t(lang, 'unmuteChannel') : t(lang, 'muteChannel'),
              text: ch.muted ? '🔇' : '🔊',
              on: {
                click: async () => {
                  state = await Storage.setChannelMeta(ch, { muted: !ch.muted });
                  render();
                }
              }
            })
          ])
        );

        grid.appendChild(card);
      }

      gridWrap.appendChild(grid);

      if (items.length > visible.length) {
        gridWrap.appendChild(
          el('div', { style: { marginTop: '14px', textAlign: 'center' } }, [
            el('button', {
              type: 'button',
              className: 'btn btn-secondary',
              text: `${t(lang, 'loadMoreHint')} (${items.length - visible.length})`,
              on: {
                click: () => {
                  renderLimit += 200;
                  renderGrid();
                }
              }
            })
          ])
        );
      }
    }

    renderGrid();
    return main;
  }

  let speedSortForcedKey = null;

  function getSpeedSortQueue() {
    if (!state) return [];
    const folderedSet = getAllFolderedChannelKeys(state);
    const unsorted = Object.values(state.channels)
      .filter((c) => !folderedSet.has(c.key))
      .sort((a, b) => (a.title || '').localeCompare(b.title || ''));

    if (unsorted.length === 0) return [];
    let queue = unsorted.filter((c) => !speedSortSkipped.has(c.key));
    if (queue.length === 0) {
      speedSortSkipped.clear();
      queue = unsorted;
    }
    if (speedSortForcedKey) {
      const idx = queue.findIndex((c) => c.key === speedSortForcedKey);
      if (idx > 0) {
        const [item] = queue.splice(idx, 1);
        queue.unshift(item);
      }
    }
    return queue;
  }

  async function speedSortAssign(channelKey, folderId) {
    speedSortForcedKey = null;
    speedSortSkipped.delete(channelKey);
    speedSortHistory.push({ channelKey, folderId });
    speedSortSortedCount++;
    state = await Storage.moveChannel(channelKey, folderId);
    render();
  }

  async function speedSortUndo() {
    const last = speedSortHistory.pop();
    if (!last) return;
    speedSortSkipped.delete(last.channelKey);
    speedSortForcedKey = last.channelKey;
    speedSortSortedCount = Math.max(0, speedSortSortedCount - 1);
    state = await Storage.removeChannelFromFolder(last.channelKey, last.folderId);
    render();
  }

  function speedSortSkip(channelKey) {
    speedSortForcedKey = null;
    speedSortSkipped.add(channelKey);
    render();
  }

  function renderSpeedSortModal(lang) {
    if (!showSpeedSortModal) return null;

    const folderedSet = getAllFolderedChannelKeys(state);
    const totalUnsorted = Object.values(state.channels).filter((c) => !folderedSet.has(c.key)).length;
    const queue = getSpeedSortQueue();
    const current = queue[0] || null;

    const backdrop = el(
      'div',
      {
        className: 'modal-backdrop',
        on: {
          click: (e) => {
            if (e.target === backdrop) {
              showSpeedSortModal = false;
              render();
            }
          }
        }
      },
      [
        el('div', { className: 'modal-card modal-wide' }, [
          el('div', { className: 'modal-header' }, [
            el('span', { text: '⚡ ' + t(lang, 'speedSort') }),
            el('button', {
              type: 'button',
              className: 'icon-btn',
              text: '✕',
              on: {
                click: () => {
                  showSpeedSortModal = false;
                  render();
                }
              }
            })
          ]),
          el('div', { className: 'speed-stats-row' }, [
            el('span', { text: t(lang, 'speedSortRemaining', { count: totalUnsorted }) }),
            el('span', { text: t(lang, 'speedSortSortedSession', { count: speedSortSortedCount }) }),
            el('button', {
              type: 'button',
              className: 'btn btn-secondary btn-sm',
              disabled: speedSortHistory.length === 0,
              text: '↩ ' + t(lang, 'undo') + ' (Z)',
              on: { click: speedSortUndo }
            })
          ]),
          !current
            ? el('div', { className: 'empty-state' }, [
                el('div', { text: Object.keys(state.channels).length === 0 ? t(lang, 'noChannelsYet') : t(lang, 'speedSortDone') })
              ])
            : el('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } }, [
                el('div', { className: 'speed-channel-hero' }, [
                  current.avatar
                    ? el('img', { className: 'speed-avatar', src: current.avatar, alt: '' })
                    : el('div', {
                        className: 'speed-avatar speed-avatar-fallback',
                        text: (current.title || '?').slice(0, 1).toUpperCase()
                      }),
                  el('div', { style: { minWidth: 0, flex: 1 } }, [
                    el('a', {
                      className: 'speed-channel-title',
                      href: current.url || 'https://www.youtube.com/' + (current.handle || 'channel/' + current.channelId),
                      target: '_blank',
                      rel: 'noopener noreferrer',
                      text: current.title || current.key
                    }),
                    el('div', { className: 'speed-channel-sub', text: current.handle || current.channelId || '' })
                  ]),
                  el('button', {
                    type: 'button',
                    className: 'btn btn-secondary btn-sm',
                    text: t(lang, 'skip') + ' (Space)',
                    on: { click: () => speedSortSkip(current.key) }
                  })
                ]),
                state.folders.length === 0
                  ? el('div', { className: 'empty-state', style: { padding: '18px' } }, [
                      el('div', { text: t(lang, 'noFoldersYet') }),
                      el('div', { style: { marginTop: '10px' } }, [
                        el('button', {
                          type: 'button',
                          className: 'btn btn-secondary',
                          text: '✨ ' + t(lang, 'starterFoldersBtn'),
                          on: {
                            click: async () => {
                              const res = await Storage.createStarterFolders(lang);
                              state = res.state;
                              render();
                            }
                          }
                        })
                      ])
                    ])
                  : el(
                      'div',
                      { className: 'speed-folders-grid' },
                      state.folders.map((folder, idx) =>
                        el(
                          'button',
                          {
                            type: 'button',
                            className: 'speed-folder-btn',
                            on: { click: () => speedSortAssign(current.key, folder.id) }
                          },
                          [
                            idx < 9 ? el('span', { className: 'kbd-badge', text: String(idx + 1) }) : null,
                            el('span', { className: 'dot', style: { backgroundColor: folder.color } }),
                            el('span', { text: folder.icon || '📁' }),
                            el('span', { className: 'speed-folder-name', text: folder.name })
                          ]
                        )
                      )
                    ),
                speedSortNewFolderOpen
                  ? el('div', { className: 'create-row' }, [
                      el('input', {
                        type: 'text',
                        className: 'input',
                        id: 'tf-speed-new-folder-input',
                        placeholder: t(lang, 'folderNamePlaceholder'),
                        value: speedSortNewFolderName,
                        on: {
                          input: (e) => (speedSortNewFolderName = e.target.value),
                          keydown: async (e) => {
                            if (e.key === 'Enter') {
                              const name = speedSortNewFolderName.trim();
                              if (!name) return;
                              state = await Storage.createFolder({ name });
                              speedSortNewFolderName = '';
                              speedSortNewFolderOpen = false;
                              render();
                            } else if (e.key === 'Escape') {
                              speedSortNewFolderOpen = false;
                              render();
                            }
                          }
                        }
                      }),
                      el('button', {
                        type: 'button',
                        className: 'btn btn-primary btn-sm',
                        text: t(lang, 'create'),
                        on: {
                          click: async () => {
                            const name = speedSortNewFolderName.trim();
                            if (!name) return;
                            state = await Storage.createFolder({ name });
                            speedSortNewFolderName = '';
                            speedSortNewFolderOpen = false;
                            render();
                          }
                        }
                      })
                    ])
                  : el('div', { className: 'speed-actions-row' }, [
                      el('button', {
                        type: 'button',
                        className: 'btn btn-secondary btn-sm',
                        text: '+ ' + t(lang, 'newFolder') + ' (N)',
                        on: {
                          click: () => {
                            speedSortNewFolderOpen = true;
                            render();
                            setTimeout(() => document.getElementById('tf-speed-new-folder-input')?.focus(), 10);
                          }
                        }
                      })
                    ]),
                el('div', { className: 'speed-hint-bar', text: t(lang, 'speedSortHint') })
              ])
        ])
      ]
    );

    return backdrop;
  }

  function renderAutoRulesModal(lang) {
    if (!showAutoRulesModal) return null;

    const folderMap = new Map(state.folders.map((f) => [f.id, f]));
    if (!ruleFolderId && state.folders.length > 0) {
      ruleFolderId = state.folders[0].id;
    }

    const folderSel = el('select', {
      className: 'select',
      on: { change: (e) => (ruleFolderId = e.target.value) }
    });
    for (const f of state.folders) {
      folderSel.appendChild(
        el('option', {
          value: f.id,
          text: `${f.icon || '📁'} ${f.name}`,
          selected: ruleFolderId === f.id
        })
      );
    }

    const keywordIn = el('input', {
      type: 'text',
      className: 'input',
      placeholder: t(lang, 'ruleKeywordPlaceholder'),
      value: ruleKeywordInput,
      on: {
        input: (e) => (ruleKeywordInput = e.target.value),
        keydown: (e) => {
          if (e.key === 'Enter') handleAddRule();
        }
      }
    });

    async function handleAddRule() {
      const kw = ruleKeywordInput.trim();
      if (!kw || !ruleFolderId) return;
      state = await Storage.addAutoRule(kw, ruleFolderId);
      ruleKeywordInput = '';
      render();
    }

    const rules = Array.isArray(state.autoRules) ? state.autoRules : [];

    const backdrop = el(
      'div',
      {
        className: 'modal-backdrop',
        on: {
          click: (e) => {
            if (e.target === backdrop) {
              showAutoRulesModal = false;
              render();
            }
          }
        }
      },
      [
        el('div', { className: 'modal-card modal-wide' }, [
          el('div', { className: 'modal-header' }, [
            el('span', { text: '🤖 ' + t(lang, 'autoRules') }),
            el('button', {
              type: 'button',
              className: 'icon-btn',
              text: '✕',
              on: {
                click: () => {
                  showAutoRulesModal = false;
                  render();
                }
              }
            })
          ]),
          el('div', { className: 'rules-desc', text: t(lang, 'autoRulesDesc') }),
          el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } }, [
            el('button', {
              type: 'button',
              className: 'btn btn-secondary btn-sm',
              disabled: state.folders.length === 0,
              text: '✨ ' + t(lang, 'suggestRules'),
              on: {
                click: async () => {
                  const res = await Storage.createSuggestedRules();
                  state = res.state;
                  statusBanner = {
                    text: t(lang, 'rulesSuggestedResult', { count: res.extra.addedCount || 0 }),
                    isError: false
                  };
                  render();
                }
              }
            }),
            el('button', {
              type: 'button',
              className: 'btn btn-primary btn-sm',
              disabled: rules.length === 0,
              text: '▶ ' + t(lang, 'applyRulesNow'),
              on: {
                click: async () => {
                  const res = await Storage.applyAutoRules();
                  state = res.state;
                  statusBanner = {
                    text: t(lang, 'rulesAppliedResult', { count: res.extra.movedCount || 0 }),
                    isError: false
                  };
                  render();
                }
              }
            })
          ]),
          state.folders.length > 0
            ? el('div', { className: 'rule-form' }, [
                keywordIn,
                folderSel,
                el('button', {
                  type: 'button',
                  className: 'btn btn-primary btn-sm',
                  text: t(lang, 'addRule'),
                  on: { click: handleAddRule }
                })
              ])
            : el('div', { className: 'rules-desc', text: t(lang, 'noFoldersYet') }),
          el(
            'div',
            { className: 'rules-list' },
            rules.length === 0
              ? [el('div', { className: 'rules-desc', text: t(lang, 'noRulesYet') })]
              : rules.map((r) => {
                  const f = folderMap.get(r.folderId);
                  return el('div', { className: 'rule-row' }, [
                    el('div', { className: 'rule-keywords', text: r.keyword }),
                    f
                      ? el('span', { className: 'folder-tag' }, [
                          el('span', { className: 'dot', style: { backgroundColor: f.color } }),
                          el('span', { text: `${f.icon || '📁'} ${f.name}` })
                        ])
                      : null,
                    el('button', {
                      type: 'button',
                      className: 'icon-btn',
                      text: '🗑',
                      on: {
                        click: async () => {
                          state = await Storage.deleteAutoRule(r.id);
                          render();
                        }
                      }
                    })
                  ]);
                })
          ),
          el('label', { className: 'setting-item' }, [
            el('span', { text: t(lang, 'settingAutoApplyRulesOnSync') }),
            el('input', {
              type: 'checkbox',
              checked: Boolean(state.settings.autoApplyRulesOnSync),
              on: {
                change: async (e) => {
                  state = await Storage.updateSettings({ autoApplyRulesOnSync: e.target.checked });
                  render();
                }
              }
            })
          ])
        ])
      ]
    );

    return backdrop;
  }

  function renderSettingsModal(lang) {
    if (!showSettingsModal) return null;

    const toggles = [
      { key: 'showSidebarFolders', label: t(lang, 'settingShowSidebar') },
      { key: 'hideFolderedInSidebar', label: t(lang, 'settingHideFolderedSidebar') },
      { key: 'showFeedFilterBar', label: t(lang, 'settingShowFeedBar') },
      { key: 'showChannelBadges', label: t(lang, 'settingShowBadges') },
      { key: 'showHomeAndSearchBadges', label: t(lang, 'settingHomeSearchBadges') },
      { key: 'enablePlaylistFilter', label: t(lang, 'settingPlaylistFilter') },
      { key: 'hideLiveAndPremieres', label: t(lang, 'hideLive') },
      { key: 'hideMutedInFeed', label: t(lang, 'settingHideMutedInFeed') },
      { key: 'autoOpenPickerOnSubscribe', label: t(lang, 'settingAutoPickerOnSubscribe') },
      { key: 'autoApplyRulesOnSync', label: t(lang, 'settingAutoApplyRulesOnSync') },
      { key: 'resetFilterOnVisit', label: t(lang, 'settingResetFilterOnVisit') },
      { key: 'autoLoadFeed', label: t(lang, 'settingAutoLoadFeed') },
      { key: 'cloudSyncEnabled', label: t(lang, 'settingCloudSync') },
      { key: 'multiFolderMode', label: t(lang, 'settingMultiFolder') }
    ];

    const themeSel = el('select', {
      className: 'select',
      on: {
        change: async (e) => {
          state = await Storage.updateSettings({ uiTheme: e.target.value });
          render();
        }
      }
    });
    const curTheme = state.settings.uiTheme || 'dark';
    themeSel.appendChild(el('option', { value: 'dark', text: t(lang, 'themeDark'), selected: curTheme === 'dark' }));
    themeSel.appendChild(el('option', { value: 'light', text: t(lang, 'themeLight'), selected: curTheme === 'light' }));
    themeSel.appendChild(el('option', { value: 'auto', text: t(lang, 'themeAuto'), selected: curTheme === 'auto' }));

    const syncIntervalSel = el('select', {
      className: 'select',
      on: {
        change: async (e) => {
          state = await Storage.updateSettings({ autoSyncIntervalHours: Number(e.target.value) });
          render();
        }
      }
    });
    const curHours = Number(state.settings.autoSyncIntervalHours ?? 24);
    syncIntervalSel.appendChild(el('option', { value: '0', text: t(lang, 'autoSyncOff'), selected: curHours === 0 }));
    syncIntervalSel.appendChild(el('option', { value: '12', text: t(lang, 'autoSync12h'), selected: curHours === 12 }));
    syncIntervalSel.appendChild(el('option', { value: '24', text: t(lang, 'autoSync24h'), selected: curHours === 24 }));

    const unsubTotal = Object.values(state.channels).filter((c) => c.subscribed === false).length;

    const backdrop = el(
      'div',
      {
        className: 'modal-backdrop',
        on: {
          click: (e) => {
            if (e.target === backdrop) {
              showSettingsModal = false;
              render();
            }
          }
        }
      },
      [
        el('div', { className: 'modal-card modal-wide' }, [
          el('div', { className: 'modal-header' }, [
            el('span', { text: t(lang, 'settings') }),
            el('button', {
              type: 'button',
              className: 'icon-btn',
              text: '✕',
              on: {
                click: () => {
                  showSettingsModal = false;
                  render();
                }
              }
            })
          ]),
          ...toggles.map((item) =>
            el('label', { className: 'setting-item' }, [
              el('span', { text: item.label }),
              el('input', {
                type: 'checkbox',
                checked: Boolean(state.settings[item.key]),
                on: {
                  change: async (e) => {
                    state = await Storage.updateSettings({ [item.key]: e.target.checked });
                    render();
                  }
                }
              })
            ])
          ),
          el('div', { className: 'setting-item' }, [
            el('span', { text: t(lang, 'settingAutoSyncInterval') }),
            syncIntervalSel
          ]),
          el('div', { className: 'setting-item' }, [
            el('span', { text: t(lang, 'themeLabel') }),
            themeSel
          ]),
          (() => {
            let repoDraft = state.settings.githubRepo || '';
            const repoInput = el('input', {
              type: 'text',
              className: 'input',
              placeholder: 'owner/TubeFolders',
              value: repoDraft,
              on: {
                input: (e) => {
                  repoDraft = e.target.value;
                },
                change: async (e) => {
                  state = await Storage.updateSettings({ githubRepo: e.target.value.trim() });
                  render();
                }
              }
            });

            const boxChildren = [
              el('div', { className: 'updates-title', text: '📦 ' + t(lang, 'updatesTitle') }),
              el('div', { className: 'updates-row' }, [
                repoInput,
                el('button', {
                  type: 'button',
                  className: 'btn btn-secondary btn-sm',
                  disabled: checkingUpdate,
                  text: checkingUpdate ? t(lang, 'checkingUpdates') : t(lang, 'checkUpdates'),
                  on: {
                    click: async () => {
                      checkingUpdate = true;
                      updateError = '';
                      updateResult = null;
                      if (repoDraft.trim() !== (state.settings.githubRepo || '')) {
                        state = await Storage.updateSettings({ githubRepo: repoDraft.trim() });
                      }
                      render();
                      try {
                        updateResult = await Storage.checkGitHubUpdate(repoDraft);
                      } catch (err) {
                        const msg = err && err.message ? err.message : String(err);
                        updateError =
                          msg === 'INVALID_REPO'
                            ? t(lang, 'updateRepoMissing')
                            : t(lang, 'updateError', { error: msg });
                      } finally {
                        checkingUpdate = false;
                        render();
                      }
                    }
                  }
                })
              ])
            ];

            if (updateError) {
              boxChildren.push(el('div', { className: 'updates-result error', text: updateError }));
            } else if (updateResult) {
              if (updateResult.hasUpdate) {
                boxChildren.push(
                  el('div', { className: 'updates-result has-update' }, [
                    el('span', {
                      text: t(lang, 'updateAvailable', {
                        version: updateResult.latestVersion,
                        current: updateResult.currentVersion
                      })
                    }),
                    updateResult.zipUrl
                      ? el('a', {
                          className: 'btn btn-primary btn-sm',
                          href: updateResult.zipUrl,
                          target: '_blank',
                          rel: 'noopener noreferrer',
                          text: t(lang, 'downloadUpdate')
                        })
                      : null,
                    updateResult.releaseUrl
                      ? el('a', {
                          className: 'btn btn-secondary btn-sm',
                          href: updateResult.releaseUrl,
                          target: '_blank',
                          rel: 'noopener noreferrer',
                          text: t(lang, 'openReleasePage')
                        })
                      : null
                  ])
                );
              } else {
                boxChildren.push(
                  el('div', {
                    className: 'updates-result',
                    text: t(lang, 'updateLatest', { version: updateResult.currentVersion })
                  })
                );
              }
            }

            return el('div', { className: 'updates-box' }, boxChildren);
          })(),
          el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '4px' } }, [
            el('button', {
              type: 'button',
              className: 'btn btn-secondary btn-sm',
              text: '☁️ ' + t(lang, 'syncNowCloud'),
              on: {
                click: async () => {
                  try {
                    const res = await Storage.syncCloudNow();
                    if (res && res.state) state = res.state;
                    statusBanner = { text: t(lang, 'cloudSyncDone'), isError: false };
                  } catch (err) {
                    statusBanner = {
                      text: t(lang, 'cloudSyncError', { error: err && err.message ? err.message : String(err) }),
                      isError: true
                    };
                  }
                  render();
                }
              }
            }),
            unsubTotal > 0
              ? el('button', {
                  type: 'button',
                  className: 'btn btn-danger btn-sm',
                  text: t(lang, 'purgeUnsubscribed', { count: unsubTotal }),
                  on: {
                    click: async () => {
                      if (!window.confirm(t(lang, 'confirmPurgeUnsubscribed', { count: unsubTotal }))) return;
                      const res = await Storage.purgeUnsubscribed();
                      state = res.state;
                      statusBanner = {
                        text: t(lang, 'purgedDone', { count: res.extra.removedCount || 0 }),
                        isError: false
                      };
                      render();
                    }
                  }
                })
              : null
          ]),
          el('div', { className: 'donate-box' }, [
            el('div', { className: 'updates-title', text: '❤️ ' + t(lang, 'donateTitle') }),
            ...DONATE_WALLETS.map((w) => {
              const addrInput = el('input', {
                type: 'text',
                className: 'input donate-addr',
                value: w.address,
                readonly: 'readonly',
                on: { click: () => addrInput.select() }
              });
              const copyBtn = el('button', {
                type: 'button',
                className: 'btn btn-secondary btn-sm',
                text: t(lang, 'copyAddress'),
                on: {
                  click: async () => {
                    try {
                      if (navigator.clipboard && navigator.clipboard.writeText) {
                        await navigator.clipboard.writeText(w.address);
                      } else {
                        addrInput.select();
                      }
                    } catch {
                      addrInput.select();
                    }
                    copyBtn.textContent = '✓ ' + t(lang, 'copiedAddress');
                    setTimeout(() => {
                      copyBtn.textContent = t(lang, 'copyAddress');
                    }, 1800);
                  }
                }
              });
              return el('div', { className: 'donate-row' }, [
                el('span', { className: 'donate-badge', text: `${w.label} (${w.network})` }),
                addrInput,
                copyBtn
              ]);
            })
          ]),
          el('div', { style: { display: 'flex', justifyContent: 'space-between', marginTop: '8px' } }, [
            el('button', {
              type: 'button',
              className: 'btn btn-danger',
              text: t(lang, 'resetData'),
              on: {
                click: async () => {
                  if (!window.confirm(t(lang, 'confirmReset'))) return;
                  state = await Storage.resetData();
                  activeView = 'all';
                  selectedKeys.clear();
                  showSettingsModal = false;
                  render();
                }
              }
            }),
            el('button', {
              type: 'button',
              className: 'btn btn-primary',
              text: t(lang, 'save'),
              on: {
                click: () => {
                  showSettingsModal = false;
                  render();
                }
              }
            })
          ])
        ])
      ]
    );

    return backdrop;
  }

  function renderRssModal(lang) {
    if (!showRssModal) return null;

    const playIds = rssVideos.map((v) => v.videoId).filter(Boolean).slice(0, 50);

    const backdrop = el(
      'div',
      {
        className: 'modal-backdrop',
        on: {
          click: (e) => {
            if (e.target === backdrop) {
              showRssModal = false;
              render();
            }
          }
        }
      },
      [
        el('div', { className: 'modal-card modal-wide' }, [
          el('div', { className: 'modal-header' }, [
            el('span', { text: `📡 ${t(lang, 'rssFeedTab')} — ${rssScopeTitle}` }),
            el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, [
              playIds.length > 0
                ? el('button', {
                    type: 'button',
                    className: 'btn btn-primary btn-sm',
                    text: '▶ ' + t(lang, 'playAllFeed') + ` (${playIds.length})`,
                    on: {
                      click: () => {
                        const url = 'https://www.youtube.com/watch_videos?video_ids=' + playIds.join(',');
                        window.open(url, '_blank', 'noopener,noreferrer');
                      }
                    }
                  })
                : null,
              el('button', {
                type: 'button',
                className: 'icon-btn',
                text: '✕',
                on: {
                  click: () => {
                    showRssModal = false;
                    render();
                  }
                }
              })
            ])
          ]),
          rssLoading
            ? el('div', { className: 'empty-state', text: t(lang, 'rssLoading') })
            : rssVideos.length === 0
              ? el('div', { className: 'empty-state', text: t(lang, 'rssEmpty') })
              : el(
                  'div',
                  { className: 'rss-grid' },
                  rssVideos.map((v) =>
                    el(
                      'a',
                      {
                        className: 'rss-video-card',
                        href: v.url,
                        target: '_blank',
                        rel: 'noopener noreferrer'
                      },
                      [
                        v.thumbnail ? el('img', { className: 'rss-thumb', src: v.thumbnail, alt: '' }) : null,
                        el('div', { className: 'rss-video-body' }, [
                          el('div', { className: 'rss-video-title', text: v.title || v.videoId }),
                          el('div', {
                            className: 'rss-video-meta',
                            text: `${v.channelTitle || ''} • ${
                              v.publishedAt ? new Date(v.publishedAt).toLocaleDateString(lang) : ''
                            }`
                          })
                        ])
                      ]
                    )
                  )
                )
        ])
      ]
    );

    return backdrop;
  }

  function render() {
    if (!state) return;
    applyUiTheme(state.settings.uiTheme);
    const lang = getLang(state.settings);
    document.documentElement.lang = lang;
    document.title = `${t(lang, 'appName')} — ${t(lang, 'appSubtitle')}`;
    app.replaceChildren();

    app.appendChild(renderTopBar(lang));

    if (statusBanner) {
      app.appendChild(
        el('div', {
          className: 'status-banner' + (statusBanner.isError ? ' error' : ''),
          text: statusBanner.text
        })
      );
    } else if (state.lastSyncError) {
      const errText =
        state.lastSyncError === 'NOT_LOGGED_IN'
          ? t(lang, 'syncNotLoggedIn')
          : t(lang, 'lastSyncErrorNotice', { error: state.lastSyncError });
      app.appendChild(
        el('div', {
          className: 'status-banner error',
          text: errText
        })
      );
    }

    app.appendChild(
      el('div', { className: 'workspace' }, [
        renderFoldersPane(lang),
        renderMainPane(lang)
      ])
    );

    const modal = renderSettingsModal(lang);
    if (modal) app.appendChild(modal);

    const speedModal = renderSpeedSortModal(lang);
    if (speedModal) app.appendChild(speedModal);

    const rulesModal = renderAutoRulesModal(lang);
    if (rulesModal) app.appendChild(rulesModal);

    const rssModal = renderRssModal(lang);
    if (rssModal) app.appendChild(rssModal);
  }

  document.addEventListener('keydown', (e) => {
    if (!showSpeedSortModal) return;
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.key === 'Escape') {
      showSpeedSortModal = false;
      render();
      return;
    }

    if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace' || e.key === 'я' || e.key === 'Я') {
      e.preventDefault();
      speedSortUndo();
      return;
    }

    if (e.key === 'n' || e.key === 'N' || e.key === 'т' || e.key === 'Т') {
      e.preventDefault();
      speedSortNewFolderOpen = true;
      render();
      setTimeout(() => document.getElementById('tf-speed-new-folder-input')?.focus(), 10);
      return;
    }

    const queue = getSpeedSortQueue();
    const current = queue[0];
    if (!current) return;

    if (e.key === ' ' || e.key === 'ArrowRight') {
      e.preventDefault();
      speedSortSkip(current.key);
      return;
    }

    if (/^[1-9]$/.test(e.key)) {
      const idx = Number(e.key) - 1;
      const folder = state && state.folders && state.folders[idx];
      if (folder) {
        e.preventDefault();
        speedSortAssign(current.key, folder.id);
      }
    }
  });

  async function init() {
    if (typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-color-scheme: light)');
      if (mq && typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', () => {
          if (state && state.settings && state.settings.uiTheme === 'auto') {
            applyUiTheme('auto');
          }
        });
      }
    }
    state = await Storage.getState();
    Storage.subscribe((next) => {
      state = next;
      if (
        activeView !== 'all' &&
        activeView !== '__unsorted__' &&
        activeView !== '__new__' &&
        activeView !== '__unsubscribed__' &&
        activeView !== '__muted__' &&
        activeView !== '__inactive__' &&
        !state.folders.some((f) => f.id === activeView)
      ) {
        activeView = 'all';
      }
      render();
    });
    render();
  }

  init();
})();
