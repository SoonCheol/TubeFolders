(function (root, factory) {
  const api = factory(root);
  root.TubeFolders = root.TubeFolders || {};
  Object.assign(root.TubeFolders, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  let localFilterId = null; // null | '__unsorted__' | folderId
  let localSearch = '';
  let bulkMode = false;
  const selectedKeys = new Set();
  let lastShiftClickedKey = null;
  let selectedTargetFolderId = '';

  function isChannelsPage() {
    return window.location.pathname.startsWith('/feed/channels');
  }

  function extractChannelFromRenderer(renderer) {
    if (!renderer) return null;
    const { parseChannelIdentifier, getYouTubeAvatarSrc } = root.TubeFolders;
    const anchor = renderer.querySelector('a#main-link, a.channel-link');
    const href = anchor ? anchor.getAttribute('href') || '' : '';
    const parsed = href ? parseChannelIdentifier(href) : null;
    if (!parsed) return null;

    const titleEl = renderer.querySelector('#channel-title yt-formatted-string, ytd-channel-name #text');
    const title = titleEl ? titleEl.textContent.trim() : parsed.handle || parsed.channelId;

    // On /feed/channels, #subscribers often holds @handle text
    const subEl = renderer.querySelector('#subscribers');
    const subText = subEl ? subEl.textContent.trim() : '';
    const handle = parsed.handle || (subText.startsWith('@') && !subText.includes(' ') ? subText.toLowerCase() : null);

    const img = renderer.querySelector('#avatar img, yt-img-shadow img');
    const avatar = getYouTubeAvatarSrc(img);

    return {
      key: parsed.key,
      channelId: parsed.channelId,
      handle,
      customPath: parsed.customPath,
      url: 'https://www.youtube.com' + href,
      title,
      avatar,
      subscribed: true
    };
  }

  function collectChannelsPageItems() {
    if (!isChannelsPage()) return [];
    const renderers = document.querySelectorAll('ytd-browse[page-subtype="channels"] ytd-channel-renderer');
    const list = [];
    for (const r of renderers) {
      const ch = extractChannelFromRenderer(r);
      if (ch) list.push(ch);
    }
    return list;
  }

  function renderChannelsPage(state, options) {
    if (!isChannelsPage()) return;

    const browseEl =
      document.querySelector('ytd-browse[page-subtype="channels"]:not([hidden])') ||
      document.querySelector('ytd-browse[page-subtype="channels"]');
    if (!browseEl) return;

    const TF = root.TubeFolders;
    const {
      el,
      clearEl,
      svgIcon,
      ICONS,
      getLang,
      t,
      Storage,
      buildChannelMatchLookup,
      openFolderPicker
    } = TF;

    const onStateChange = options && options.onStateChange;
    const lang = getLang(state.settings);
    const lookup = buildChannelMatchLookup(state);
    const folderMap = new Map(state.folders.map((f) => [f.id, f]));

    if (localFilterId && localFilterId !== '__unsorted__' && !folderMap.has(localFilterId)) {
      localFilterId = null;
    }

    const primary = browseEl.querySelector('#primary') || browseEl;
    let toolbar = browseEl.querySelector('#tf-channels-toolbar');
    if (!toolbar) {
      toolbar = el('div', { id: 'tf-channels-toolbar', className: 'tf-channels-toolbar' });
      const target = primary.querySelector('ytd-section-list-renderer') || primary.firstElementChild;
      if (target && target.parentNode) {
        target.parentNode.insertBefore(toolbar, target);
      } else {
        primary.prepend(toolbar);
      }
    }

    function updateCardsVisibilityAndControls() {
      const renderers = browseEl.querySelectorAll('ytd-channel-renderer');
      const q = localSearch.trim().toLowerCase();

      for (const renderer of renderers) {
        const ch = extractChannelFromRenderer(renderer);
        if (!ch) continue;

        const canonicalKey = lookup.matchCandidate(ch) || ch.key;
        const folderIds = lookup.getFolderIdsForCandidate(ch);
        const matchesFilter = !localFilterId || lookup.isCandidateInFolder(ch, localFilterId);
        const matchesSearch =
          !q ||
          (ch.title && ch.title.toLowerCase().includes(q)) ||
          (ch.handle && ch.handle.toLowerCase().includes(q));

        renderer.classList.toggle('tf-feed-hidden', !(matchesFilter && matchesSearch));
        if (!renderer.hasAttribute('draggable')) {
          renderer.setAttribute('draggable', 'true');
        }

        // Bulk checkbox
        let checkboxWrap = renderer.querySelector('.tf-bulk-check-wrap');
        if (bulkMode) {
          if (!checkboxWrap) {
            const cb = el('input', {
              type: 'checkbox',
              className: 'tf-bulk-checkbox',
              checked: selectedKeys.has(canonicalKey),
              dataset: { tfKey: canonicalKey },
              on: {
                click: (e) => {
                  const keyToToggle = cb.dataset.tfKey || canonicalKey;
                  const targetChecked = cb.checked;
                  if (e.shiftKey && lastShiftClickedKey && lastShiftClickedKey !== keyToToggle) {
                    const visibleCbs = Array.from(
                      browseEl.querySelectorAll('ytd-channel-renderer:not(.tf-feed-hidden) .tf-bulk-checkbox')
                    );
                    const idxA = visibleCbs.findIndex((node) => node.dataset.tfKey === lastShiftClickedKey);
                    const idxB = visibleCbs.indexOf(cb);
                    if (idxA !== -1 && idxB !== -1) {
                      const start = Math.min(idxA, idxB);
                      const end = Math.max(idxA, idxB);
                      for (let i = start; i <= end; i++) {
                        const itemCb = visibleCbs[i];
                        const k = itemCb.dataset.tfKey;
                        itemCb.checked = targetChecked;
                        if (k) {
                          if (targetChecked) selectedKeys.add(k);
                          else selectedKeys.delete(k);
                        }
                      }
                    }
                  } else {
                    if (targetChecked) selectedKeys.add(keyToToggle);
                    else selectedKeys.delete(keyToToggle);
                  }
                  lastShiftClickedKey = keyToToggle;
                  renderToolbar();
                }
              }
            });
            checkboxWrap = el('label', { className: 'tf-bulk-check-wrap' }, cb);
            renderer.prepend(checkboxWrap);
          } else {
            const cb = checkboxWrap.querySelector('input');
            if (cb) {
              cb.checked = selectedKeys.has(canonicalKey);
              cb.dataset.tfKey = canonicalKey;
            }
          }
        } else if (checkboxWrap) {
          checkboxWrap.remove();
        }

        // Folder assignment button on channel card
        const buttonsHost = renderer.querySelector('#buttons, #info-section') || renderer;
        let btn = renderer.querySelector('.tf-channel-row-btn');
        if (!btn) {
          btn = el('button', { type: 'button', className: 'tf-channel-row-btn' });
          buttonsHost.prepend(btn);
        }

        btn._tfState = state;
        btn._tfChannel = ch;

        const folderSig = folderIds
          .map((id) => {
            const f = folderMap.get(id);
            return f ? `${f.id}|${f.name}|${f.color}` : id;
          })
          .join(',');
        const sig = `${canonicalKey}:${folderSig}:${lang}`;
        if (btn.dataset.tfSig !== sig) {
          btn.dataset.tfSig = sig;
          btn.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            openFolderPicker({
              anchorEl: btn,
              channel: extractChannelFromRenderer(renderer) || btn._tfChannel,
              state: btn._tfState,
              onStateChange
            });
          };

          clearEl(btn);
          if (folderIds.length > 0) {
            btn.classList.add('tf-has-folder');
            const first = folderMap.get(folderIds[0]);
            btn.appendChild(el('span', { className: 'tf-dot', style: { backgroundColor: first ? first.color : '#3ea6ff' } }));
            const label =
              folderIds.length === 1
                ? (first ? first.name : t(lang, 'inFolders'))
                : `${first ? first.name : ''} +${folderIds.length - 1}`;
            btn.appendChild(el('span', { text: label }));
          } else {
            btn.classList.remove('tf-has-folder');
            btn.appendChild(svgIcon(ICONS.folder, 14));
            btn.appendChild(el('span', { text: t(lang, 'addToFolder') }));
          }
        }
      }
    }

    function renderToolbar() {
      clearEl(toolbar);

      const searchInput = el('input', {
        type: 'text',
        className: 'tf-input tf-channels-search',
        placeholder: t(lang, 'searchChannels'),
        value: localSearch,
        on: {
          input: (e) => {
            localSearch = e.target.value;
            updateCardsVisibilityAndControls();
          }
        }
      });

      const bulkBtn = el('button', {
        type: 'button',
        className: bulkMode ? 'tf-btn-primary tf-btn-sm' : 'tf-btn-secondary tf-btn-sm',
        text: bulkMode ? t(lang, 'exitSelectMode') : t(lang, 'selectMode'),
        on: {
          click: () => {
            bulkMode = !bulkMode;
            if (!bulkMode) selectedKeys.clear();
            renderToolbar();
            updateCardsVisibilityAndControls();
          }
        }
      });

      const managerBtn = el('button', {
        type: 'button',
        className: 'tf-btn-secondary tf-btn-sm',
        text: t(lang, 'openManager'),
        on: { click: () => Storage.openManager() }
      });

      const topRow = el('div', { className: 'tf-channels-top-row' }, [
        el('div', { className: 'tf-channels-brand' }, [
          svgIcon(ICONS.folder, 18),
          el('span', { text: t(lang, 'appName') })
        ]),
        searchInput,
        bulkBtn,
        managerBtn
      ]);
      toolbar.appendChild(topRow);

      // Filter chips
      const chipsRow = el('div', { className: 'tf-chips-row' });
      function addChip(label, filterVal, color, icon) {
        const active = (localFilterId || null) === (filterVal || null);
        chipsRow.appendChild(
          el(
            'button',
            {
              type: 'button',
              className: 'tf-chip' + (active ? ' tf-chip-active' : ''),
              on: {
                click: () => {
                  localFilterId = filterVal;
                  renderToolbar();
                  updateCardsVisibilityAndControls();
                }
              }
            },
            [
              color ? el('span', { className: 'tf-dot', style: { backgroundColor: color } }) : null,
              icon ? el('span', { className: 'tf-folder-emoji', text: icon }) : null,
              el('span', { text: label })
            ]
          )
        );
      }
      addChip(t(lang, 'all'), null);
      addChip(t(lang, 'unsorted'), '__unsorted__');
      for (const f of state.folders) {
        addChip(`${f.name} (${(state.folderChannels[f.id] || []).length})`, f.id, f.color, f.icon);
      }
      toolbar.appendChild(chipsRow);

      // Bulk actions bar
      if (bulkMode) {
        const folderSelect = el('select', {
          className: 'tf-select'
        });
        folderSelect.appendChild(el('option', { value: '', text: t(lang, 'chooseFolder') }));
        for (const f of state.folders) {
          const opt = el('option', { value: f.id, text: `${f.icon || '📁'} ${f.name}` });
          if (f.id === selectedTargetFolderId) opt.selected = true;
          folderSelect.appendChild(opt);
        }

        const selectAllBtn = el('button', {
          type: 'button',
          className: 'tf-btn-secondary tf-btn-sm',
          text: t(lang, 'selectAllVisible'),
          on: {
            click: () => {
              const visibleRenderers = browseEl.querySelectorAll('ytd-channel-renderer:not(.tf-feed-hidden)');
              for (const r of visibleRenderers) {
                const ch = extractChannelFromRenderer(r);
                if (!ch) continue;
                const key = lookup.matchCandidate(ch) || ch.key;
                selectedKeys.add(key);
              }
              renderToolbar();
              updateCardsVisibilityAndControls();
            }
          }
        });

        const clearBtn = el('button', {
          type: 'button',
          className: 'tf-btn-secondary tf-btn-sm',
          text: t(lang, 'clearSelection'),
          on: {
            click: () => {
              selectedKeys.clear();
              renderToolbar();
              updateCardsVisibilityAndControls();
            }
          }
        });

        const moveBtn = el('button', {
          type: 'button',
          className: 'tf-btn-primary tf-btn-sm',
          disabled: selectedKeys.size === 0 || !selectedTargetFolderId,
          text: t(lang, 'moveSelected', { count: selectedKeys.size }),
          on: {
            click: async () => {
              if (selectedKeys.size === 0 || !selectedTargetFolderId) return;
              const items = Array.from(selectedKeys);
              selectedKeys.clear();
              const next = await Storage.bulkMoveChannels(items, selectedTargetFolderId);
              if (typeof onStateChange === 'function') onStateChange(next);
            }
          }
        });

        folderSelect.addEventListener('change', (e) => {
          selectedTargetFolderId = e.target.value;
          moveBtn.disabled = selectedKeys.size === 0 || !selectedTargetFolderId;
        });

        const removeBtn = el('button', {
          type: 'button',
          className: 'tf-btn-secondary tf-btn-sm',
          disabled: selectedKeys.size === 0,
          text: t(lang, 'removeFromAllFolders'),
          on: {
            click: async () => {
              if (selectedKeys.size === 0) return;
              const items = Array.from(selectedKeys);
              selectedKeys.clear();
              const next = await Storage.bulkMoveChannels(items, null);
              if (typeof onStateChange === 'function') onStateChange(next);
            }
          }
        });

        toolbar.appendChild(
          el('div', { className: 'tf-bulk-bar' }, [
            el('span', { className: 'tf-bulk-count', text: t(lang, 'selectedCount', { count: selectedKeys.size }) }),
            selectAllBtn,
            clearBtn,
            folderSelect,
            moveBtn,
            removeBtn
          ])
        );
      }
    }

    const toolbarSig = JSON.stringify({
      lang,
      bulkMode,
      selectedCount: selectedKeys.size,
      localFilterId,
      folders: state.folders.map((f) => [f.id, f.name, f.color, (state.folderChannels[f.id] || []).length])
    });

    if (toolbar.dataset.tfSig !== toolbarSig) {
      toolbar.dataset.tfSig = toolbarSig;
      renderToolbar();
    }

    updateCardsVisibilityAndControls();
  }

  return {
    isChannelsPage,
    collectChannelsPageItems,
    renderChannelsPage
  };
});
