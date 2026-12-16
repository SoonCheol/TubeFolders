(function (root, factory) {
  const api = factory(root);
  root.TubeFolders = root.TubeFolders || {};
  Object.assign(root.TubeFolders, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  let activePickerEl = null;
  let activeOutsideHandler = null;
  let activeKeyHandler = null;
  let activeContext = null;

  function closeFolderPicker() {
    if (activePickerEl && activePickerEl.parentNode) {
      activePickerEl.parentNode.removeChild(activePickerEl);
    }
    activePickerEl = null;
    activeContext = null;
    if (activeOutsideHandler) {
      document.removeEventListener('mousedown', activeOutsideHandler, true);
      activeOutsideHandler = null;
    }
    if (activeKeyHandler) {
      document.removeEventListener('keydown', activeKeyHandler, true);
      activeKeyHandler = null;
    }
  }

  function positionPicker(picker, anchorEl) {
    const rect = anchorEl.getBoundingClientRect();
    const margin = 8;
    const width = 276;
    const estHeight = Math.min(420, picker.offsetHeight || 340);

    let left = rect.left;
    if (left + width > window.innerWidth - margin) {
      left = Math.max(margin, rect.right - width);
    }
    if (left < margin) left = margin;

    let top = rect.bottom + 6;
    if (top + estHeight > window.innerHeight - margin) {
      top = Math.max(margin, rect.top - estHeight - 6);
    }

    picker.style.left = Math.round(left) + 'px';
    picker.style.top = Math.round(top) + 'px';
  }

  function openFolderPicker(options) {
    const {
      anchorEl,
      channel,
      state,
      onStateChange
    } = options;

    if (!anchorEl || !channel) return;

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
      getChannelFolderIds,
      getOrderedFolderTree,
      resolveChannelKey,
      Storage
    } = TF;

    // Toggle off if clicking the same anchor again
    if (activePickerEl && activeContext && activeContext.anchorEl === anchorEl) {
      closeFolderPicker();
      return;
    }

    closeFolderPicker();

    let currentState = state;
    let searchQuery = '';
    let selectedColor = FOLDER_COLORS[currentState.folders.length % FOLDER_COLORS.length];
    let selectedIcon = FOLDER_ICONS[0];
    let emojiPickerOpen = false;

    const picker = el('div', {
      id: 'tf-folder-picker',
      className: 'tf-picker',
      on: {
        click: (e) => e.stopPropagation()
      }
    });

    activePickerEl = picker;
    activeContext = { anchorEl, channel };

    function render() {
      clearEl(picker);
      const lang = getLang(currentState.settings);
      const assignedIds = new Set(getChannelFolderIds(currentState, channel));

      // Header with channel info
      const avatarNode = channel.avatar
        ? el('img', { className: 'tf-picker-avatar', src: channel.avatar, alt: '' })
        : el('div', {
            className: 'tf-picker-avatar tf-picker-avatar-fallback',
            text: (channel.title || '?').slice(0, 1).toUpperCase()
          });

      const closeBtn = el(
        'button',
        {
          type: 'button',
          className: 'tf-icon-btn',
          title: t(lang, 'cancel'),
          on: { click: closeFolderPicker }
        },
        svgIcon(ICONS.close, 16)
      );

      const header = el('div', { className: 'tf-picker-header' }, [
        avatarNode,
        el('div', { className: 'tf-picker-title-wrap' }, [
          el('div', { className: 'tf-picker-channel-name', text: channel.title || channel.handle || channel.channelId }),
          el('div', {
            className: 'tf-picker-subtitle',
            text: currentState.settings.multiFolderMode ? t(lang, 'inFolders') : t(lang, 'moveToFolder')
          })
        ]),
        closeBtn
      ]);
      picker.appendChild(header);

      // Search input when there are many folders
      if (currentState.folders.length >= 6) {
        const searchInput = el('input', {
          type: 'text',
          className: 'tf-input tf-picker-search',
          placeholder: t(lang, 'searchFolders'),
          value: searchQuery,
          on: {
            input: (e) => {
              searchQuery = e.target.value;
              renderFolderList();
            }
          }
        });
        picker.appendChild(searchInput);
      }

      const listContainer = el('div', { className: 'tf-picker-list' });
      picker.appendChild(listContainer);

      function renderFolderList() {
        clearEl(listContainer);
        const q = searchQuery.trim().toLowerCase();
        const tree = getOrderedFolderTree(currentState).filter(
          (item) => !q || item.folder.name.toLowerCase().includes(q)
        );

        if (tree.length === 0) {
          listContainer.appendChild(
            el('div', {
              className: 'tf-picker-empty',
              text: t(lang, 'noFoldersYet')
            })
          );
          return;
        }

        for (const { folder, depth } of tree) {
          const isActive = assignedIds.has(folder.id);
          const count = (currentState.folderChannels[folder.id] || []).length;
          const row = el(
            'button',
            {
              type: 'button',
              className: 'tf-picker-row' + (isActive ? ' tf-active' : ''),
              style: depth > 0 && !q ? { paddingLeft: 8 + depth * 14 + 'px' } : null,
              on: {
                click: async () => {
                  try {
                    const nextState = await Storage.toggleChannelFolder(channel, folder.id);
                    currentState = nextState;
                    if (typeof onStateChange === 'function') onStateChange(nextState);
                    if (!currentState.settings.multiFolderMode) {
                      closeFolderPicker();
                    } else {
                      render();
                    }
                  } catch {
                    closeFolderPicker();
                  }
                }
              }
            },
            [
              depth > 0 && !q ? el('span', { className: 'tf-tree-branch', text: '└' }) : null,
              el('span', { className: 'tf-dot', style: { backgroundColor: folder.color } }),
              el('span', { className: 'tf-folder-emoji', text: folder.icon || '📁' }),
              el('span', { className: 'tf-picker-row-name', text: folder.name }),
              el('span', { className: 'tf-count-pill', text: String(count) }),
              el('span', { className: 'tf-picker-check' }, isActive ? svgIcon(ICONS.check, 15) : null)
            ]
          );
          listContainer.appendChild(row);
        }
      }

      renderFolderList();

      // Mute & Note controls
      const resolvedKey = resolveChannelKey(currentState, channel);
      const storedChannel = resolvedKey ? currentState.channels[resolvedKey] : null;
      const isMuted = Boolean(storedChannel && storedChannel.muted);
      const existingNote = storedChannel && typeof storedChannel.note === 'string' ? storedChannel.note : '';

      const noteInput = el('input', {
        type: 'text',
        className: 'tf-input tf-picker-note-input',
        placeholder: t(lang, 'channelNotePlaceholder'),
        value: existingNote,
        on: {
          keydown: async (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              const nextState = await Storage.setChannelMeta(channel, { note: noteInput.value });
              currentState = nextState;
              if (typeof onStateChange === 'function') onStateChange(nextState);
              noteInput.blur();
            }
          },
          blur: async () => {
            if (noteInput.value.trim() !== existingNote.trim()) {
              const nextState = await Storage.setChannelMeta(channel, { note: noteInput.value });
              currentState = nextState;
              if (typeof onStateChange === 'function') onStateChange(nextState);
            }
          }
        }
      });

      const muteBtn = el('button', {
        type: 'button',
        className: 'tf-picker-mute-btn' + (isMuted ? ' tf-muted-active' : ''),
        text: (isMuted ? '🔊 ' + t(lang, 'unmuteChannel') : '🔇 ' + t(lang, 'muteChannel')),
        on: {
          click: async () => {
            const nextState = await Storage.setChannelMeta(channel, { muted: !isMuted });
            currentState = nextState;
            if (typeof onStateChange === 'function') onStateChange(nextState);
            render();
          }
        }
      });

      picker.appendChild(
        el('div', { className: 'tf-picker-meta-box' }, [noteInput, muteBtn])
      );

      if (assignedIds.size > 0) {
        const removeBtn = el(
          'button',
          {
            type: 'button',
            className: 'tf-picker-remove-btn',
            on: {
              click: async () => {
                try {
                  const nextState = await Storage.removeChannelFromFolder(channel, null);
                  currentState = nextState;
                  if (typeof onStateChange === 'function') onStateChange(nextState);
                } finally {
                  closeFolderPicker();
                }
              }
            }
          },
          t(lang, currentState.settings.multiFolderMode ? 'removeFromAllFolders' : 'removeFromFolder')
        );
        picker.appendChild(removeBtn);
      }

      // Inline create folder footer
      const nameInput = el('input', {
        type: 'text',
        className: 'tf-input tf-picker-new-input',
        placeholder: t(lang, 'folderNamePlaceholder')
      });

      const normColor = normalizeFolderColor(selectedColor, FOLDER_COLORS[0]);
      const isPresetColor = FOLDER_COLORS.some((c) => c.toLowerCase() === normColor);

      const emojiBtn = el('button', {
        type: 'button',
        className: 'tf-emoji-btn',
        title: t(lang, 'iconLabel'),
        text: selectedIcon,
        on: {
          click: () => {
            emojiPickerOpen = !emojiPickerOpen;
            render();
          }
        }
      });

      const emojiPopover = emojiPickerOpen
        ? el('div', { className: 'tf-emoji-popover' }, [
            el(
              'div',
              { className: 'tf-emoji-grid' },
              FOLDER_ICONS.slice(0, 24).map((ic) =>
                el('button', {
                  type: 'button',
                  className: 'tf-emoji-choice' + (ic === selectedIcon ? ' tf-selected' : ''),
                  text: ic,
                  on: {
                    click: () => {
                      selectedIcon = ic;
                      emojiPickerOpen = false;
                      render();
                    }
                  }
                })
              )
            )
          ])
        : null;

      const swatchNodes = FOLDER_COLORS.map((c) =>
        el('button', {
          type: 'button',
          className: 'tf-swatch' + (c.toLowerCase() === normColor ? ' tf-selected' : ''),
          style: { backgroundColor: c },
          on: {
            click: () => {
              selectedColor = c;
              render();
            }
          }
        })
      );

      swatchNodes.push(
        el(
          'label',
          {
            className: 'tf-swatch tf-swatch-custom' + (!isPresetColor ? ' tf-selected' : ''),
            title: t(lang, 'customColor'),
            style: !isPresetColor ? { background: normColor } : undefined
          },
          el('input', {
            type: 'color',
            className: 'tf-swatch-color-input',
            value: normColor,
            on: {
              change: (e) => {
                selectedColor = normalizeFolderColor(e.target.value, normColor);
                render();
              }
            }
          })
        )
      );

      const swatches = el('div', { className: 'tf-swatches' }, swatchNodes);

      async function handleCreate() {
        const name = nameInput.value.trim();
        if (!name) {
          nameInput.focus();
          return;
        }
        try {
          await Storage.createFolder({ name, color: selectedColor, icon: selectedIcon });
          const afterGet = await Storage.getState();
          const created = afterGet.folders[afterGet.folders.length - 1];
          if (created) {
            const nextState = await Storage.moveChannel(channel, created.id);
            currentState = nextState;
            if (typeof onStateChange === 'function') onStateChange(nextState);
          }
          closeFolderPicker();
        } catch {
          closeFolderPicker();
        }
      }

      nameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleCreate();
        }
      });

      const createForm = el('div', { className: 'tf-picker-create' }, [
        el('div', { className: 'tf-picker-create-row' }, [
          emojiBtn,
          nameInput,
          el('button', {
            type: 'button',
            className: 'tf-btn-primary tf-btn-sm',
            text: t(lang, 'create'),
            on: { click: handleCreate }
          })
        ]),
        emojiPopover,
        swatches
      ]);
      picker.appendChild(createForm);
    }

    render();
    document.body.appendChild(picker);
    positionPicker(picker, anchorEl);

    activeOutsideHandler = (e) => {
      if (picker.contains(e.target) || anchorEl.contains(e.target)) return;
      closeFolderPicker();
    };
    activeKeyHandler = (e) => {
      if (e.key === 'Escape') closeFolderPicker();
    };

    document.addEventListener('mousedown', activeOutsideHandler, true);
    document.addEventListener('keydown', activeKeyHandler, true);
  }

  function updateFolderPickerState() {
    // No-op hook; picker closes or updates per action
  }

  return {
    openFolderPicker,
    closeFolderPicker,
    updateFolderPickerState
  };
});
