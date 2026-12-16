(function (root, factory) {
  const api = factory(root);
  root.TubeFolders = root.TubeFolders || {};
  Object.assign(root.TubeFolders, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  let showInlineCreate = false;

  function findSubscriptionsSection() {
    const sections = document.querySelectorAll('ytd-guide-renderer #sections ytd-guide-section-renderer');
    for (const section of sections) {
      if (section.querySelector('a#endpoint[href="/feed/channels"]')) {
        return section;
      }
    }
    for (const section of sections) {
      const headerLink = section.querySelector('#header-entry a[href="/feed/subscriptions"]');
      if (headerLink) return section;
    }
    for (const section of sections) {
      const entries = section.querySelectorAll('#items > ytd-guide-entry-renderer a#endpoint');
      let channelLinkCount = 0;
      let hasExploreLinks = false;
      for (const a of entries) {
        const href = a.getAttribute('href') || '';
        if (/^\/(premium|gaming|podcasts|feed\/storefront|feed\/trending)/.test(href)) {
          hasExploreLinks = true;
          break;
        }
        if (/^\/(@|channel\/UC|c\/|user\/)/.test(href)) {
          channelLinkCount++;
        }
      }
      if (!hasExploreLinks && channelLinkCount >= 2) {
        return section;
      }
    }
    return null;
  }

  function extractChannelFromGuideEntry(entry) {
    if (!entry) return null;
    if (entry.id === 'expander-item' || entry.id === 'collapser-item') return null;
    const anchor = entry.querySelector('a#endpoint');
    if (!anchor) return null;
    const href = anchor.getAttribute('href') || '';
    if (!href || href.startsWith('/feed/') || href.startsWith('/playlist')) return null;

    const { parseChannelIdentifier } = root.TubeFolders;
    const parsed = parseChannelIdentifier(href);
    if (!parsed) return null;

    const titleEl = entry.querySelector('yt-formatted-string.title, .title');
    const title = titleEl ? titleEl.textContent.trim() : anchor.getAttribute('title') || parsed.handle || parsed.channelId;
    const img = entry.querySelector('img#img, yt-img-shadow img');
    const avatar = root.TubeFolders.getYouTubeAvatarSrc(img);

    return {
      key: parsed.key,
      channelId: parsed.channelId,
      handle: parsed.handle,
      customPath: parsed.customPath,
      url: 'https://www.youtube.com' + href,
      title,
      avatar,
      subscribed: true
    };
  }

  function collectSidebarChannels(section) {
    if (!section) return [];
    const entries = section.querySelectorAll(
      '#items > ytd-guide-entry-renderer, #items ytd-guide-collapsible-entry-renderer #expanded ytd-guide-entry-renderer'
    );
    const list = [];
    for (const entry of entries) {
      const ch = extractChannelFromGuideEntry(entry);
      if (ch) list.push(ch);
    }
    return list;
  }

  function enhanceGuideEntries(section, state, onStateChange) {
    const TF = root.TubeFolders;
    const { el, svgIcon, ICONS, getLang, t, buildChannelMatchLookup, openFolderPicker } = TF;
    const lang = getLang(state.settings);
    const lookup = buildChannelMatchLookup(state);
    const folderMap = new Map(state.folders.map((f) => [f.id, f]));

    const entries = section.querySelectorAll(
      '#items > ytd-guide-entry-renderer, #items ytd-guide-collapsible-entry-renderer #expanded ytd-guide-entry-renderer'
    );

    for (const entry of entries) {
      const ch = extractChannelFromGuideEntry(entry);
      if (!ch) continue;

      const folderIds = lookup.getFolderIdsForCandidate(ch);
      const shouldHide = Boolean(state.settings.hideFolderedInSidebar && folderIds.length > 0);
      entry.classList.toggle('tf-hidden-by-folder', shouldHide);

      // Drag support
      if (!entry.dataset.tfDragBound) {
        entry.dataset.tfDragBound = '1';
        entry.setAttribute('draggable', 'true');
        entry.addEventListener('dragstart', (e) => {
          const latestCh = extractChannelFromGuideEntry(entry) || ch;
          TF.setDraggedChannel(latestCh);
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', latestCh.key);
            e.dataTransfer.setData('application/x-tubefolders-channel', JSON.stringify(latestCh));
          }
          entry.classList.add('tf-dragging');
        });
        entry.addEventListener('dragend', () => {
          TF.clearDraggedChannel();
          entry.classList.remove('tf-dragging');
        });
      }

      const paperItem = entry.querySelector('tp-yt-paper-item, yt-icon-button, a#endpoint');
      if (!paperItem) continue;

      entry.classList.add('tf-guide-entry-enhanced');

      let controls = entry.querySelector(':scope > .tf-sidebar-entry-controls');
      if (!controls) {
        controls = el('div', { className: 'tf-sidebar-entry-controls' });
        entry.appendChild(controls);
      }

      controls._tfState = state;

      // Refresh dots, labels, and picker trigger when membership, folder styles, or language change
      const folderSig = folderIds
        .map((id) => {
          const f = folderMap.get(id);
          return f ? `${f.id}|${f.name}|${f.color}` : id;
        })
        .join(',');
      const sig = `${ch.key}:${folderSig}:${lang}`;
      if (controls.dataset.tfSig !== sig) {
        controls.dataset.tfSig = sig;
        TF.clearEl(controls);

        for (const fid of folderIds.slice(0, 3)) {
          const f = folderMap.get(fid);
          if (f) {
            controls.appendChild(
              el('span', {
                className: 'tf-mini-dot',
                title: f.name,
                style: { backgroundColor: f.color }
              })
            );
          }
        }

        const btn = el(
          'button',
          {
            type: 'button',
            className: 'tf-sidebar-assign-btn',
            title: t(lang, 'moveToFolder'),
            on: {
              click: (e) => {
                e.preventDefault();
                e.stopPropagation();
                openFolderPicker({
                  anchorEl: btn,
                  channel: extractChannelFromGuideEntry(entry) || ch,
                  state: controls._tfState,
                  onStateChange
                });
              }
            }
          },
          svgIcon(folderIds.length > 0 ? ICONS.folder : ICONS.plus, 14)
        );
        controls.appendChild(btn);
      }
    }
  }

  function renderSidebarFolders(state, options) {
    const TF = root.TubeFolders;
    const {
      el,
      clearEl,
      svgIcon,
      ICONS,
      getLang,
      t,
      FOLDER_COLORS,
      FOLDER_ICONS,
      normalizeFolderColor,
      Storage,
      navigateYouTube,
      openFolderPicker,
      getOrderedFolderTree
    } = TF;

    const section = findSubscriptionsSection();
    if (!section) return;

    const onStateChange = options && options.onStateChange;
    const existingRoot = section.querySelector('#tf-sidebar-root');

    if (!state.settings.showSidebarFolders) {
      if (existingRoot) existingRoot.remove();
      enhanceGuideEntries(section, state, onStateChange);
      return;
    }

    let container = existingRoot;
    if (!container) {
      container = el('div', { id: 'tf-sidebar-root', className: 'tf-sidebar-root' });
      const itemsContainer = section.querySelector('#items');
      if (itemsContainer && itemsContainer.parentNode) {
        itemsContainer.parentNode.insertBefore(container, itemsContainer);
      } else {
        section.appendChild(container);
      }
    }

    const lang = getLang(state.settings);
    clearEl(container);

    // Header row
    const addBtn = el(
      'button',
      {
        type: 'button',
        className: 'tf-icon-btn',
        title: t(lang, 'createFolder'),
        on: {
          click: () => {
            showInlineCreate = !showInlineCreate;
            renderSidebarFolders(state, options);
          }
        }
      },
      svgIcon(ICONS.plus, 16)
    );

    const syncBtn = el(
      'button',
      {
        type: 'button',
        className: 'tf-icon-btn',
        title: t(lang, 'syncSubscriptions'),
        on: {
          click: async () => {
            syncBtn.classList.add('tf-spin');
            syncBtn.disabled = true;
            try {
              const res = await Storage.syncSubscriptions();
              if (res && res.state && typeof onStateChange === 'function') {
                onStateChange(res.state);
              }
            } finally {
              syncBtn.classList.remove('tf-spin');
              syncBtn.disabled = false;
            }
          }
        }
      },
      svgIcon(ICONS.sync, 15)
    );

    const managerBtn = el(
      'button',
      {
        type: 'button',
        className: 'tf-icon-btn',
        title: t(lang, 'openManager'),
        on: {
          click: () => Storage.openManager()
        }
      },
      svgIcon(ICONS.settings, 15)
    );

    const header = el('div', { className: 'tf-sidebar-header' }, [
      el('div', { className: 'tf-sidebar-title' }, [
        svgIcon(ICONS.folder, 16),
        el('span', { text: t(lang, 'folders') })
      ]),
      el('div', { className: 'tf-sidebar-actions' }, [addBtn, syncBtn, managerBtn])
    ]);
    container.appendChild(header);

    // Inline create form
    if (showInlineCreate) {
      let chosenColor = FOLDER_COLORS[state.folders.length % FOLDER_COLORS.length];
      let chosenIcon = FOLDER_ICONS[0];
      let emojiOpen = false;
      const nameInput = el('input', {
        type: 'text',
        className: 'tf-input',
        style: { flex: '1', minWidth: '0' },
        placeholder: t(lang, 'folderNamePlaceholder')
      });

      const emojiBtn = el('button', {
        type: 'button',
        className: 'tf-emoji-btn',
        title: t(lang, 'iconLabel'),
        text: chosenIcon,
        on: {
          click: () => {
            emojiOpen = !emojiOpen;
            emojiWrap.style.display = emojiOpen ? 'block' : 'none';
          }
        }
      });

      const emojiWrap = el(
        'div',
        { className: 'tf-emoji-popover', style: { display: 'none' } },
        el(
          'div',
          { className: 'tf-emoji-grid' },
          FOLDER_ICONS.slice(0, 24).map((ic) =>
            el('button', {
              type: 'button',
              className: 'tf-emoji-choice' + (ic === chosenIcon ? ' tf-selected' : ''),
              text: ic,
              on: {
                click: () => {
                  chosenIcon = ic;
                  emojiBtn.textContent = ic;
                  emojiOpen = false;
                  emojiWrap.style.display = 'none';
                }
              }
            })
          )
        )
      );

      const swatches = el(
        'div',
        { className: 'tf-swatches' },
        [
          ...FOLDER_COLORS.map((c) =>
            el('button', {
              type: 'button',
              className: 'tf-swatch' + (c === chosenColor ? ' tf-selected' : ''),
              style: { backgroundColor: c },
              on: {
                click: () => {
                  chosenColor = c;
                  swatches.querySelectorAll('.tf-swatch').forEach((node) => {
                    const bg = node.style.backgroundColor;
                    node.classList.toggle('tf-selected', Boolean(bg) && node.dataset.tfColor === c);
                  });
                }
              },
              dataset: { tfColor: c }
            })
          ),
          el(
            'label',
            { className: 'tf-swatch tf-swatch-custom', title: t(lang, 'customColor') },
            el('input', {
              type: 'color',
              className: 'tf-swatch-color-input',
              value: chosenColor,
              on: {
                change: (e) => {
                  chosenColor = normalizeFolderColor(e.target.value, chosenColor);
                }
              }
            })
          )
        ]
      );

      async function submitCreate() {
        const name = nameInput.value.trim();
        if (!name) {
          nameInput.focus();
          return;
        }
        showInlineCreate = false;
        const next = await Storage.createFolder({ name, color: chosenColor, icon: chosenIcon });
        if (typeof onStateChange === 'function') onStateChange(next);
      }

      nameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitCreate();
        } else if (e.key === 'Escape') {
          showInlineCreate = false;
          renderSidebarFolders(state, options);
        }
      });

      const form = el('div', { className: 'tf-sidebar-create-box' }, [
        el('div', { className: 'tf-picker-create-row' }, [emojiBtn, nameInput]),
        emojiWrap,
        swatches,
        el('div', { className: 'tf-sidebar-create-btns' }, [
          el('button', {
            type: 'button',
            className: 'tf-btn-secondary tf-btn-sm',
            text: t(lang, 'cancel'),
            on: {
              click: () => {
                showInlineCreate = false;
                renderSidebarFolders(state, options);
              }
            }
          }),
          el('button', {
            type: 'button',
            className: 'tf-btn-primary tf-btn-sm',
            text: t(lang, 'create'),
            on: { click: submitCreate }
          })
        ])
      ]);
      container.appendChild(form);
      setTimeout(() => nameInput.focus(), 10);
    }

    // Folder tree
    if (state.folders.length === 0) {
      container.appendChild(
        el('div', {
          className: 'tf-sidebar-empty',
          text: t(lang, 'noFoldersYet')
        })
      );
    } else {
      const listEl = el('div', { className: 'tf-sidebar-folders' });
      const folderTree = getOrderedFolderTree(state);

      for (const { folder, depth } of folderTree) {
        const channelKeys = state.folderChannels[folder.id] || [];
        const isActiveFilter = state.settings.activeFilterFolderId === folder.id;

        const folderGroup = el('div', {
          className: 'tf-sidebar-folder-group',
          style: depth > 0 ? { paddingLeft: depth * 12 + 'px' } : null
        });

        const filterBtn = el(
          'button',
          {
            type: 'button',
            className: 'tf-icon-btn tf-folder-filter-btn' + (isActiveFilter ? ' tf-active' : ''),
            title: t(lang, 'filterByFolder'),
            on: {
              click: async (e) => {
                e.stopPropagation();
                try {
                  sessionStorage.setItem('tfKeepFilterUntil', String(Date.now() + 12000));
                } catch {
                  // Ignore storage restrictions
                }
                const next = await Storage.updateSettings({ activeFilterFolderId: folder.id });
                if (typeof onStateChange === 'function') onStateChange(next);
                if (!window.location.pathname.startsWith('/feed/subscriptions')) {
                  navigateYouTube('/feed/subscriptions');
                }
              }
            }
          },
          svgIcon(ICONS.filter, 14)
        );

        const row = el(
          'div',
          {
            className: 'tf-sidebar-folder-row' + (isActiveFilter ? ' tf-active-filter' : ''),
            on: {
              click: async () => {
                const next = await Storage.updateFolder(folder.id, { collapsed: !folder.collapsed });
                if (typeof onStateChange === 'function') onStateChange(next);
              },
              dragover: (e) => {
                if (TF.getDraggedChannel(e.dataTransfer)) {
                  e.preventDefault();
                  row.classList.add('tf-drop-target');
                }
              },
              dragleave: () => {
                row.classList.remove('tf-drop-target');
              },
              drop: async (e) => {
                e.preventDefault();
                row.classList.remove('tf-drop-target');
                const payload = TF.getDraggedChannel(e.dataTransfer);
                TF.clearDraggedChannel();
                if (!payload) return;
                const next = await Storage.moveChannel(payload, folder.id);
                if (typeof onStateChange === 'function') onStateChange(next);
              }
            }
          },
          [
            el(
              'span',
              { className: 'tf-chevron' },
              svgIcon(folder.collapsed ? ICONS.chevronRight : ICONS.chevronDown, 14)
            ),
            el('span', { className: 'tf-dot', style: { backgroundColor: folder.color } }),
            el('span', { className: 'tf-folder-emoji', text: folder.icon || '📁' }),
            el('span', { className: 'tf-folder-name', text: folder.name }),
            el('span', { className: 'tf-count-pill', text: String(channelKeys.length) }),
            filterBtn
          ]
        );

        folderGroup.appendChild(row);

        if (!folder.collapsed) {
          const childrenBox = el('div', { className: 'tf-sidebar-folder-children' });
          if (channelKeys.length === 0) {
            childrenBox.appendChild(
              el('div', { className: 'tf-sidebar-folder-empty', text: t(lang, 'emptyFolder') })
            );
          } else {
            const folderChannelsList = channelKeys
              .map((k) => state.channels[k])
              .filter(Boolean)
              .sort((a, b) => (a.title || '').localeCompare(b.title || ''));

            for (const ch of folderChannelsList) {
              const href = ch.handle ? '/' + ch.handle : ch.channelId ? '/channel/' + ch.channelId : ch.url;
              const avatarNode = ch.avatar
                ? el('img', { className: 'tf-channel-mini-avatar', src: ch.avatar, alt: '' })
                : el('span', {
                    className: 'tf-channel-mini-avatar tf-avatar-fallback',
                    text: (ch.title || '?').slice(0, 1).toUpperCase()
                  });

              const moveBtn = el(
                'button',
                {
                  type: 'button',
                  className: 'tf-mini-action',
                  title: t(lang, 'moveToFolder'),
                  on: {
                    click: (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      openFolderPicker({
                        anchorEl: moveBtn,
                        channel: ch,
                        state,
                        onStateChange
                      });
                    }
                  }
                },
                svgIcon(ICONS.folder, 12)
              );

              const removeBtn = el(
                'button',
                {
                  type: 'button',
                  className: 'tf-mini-action tf-mini-remove',
                  title: t(lang, 'removeFromFolder'),
                  on: {
                    click: async (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const next = await Storage.removeChannelFromFolder(ch.key, folder.id);
                      if (typeof onStateChange === 'function') onStateChange(next);
                    }
                  }
                },
                svgIcon(ICONS.close, 12)
              );

              const channelRow = el(
                'div',
                {
                  className: 'tf-sidebar-channel-item',
                  draggable: true,
                  on: {
                    dragstart: (e) => {
                      TF.setDraggedChannel(ch);
                      if (e.dataTransfer) {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', ch.key);
                        e.dataTransfer.setData('application/x-tubefolders-channel', JSON.stringify(ch));
                      }
                    },
                    dragend: () => {
                      TF.clearDraggedChannel();
                    }
                  }
                },
                [
                  el('a', { className: 'tf-sidebar-channel-link', href: href }, [
                    avatarNode,
                    el('span', { className: 'tf-sidebar-channel-title', text: ch.title || ch.handle || ch.key })
                  ]),
                  el('span', { className: 'tf-sidebar-channel-actions' }, [moveBtn, removeBtn])
                ]
              );
              childrenBox.appendChild(channelRow);
            }
          }
          folderGroup.appendChild(childrenBox);
        }

        listEl.appendChild(folderGroup);
      }
      container.appendChild(listEl);
    }

    enhanceGuideEntries(section, state, onStateChange);
  }

  return {
    findSubscriptionsSection,
    collectSidebarChannels,
    renderSidebarFolders
  };
});
