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
  let activeTab = 'folders'; // 'folders' | 'channels' | 'settings'
  let expandedFolderIds = new Set();
  let editingFolderId = null;
  let editDraft = null;
  let openEmojiTarget = null;
  let channelSearch = '';
  let channelFilter = 'all'; // 'all' | '__unsorted__' | folderId
  let channelRenderLimit = 120;
  let syncing = false;
  let statusBanner = null; // { text, isError }

  let newFolderName = '';
  let newFolderColor = FOLDER_COLORS[0];
  let newFolderIcon = FOLDER_ICONS[0];
  let newFolderParentId = '';

  let checkingUpdate = false;
  let updateResult = null;
  let updateError = '';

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
        } else if (k === 'checked' || k === 'disabled' || k === 'value' || k === 'selected') {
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

  function renderLanguageSelect(lang, className) {
    const sel = el('select', {
      className: className || 'select',
      title: t(lang, 'settingLanguage'),
      on: {
        change: async (e) => {
          state = await Storage.updateSettings({ language: e.target.value });
          render();
        }
      }
    });
    for (const item of LANGUAGES) {
      sel.appendChild(
        el('option', {
          value: item.code,
          text: item.label,
          selected: lang === item.code
        })
      );
    }
    return sel;
  }

  function renderHeader(lang) {
    const iconUrl = chrome.runtime.getURL('assets/icon32.png');

    return el('header', { className: 'popup-header' }, [
      el('div', { className: 'brand' }, [
        el('img', { src: iconUrl, alt: 'TubeFolders' }),
        el('div', {}, [
          el('div', { className: 'brand-title', text: t(lang, 'appName') })
        ])
      ]),
      el('div', { className: 'header-actions' }, [
        el('button', {
          type: 'button',
          className: 'icon-btn',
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
          className: 'icon-btn',
          title: t(lang, 'syncSubscriptions'),
          disabled: syncing,
          text: syncing ? '⏳' : '🔄',
          on: { click: handleSync }
        }),
        renderLanguageSelect(lang, 'select lang-select'),
        el('button', {
          type: 'button',
          className: 'btn btn-primary btn-sm',
          text: t(lang, 'openManager'),
          on: { click: () => Storage.openManager() }
        })
      ])
    ]);
  }

  function renderStats(lang) {
    const allChannels = Object.values(state.channels);
    const folderedSet = getAllFolderedChannelKeys(state);
    const organizedCount = allChannels.filter((c) => folderedSet.has(c.key)).length;
    const unsortedCount = Math.max(0, allChannels.length - organizedCount);

    const cards = [
      { value: allChannels.length, label: t(lang, 'totalChannelsCount') },
      { value: organizedCount, label: t(lang, 'organizedCount') },
      { value: unsortedCount, label: t(lang, 'unsortedCount') },
      { value: state.folders.length, label: t(lang, 'foldersCount') }
    ];

    return el(
      'div',
      { className: 'stats-bar' },
      cards.map((c) =>
        el('div', { className: 'stat-card' }, [
          el('div', { className: 'stat-value', text: String(c.value) }),
          el('div', { className: 'stat-label', text: c.label })
        ])
      )
    );
  }

  function renderFolderMoveSelect(lang, ch, currentFolderId) {
    const sel = el('select', {
      className: 'select channel-move-select',
      on: {
        change: async (e) => {
          const target = e.target.value || null;
          state = await Storage.moveChannel(ch.key, target);
          render();
        }
      }
    });

    sel.appendChild(
      el('option', {
        value: '',
        text: t(lang, 'unsorted'),
        selected: !currentFolderId
      })
    );
    for (const { folder: f, depth } of getOrderedFolderTree(state)) {
      const prefix = depth > 0 ? '— '.repeat(Math.min(depth, 4)) : '';
      sel.appendChild(
        el('option', {
          value: f.id,
          text: `${prefix}${f.icon || '📁'} ${f.name}`,
          selected: currentFolderId === f.id
        })
      );
    }
    return sel;
  }

  function renderFoldersTab(lang) {
    const wrap = el('div', { className: 'tab-content' });

    // Create folder box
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
          if (e.key === 'Enter') createFolderAction();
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

    async function createFolderAction() {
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
      style: { width: '100%' },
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

    wrap.appendChild(
      el('div', { className: 'create-box' }, [
        el('div', { className: 'create-row' }, [
          emojiPicker.button,
          nameInput,
          el('button', {
            type: 'button',
            className: 'btn btn-primary btn-sm',
            text: t(lang, 'create'),
            on: { click: createFolderAction }
          })
        ]),
        emojiPicker.popover,
        parentSelect,
        swatches
      ])
    );

    if (state.folders.length === 0) {
      wrap.appendChild(
        el('div', { className: 'empty-state' }, [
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
                  statusBanner = {
                    text: t(lang, 'starterFoldersDone', { count: res.extra.createdCount || 0 }),
                    isError: false
                  };
                  render();
                }
              }
            })
          ])
        ])
      );
      return wrap;
    }

    for (const { folder, depth } of getOrderedFolderTree(state)) {
      const keys = state.folderChannels[folder.id] || [];
      const isExpanded = expandedFolderIds.has(folder.id);
      const isEditing = editingFolderId === folder.id;

      const card = el('div', {
        className: 'folder-card',
        style: depth > 0 ? { marginLeft: `${Math.min(depth, 4) * 12}px` } : undefined
      });

      const head = el(
        'div',
        {
          className: 'folder-card-head',
          on: {
            click: () => {
              if (expandedFolderIds.has(folder.id)) expandedFolderIds.delete(folder.id);
              else expandedFolderIds.add(folder.id);
              render();
            }
          }
        },
        [
          el('span', { text: isExpanded ? '▾' : '▸', style: { color: 'var(--text-muted)', width: '12px' } }),
          el('span', { className: 'dot', style: { backgroundColor: folder.color } }),
          el('span', { text: folder.icon || '📁' }),
          el('span', { className: 'folder-title', text: folder.name }),
          el('span', { className: 'count-pill', text: String(keys.length) }),
          el('div', { className: 'folder-actions' }, [
            el('button', {
              type: 'button',
              className: 'icon-btn',
              title: t(lang, 'openSubscriptionsFeed'),
              text: '▶',
              on: {
                click: (e) => {
                  e.stopPropagation();
                  Storage.openSubscriptionsFeed(folder.id);
                }
              }
            }),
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
                  state = await Storage.deleteFolder(folder.id);
                  render();
                }
              }
            })
          ])
        ]
      );
      card.appendChild(head);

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
          style: { width: '100%' },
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
          on: {
            input: (e) => {
              editDraft.name = e.target.value;
            }
          }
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

        card.appendChild(
          el('div', { className: 'folder-edit-row' }, [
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

      if (isExpanded) {
        const body = el('div', { className: 'folder-body' });
        const channelsInFolder = keys
          .map((k) => state.channels[k])
          .filter(Boolean)
          .sort((a, b) => (a.title || '').localeCompare(b.title || ''));

        if (channelsInFolder.length === 0) {
          body.appendChild(
            el('div', {
              text: t(lang, 'emptyFolder'),
              style: { fontSize: '12px', color: 'var(--text-muted)', padding: '4px 0' }
            })
          );
        } else {
          for (const ch of channelsInFolder) {
            const channelHref = ch.url || 'https://www.youtube.com/' + (ch.handle || 'channel/' + ch.channelId);
            body.appendChild(
              el('div', { className: 'channel-row' }, [
                makeAvatar(ch),
                el('div', { className: 'channel-meta' }, [
                  el('a', {
                    className: 'channel-name channel-name-link',
                    href: channelHref,
                    target: '_blank',
                    rel: 'noopener noreferrer',
                    text: ch.title || ch.key
                  }),
                  el('div', { className: 'channel-sub', text: ch.handle || ch.channelId || '' })
                ]),
                renderFolderMoveSelect(lang, ch, folder.id),
                el('button', {
                  type: 'button',
                  className: 'icon-btn',
                  title: t(lang, 'removeFromFolder'),
                  text: '✕',
                  on: {
                    click: async () => {
                      state = await Storage.removeChannelFromFolder(ch.key, folder.id);
                      render();
                    }
                  }
                })
              ])
            );
          }
        }
        card.appendChild(body);
      }

      wrap.appendChild(card);
    }

    return wrap;
  }

  function renderChannelsTab(lang) {
    const wrap = el('div', { className: 'tab-content' });

    const searchInput = el('input', {
      type: 'text',
      className: 'input',
      placeholder: t(lang, 'searchChannels'),
      value: channelSearch,
      on: {
        input: (e) => {
          channelSearch = e.target.value;
          channelRenderLimit = 120;
          renderChannelsList();
        }
      }
    });

    const filterSelect = el('select', {
      className: 'select',
      on: {
        change: (e) => {
          channelFilter = e.target.value;
          channelRenderLimit = 120;
          renderChannelsList();
        }
      }
    });
    filterSelect.appendChild(el('option', { value: 'all', text: t(lang, 'allChannels'), selected: channelFilter === 'all' }));
    filterSelect.appendChild(el('option', { value: '__unsorted__', text: t(lang, 'unsorted'), selected: channelFilter === '__unsorted__' }));
    filterSelect.appendChild(el('option', { value: '__new__', text: t(lang, 'newChannelsNav'), selected: channelFilter === '__new__' }));
    filterSelect.appendChild(el('option', { value: '__unsubscribed__', text: t(lang, 'unsubscribedNav'), selected: channelFilter === '__unsubscribed__' }));
    filterSelect.appendChild(el('option', { value: '__muted__', text: t(lang, 'mutedNav'), selected: channelFilter === '__muted__' }));
    for (const { folder: f, depth } of getOrderedFolderTree(state)) {
      const prefix = depth > 0 ? '— '.repeat(Math.min(depth, 4)) : '';
      filterSelect.appendChild(
        el('option', {
          value: f.id,
          text: `${prefix}${f.icon || '📁'} ${f.name}`,
          selected: channelFilter === f.id
        })
      );
    }

    wrap.appendChild(el('div', { className: 'filter-toolbar' }, [searchInput, filterSelect]));

    const listContainer = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } });
    wrap.appendChild(listContainer);

    function renderChannelsList() {
      listContainer.replaceChildren();
      const all = Object.values(state.channels).sort((a, b) => (a.title || '').localeCompare(b.title || ''));
      const folderedSet = getAllFolderedChannelKeys(state);

      if (all.length === 0) {
        listContainer.appendChild(
          el('div', { className: 'empty-state' }, [
            el('div', { text: t(lang, 'noChannelsYet') }),
            el('div', { style: { marginTop: '10px' } }, [
              el('button', {
                type: 'button',
                className: 'btn btn-primary',
                text: t(lang, 'syncSubscriptions'),
                on: { click: handleSync }
              })
            ])
          ])
        );
        return;
      }

      const q = channelSearch.trim().toLowerCase();
      const newThreshold = Date.now() - 14 * 24 * 60 * 60 * 1000;
      const filtered = all.filter((ch) => {
        if (q) {
          const hay = `${ch.title || ''} ${ch.handle || ''} ${ch.channelId || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (channelFilter === '__unsorted__') {
          return !folderedSet.has(ch.key);
        }
        if (channelFilter === '__new__') {
          return typeof ch.firstSeenAt === 'number' && ch.firstSeenAt >= newThreshold;
        }
        if (channelFilter === '__unsubscribed__') {
          return ch.subscribed === false;
        }
        if (channelFilter === '__muted__') {
          return Boolean(ch.muted);
        }
        if (channelFilter !== 'all') {
          const ids = getFolderDescendantIds(state, channelFilter);
          return ids.some((fid) => (state.folderChannels[fid] || []).includes(ch.key));
        }
        return true;
      });

      if (filtered.length === 0) {
        listContainer.appendChild(el('div', { className: 'empty-state', text: t(lang, 'noMatchingChannels') }));
        return;
      }

      const visible = filtered.slice(0, channelRenderLimit);
      for (const ch of visible) {
        const fids = getChannelFolderIds(state, ch.key);
        const channelHref = ch.url || 'https://www.youtube.com/' + (ch.handle || 'channel/' + ch.channelId);
        const subParts = [ch.handle || ch.channelId || ''];
        if (ch.muted) subParts.push(`🔇 ${t(lang, 'mutedBadge')}`);
        if (ch.note) subParts.push(`📝 ${ch.note}`);
        listContainer.appendChild(
          el('div', { className: 'channel-row' }, [
            makeAvatar(ch),
            el('div', { className: 'channel-meta' }, [
              el('a', {
                className: 'channel-name channel-name-link',
                href: channelHref,
                target: '_blank',
                rel: 'noopener noreferrer',
                text: ch.title || ch.key
              }),
              el('div', { className: 'channel-sub', text: subParts.filter(Boolean).join(' • ') })
            ]),
            renderFolderMoveSelect(lang, ch, fids[0] || ''),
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
      }

      if (filtered.length > visible.length) {
        listContainer.appendChild(
          el('button', {
            type: 'button',
            className: 'btn btn-secondary',
            text: `${t(lang, 'loadMoreHint')} (${filtered.length - visible.length})`,
            on: {
              click: () => {
                channelRenderLimit += 120;
                renderChannelsList();
              }
            }
          })
        );
      }
    }

    renderChannelsList();
    return wrap;
  }

  function renderSettingsTab(lang) {
    const wrap = el('div', { className: 'tab-content' });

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

    for (const item of toggles) {
      wrap.appendChild(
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
      );
    }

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
    wrap.appendChild(
      el('div', { className: 'setting-item' }, [
        el('span', { text: t(lang, 'settingAutoSyncInterval') }),
        syncIntervalSel
      ])
    );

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
    wrap.appendChild(
      el('div', { className: 'setting-item' }, [
        el('span', { text: t(lang, 'themeLabel') }),
        themeSel
      ])
    );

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

    const updateChildren = [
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
                updateError = msg === 'INVALID_REPO' ? t(lang, 'updateRepoMissing') : t(lang, 'updateError', { error: msg });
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
      updateChildren.push(el('div', { className: 'updates-result error', text: updateError }));
    } else if (updateResult) {
      if (updateResult.hasUpdate) {
        updateChildren.push(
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
        updateChildren.push(
          el('div', {
            className: 'updates-result',
            text: t(lang, 'updateLatest', { version: updateResult.currentVersion })
          })
        );
      }
    }
    wrap.appendChild(el('div', { className: 'updates-box' }, updateChildren));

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

    wrap.appendChild(fileInput);

    wrap.appendChild(
      el('div', { className: 'settings-actions' }, [
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          text: t(lang, 'openAllSubscriptions'),
          on: {
            click: () => chrome.tabs.create({ url: 'https://www.youtube.com/feed/channels' })
          }
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          text: t(lang, 'exportBackup'),
          on: {
            click: () => {
              const json = exportStateJson(state);
              const blob = new Blob([json], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = el('a', { href: url, download: 'tubefolders-backup.json' });
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
          }
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          text: t(lang, 'exportOpml'),
          on: {
            click: () => {
              const xml = exportStateOpml(state);
              const blob = new Blob([xml], { type: 'application/xml' });
              const url = URL.createObjectURL(blob);
              const a = el('a', { href: url, download: 'tubefolders-subscriptions.opml' });
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
          }
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          text: t(lang, 'exportCsv'),
          on: {
            click: () => {
              const csv = exportChannelsCsv(state);
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
              const url = URL.createObjectURL(blob);
              const a = el('a', { href: url, download: 'tubefolders-channels.csv' });
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
          }
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          text: t(lang, 'importBackup'),
          on: { click: () => fileInput.click() }
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-danger',
          text: t(lang, 'resetData'),
          on: {
            click: async () => {
              if (!window.confirm(t(lang, 'confirmReset'))) return;
              state = await Storage.resetData();
              render();
            }
          }
        })
      ])
    );

    wrap.appendChild(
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
      ])
    );

    return wrap;
  }

  function render() {
    if (!state) return;
    applyUiTheme(state.settings.uiTheme);
    const lang = getLang(state.settings);
    document.documentElement.lang = lang;
    document.title = t(lang, 'appName');
    app.replaceChildren();

    app.appendChild(renderHeader(lang));
    app.appendChild(renderStats(lang));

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

    const tabs = [
      { id: 'folders', label: t(lang, 'folders') },
      { id: 'channels', label: t(lang, 'channels') },
      { id: 'settings', label: t(lang, 'settings') }
    ];

    app.appendChild(
      el(
        'div',
        { className: 'tabs' },
        tabs.map((tb) =>
          el('button', {
            type: 'button',
            className: 'tab-btn' + (activeTab === tb.id ? ' active' : ''),
            text: tb.label,
            on: {
              click: () => {
                activeTab = tb.id;
                render();
              }
            }
          })
        )
      )
    );

    if (activeTab === 'folders') app.appendChild(renderFoldersTab(lang));
    else if (activeTab === 'channels') app.appendChild(renderChannelsTab(lang));
    else app.appendChild(renderSettingsTab(lang));

    const syncLabel = state.lastSyncAt
      ? t(lang, 'lastSyncTime', { time: new Date(state.lastSyncAt).toLocaleTimeString(lang) })
      : t(lang, 'lastSyncNever');

    app.appendChild(
      el('footer', { className: 'popup-footer' }, [
        el('span', { text: syncLabel }),
        el('span', { text: t(lang, 'localInfo').split('•')[0].trim() })
      ])
    );
  }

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
      render();
    });
    render();
  }

  init();
})();
