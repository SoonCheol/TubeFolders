(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.TubeFolders = root.TubeFolders || {};
  Object.assign(root.TubeFolders, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  function el(tag, options, children) {
    const node = document.createElement(tag);
    if (options && typeof options === 'object') {
      for (const [k, v] of Object.entries(options)) {
        if (v === undefined || v === null) continue;
        if (k === 'className') {
          node.className = v;
        } else if (k === 'text') {
          node.textContent = String(v);
        } else if (k === 'dataset' && typeof v === 'object') {
          for (const [dk, dv] of Object.entries(v)) {
            if (dv !== undefined && dv !== null) {
              node.dataset[dk] = String(dv);
            }
          }
        } else if (k === 'style' && typeof v === 'object') {
          Object.assign(node.style, v);
        } else if (k === 'on' && typeof v === 'object') {
          for (const [ev, fn] of Object.entries(v)) {
            if (typeof fn === 'function') {
              node.addEventListener(ev, fn);
            }
          }
        } else if (k === 'checked' || k === 'disabled' || k === 'value' || k === 'draggable') {
          node[k] = v;
        } else {
          node.setAttribute(k, String(v));
        }
      }
    }

    appendChildren(node, children);
    return node;
  }

  function appendChildren(parent, children) {
    if (children === undefined || children === null || children === false) return;
    if (Array.isArray(children)) {
      for (const child of children) {
        appendChildren(parent, child);
      }
      return;
    }
    if (typeof children === 'string' || typeof children === 'number') {
      parent.appendChild(document.createTextNode(String(children)));
    } else if (children instanceof Node) {
      parent.appendChild(children);
    }
  }

  function clearEl(node) {
    if (node) {
      node.replaceChildren();
    }
  }

  function svgIcon(paths, size, viewBox) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    const px = size || 16;
    svg.setAttribute('width', String(px));
    svg.setAttribute('height', String(px));
    svg.setAttribute('viewBox', viewBox || '0 0 24 24');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('aria-hidden', 'true');
    const list = Array.isArray(paths) ? paths : [paths];
    for (const d of list) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
    }
    return svg;
  }

  const ICONS = {
    folder: 'M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z',
    plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
    chevronRight: 'M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z',
    chevronDown: 'M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z',
    filter: 'M10 18h4v-2h-4v2zM3 6v2h18V6H3zm3 7h12v-2H6v2z',
    close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
    check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
    settings: 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z',
    sync: 'M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46C19.54 15.03 20 13.57 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74C4.46 8.97 4 10.43 4 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z'
  };

  function navigateYouTube(path) {
    const targetPath = path.startsWith('/') ? path : '/' + path;
    const escapedPath = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(targetPath) : targetPath.replace(/"/g, '\\"');
    const navLink = document.querySelector(`a#endpoint[href="${escapedPath}"], ytd-guide-entry-renderer a[href="${escapedPath}"]`);
    if (navLink) {
      navLink.click();
      return;
    }
    window.location.assign('https://www.youtube.com' + targetPath);
  }

  function isOwnNode(node) {
    if (!node || node.nodeType !== Node.ELEMENT_NODE) return false;
    if (
      node.id === 'tf-sidebar-root' ||
      node.id === 'tf-feed-bar' ||
      node.id === 'tf-playlist-bar' ||
      node.id === 'tf-channels-toolbar' ||
      node.id === 'tf-folder-picker' ||
      node.id === 'tf-watch-page-badge' ||
      node.id === 'tf-channel-page-badge'
    ) {
      return true;
    }
    if (typeof node.className === 'string' && /\btf-/.test(node.className)) {
      return true;
    }
    return Boolean(
      node.closest &&
        node.closest(
          '#tf-sidebar-root, #tf-feed-bar, #tf-playlist-bar, #tf-channels-toolbar, #tf-folder-picker, #tf-watch-page-badge, #tf-channel-page-badge'
        )
    );
  }

  function getYouTubeAvatarSrc(img) {
    if (!img) return '';
    const src = img.getAttribute('src') || img.src || '';
    if (src && !src.startsWith('data:image/gif')) return src;
    return '';
  }

  function isDarkTheme() {
    return document.documentElement.hasAttribute('dark');
  }

  let currentDraggedChannel = null;

  function setDraggedChannel(channel) {
    currentDraggedChannel = channel || null;
    const sidebarRoot = document.getElementById('tf-sidebar-root');
    if (sidebarRoot) {
      sidebarRoot.classList.toggle('tf-drag-active', Boolean(currentDraggedChannel));
    }
  }

  function getDraggedChannel(dataTransfer) {
    if (currentDraggedChannel) return currentDraggedChannel;
    if (dataTransfer && typeof dataTransfer.getData === 'function') {
      try {
        const raw = dataTransfer.getData('application/x-tubefolders-channel');
        if (raw) return JSON.parse(raw);
      } catch {
        return null;
      }
    }
    return null;
  }

  function clearDraggedChannel() {
    currentDraggedChannel = null;
    const sidebarRoot = document.getElementById('tf-sidebar-root');
    if (sidebarRoot) {
      sidebarRoot.classList.remove('tf-drag-active');
    }
    document.querySelectorAll('.tf-drop-target').forEach((n) => n.classList.remove('tf-drop-target'));
  }

  function extractChannelFromYouTubeElement(elNode) {
    if (!elNode || !elNode.querySelector) return null;
    const { parseChannelIdentifier } = root.TubeFolders;

    const anchor =
      elNode.querySelector('a#main-link, a.channel-link, ytd-channel-name a, #channel-name a, a#avatar-link, yt-decorated-avatar-view-model a') ||
      elNode.querySelector('a[href^="/@"], a[href^="/channel/"], a[href^="/c/"], a[href^="/user/"]');

    if (!anchor) return null;
    const href = anchor.getAttribute('href') || '';
    const parsed = parseChannelIdentifier(href);
    if (!parsed) return null;

    const titleEl = elNode.querySelector(
      '#channel-title yt-formatted-string, ytd-channel-name #text, #channel-name #text, yt-content-metadata-view-model a[href^="/@"], yt-content-metadata-view-model a[href^="/channel/"], yt-content-metadata-view-model a[href^="/c/"], yt-content-metadata-view-model a[href^="/user/"]'
    );
    const title = (titleEl && titleEl.textContent.trim()) || anchor.textContent.trim() || parsed.handle || parsed.channelId;

    const subEl = elNode.querySelector('#subscribers');
    const subText = subEl ? subEl.textContent.trim() : '';
    const handle = parsed.handle || (subText.startsWith('@') && !subText.includes(' ') ? subText.toLowerCase() : null);

    const img = elNode.querySelector('#avatar img, #channel-thumbnail img, yt-decorated-avatar-view-model img, yt-img-shadow img');
    const avatar = getYouTubeAvatarSrc(img);

    return {
      key: parsed.key,
      channelId: parsed.channelId,
      handle,
      customPath: parsed.customPath,
      url: href.startsWith('http') ? href : 'https://www.youtube.com' + href,
      title,
      avatar,
      subscribed: true
    };
  }

  let globalDragInitialized = false;
  function initGlobalChannelDragHandlers() {
    if (globalDragInitialized) return;
    globalDragInitialized = true;

    document.addEventListener('dragstart', (e) => {
      if (currentDraggedChannel) return;
      const target = e.target && e.target.nodeType === Node.ELEMENT_NODE ? e.target : e.target?.parentElement;
      if (!target) return;

      let ch = null;
      const card = target.closest(
        'ytd-channel-renderer, ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer, ytd-compact-video-renderer'
      );
      if (card) {
        ch = extractChannelFromYouTubeElement(card);
      } else {
        const directAnchor = target.closest('a[href^="/@"], a[href^="/channel/"], a[href^="/c/"], a[href^="/user/"]');
        if (directAnchor) {
          const parsed = root.TubeFolders.parseChannelIdentifier(directAnchor.getAttribute('href') || '');
          if (parsed) {
            ch = {
              key: parsed.key,
              channelId: parsed.channelId,
              handle: parsed.handle,
              customPath: parsed.customPath,
              url: parsed.url,
              title: directAnchor.textContent.trim() || parsed.handle || parsed.channelId,
              avatar: '',
              subscribed: true
            };
          }
        }
      }

      if (ch) {
        setDraggedChannel(ch);
        if (e.dataTransfer) {
          try {
            e.dataTransfer.setData('application/x-tubefolders-channel', JSON.stringify(ch));
          } catch {
            // Ignore if dataTransfer is read-only
          }
        }
      }
    });

    document.addEventListener('dragend', () => {
      clearDraggedChannel();
    });
  }

  function extractVideoIdFromUrl(href) {
    if (!href || typeof href !== 'string') return null;
    try {
      const u = href.startsWith('http') ? new URL(href) : new URL('https://www.youtube.com' + (href.startsWith('/') ? href : '/' + href));
      const v = u.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{6,}$/.test(v)) return v;
      const m = u.pathname.match(/^\/(shorts|live)\/([A-Za-z0-9_-]{6,})/);
      if (m && m[2]) return m[2];
    } catch {
      return null;
    }
    return null;
  }

  function parseDurationSeconds(text) {
    if (!text || typeof text !== 'string') return null;
    const clean = text.trim();
    if (!/^\d{1,3}(:\d{2}){1,2}$/.test(clean)) return null;
    const parts = clean.split(':').map(Number);
    if (parts.some((n) => !Number.isFinite(n))) return null;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return null;
  }

  return {
    el,
    clearEl,
    svgIcon,
    ICONS,
    navigateYouTube,
    isOwnNode,
    getYouTubeAvatarSrc,
    isDarkTheme,
    setDraggedChannel,
    getDraggedChannel,
    clearDraggedChannel,
    extractChannelFromYouTubeElement,
    initGlobalChannelDragHandlers,
    extractVideoIdFromUrl,
    parseDurationSeconds
  };
});
