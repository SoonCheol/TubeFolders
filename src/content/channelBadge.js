(function (root, factory) {
  const api = factory(root);
  root.TubeFolders = root.TubeFolders || {};
  Object.assign(root.TubeFolders, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  function getWatchPageChannel() {
    const { parseChannelIdentifier, getYouTubeAvatarSrc } = root.TubeFolders;
    const owner = document.querySelector('ytd-watch-metadata #owner');
    if (!owner) return null;

    const anchor =
      owner.querySelector('ytd-channel-name a, #channel-name a') ||
      owner.querySelector('a[href^="/@"], a[href^="/channel/"], a[href^="/c/"], a[href^="/user/"]');
    const href = anchor ? anchor.getAttribute('href') || '' : '';
    const parsed = href ? parseChannelIdentifier(href) : null;
    if (!parsed) return null;

    const titleEl = owner.querySelector('ytd-channel-name #text, #channel-name #text');
    const title = titleEl ? titleEl.textContent.trim() : parsed.handle || parsed.channelId;
    const img = owner.querySelector('#avatar img, yt-img-shadow img');
    const avatar = getYouTubeAvatarSrc(img);

    return {
      host: owner,
      channel: {
        key: parsed.key,
        channelId: parsed.channelId,
        handle: parsed.handle,
        customPath: parsed.customPath,
        url: 'https://www.youtube.com' + href,
        title,
        avatar,
        subscribed: true
      }
    };
  }

  function getChannelPageInfo() {
    const { parseChannelIdentifier, getYouTubeAvatarSrc } = root.TubeFolders;
    const parsed = parseChannelIdentifier(window.location.pathname);
    if (!parsed) return null;

    // Pick visible ytd-browse for channel page
    const browseList = document.querySelectorAll('ytd-browse');
    let activeBrowse = null;
    for (const b of browseList) {
      if (b.hasAttribute('hidden')) continue;
      const subtype = b.getAttribute('page-subtype');
      if (subtype === 'channels' || subtype === 'subscriptions' || subtype === 'home') continue;
      if (b.querySelector('yt-page-header-view-model, ytd-c4-tabbed-header-renderer')) {
        activeBrowse = b;
        break;
      }
    }
    if (!activeBrowse) return null;

    const header =
      activeBrowse.querySelector('yt-page-header-view-model') ||
      activeBrowse.querySelector('ytd-c4-tabbed-header-renderer') ||
      activeBrowse;

    const titleEl = header.querySelector(
      'h1 span, h1, #channel-name #text, ytd-channel-name #text'
    );
    const title = titleEl ? titleEl.textContent.trim() : parsed.handle || parsed.channelId;

    const img = header.querySelector('yt-avatar-shape img, #avatar img, yt-img-shadow img');
    const avatar = getYouTubeAvatarSrc(img);

    const actionsHost =
      header.querySelector('yt-flexible-actions-view-model') ||
      header.querySelector('#buttons') ||
      header.querySelector('#subscribe-button')?.parentElement;

    if (!actionsHost) return null;

    return {
      host: actionsHost,
      channel: {
        key: parsed.key,
        channelId: parsed.channelId,
        handle: parsed.handle,
        customPath: parsed.customPath,
        url: parsed.url,
        title,
        avatar,
        subscribed: true
      }
    };
  }

  function renderChannelBadges(state, options) {
    const TF = root.TubeFolders;
    const { el, clearEl, svgIcon, ICONS, getLang, t, buildChannelMatchLookup, openFolderPicker } = TF;
    const onStateChange = options && options.onStateChange;

    const existingWatch = document.querySelector('ytd-watch-metadata #owner .tf-page-badge');
    const existingChannel = document.querySelector('#tf-channel-page-badge');

    if (!state.settings.showChannelBadges) {
      if (existingWatch) existingWatch.remove();
      if (existingChannel) existingChannel.remove();
      return;
    }

    const lang = getLang(state.settings);
    const lookup = buildChannelMatchLookup(state);
    const folderMap = new Map(state.folders.map((f) => [f.id, f]));

    function mountBadge(host, badgeId, badgeClass, channel) {
      const folderIds = lookup.getFolderIdsForCandidate(channel);
      let badge = host.querySelector('#' + badgeId);
      if (!badge) {
        badge = el('button', {
          id: badgeId,
          type: 'button',
          className: 'tf-page-badge ' + badgeClass
        });
        host.appendChild(badge);
      }

      badge._tfState = state;
      badge._tfChannel = channel;

      const sig = channel.key + ':' + folderIds.join(',') + ':' + lang + ':' + state.folders.map((f) => f.name + f.color).join('|');
      if (badge.dataset.tfSig === sig) return;
      badge.dataset.tfSig = sig;

      badge.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        openFolderPicker({
          anchorEl: badge,
          channel: badge._tfChannel,
          state: badge._tfState,
          onStateChange
        });
      };

      clearEl(badge);
      if (folderIds.length > 0) {
        badge.classList.add('tf-has-folder');
        const first = folderMap.get(folderIds[0]);
        badge.appendChild(el('span', { className: 'tf-dot', style: { backgroundColor: first ? first.color : '#3ea6ff' } }));
        if (first && first.icon) {
          badge.appendChild(el('span', { className: 'tf-folder-emoji', text: first.icon }));
        }
        const label =
          folderIds.length === 1
            ? (first ? first.name : t(lang, 'inFolders'))
            : `${first ? first.name : ''} +${folderIds.length - 1}`;
        badge.appendChild(el('span', { text: label }));
      } else {
        badge.classList.remove('tf-has-folder');
        badge.appendChild(svgIcon(ICONS.folder, 15));
        badge.appendChild(el('span', { text: t(lang, 'addToFolder') }));
      }
    }

    if (window.location.pathname.startsWith('/watch')) {
      const watchInfo = getWatchPageChannel();
      if (watchInfo) {
        mountBadge(watchInfo.host, 'tf-watch-page-badge', 'tf-watch-badge', watchInfo.channel);
      }
    } else if (existingWatch) {
      existingWatch.remove();
    }

    const chInfo = getChannelPageInfo();
    if (chInfo) {
      mountBadge(chInfo.host, 'tf-channel-page-badge', 'tf-channel-badge', chInfo.channel);
    } else if (existingChannel) {
      existingChannel.remove();
    }
  }

  function isSubscribeElementSubscribed(subHost, btn) {
    if (!subHost) return false;
    if (subHost.hasAttribute('subscribed')) return true;
    const innerRenderer = subHost.closest('ytd-subscribe-button-renderer') || subHost.querySelector('ytd-subscribe-button-renderer');
    if (innerRenderer && innerRenderer.hasAttribute('subscribed')) return true;
    const label = ((btn && btn.getAttribute('aria-label')) || '') + ' ' + ((btn && btn.textContent) || '');
    return /\b(subscribed|unsubscribe)\b|отменить подписку|вы подписаны|подписка оформлена/i.test(label);
  }

  let subscribeWatcherBound = false;
  function initSubscribeWatcher(options) {
    if (subscribeWatcherBound) return;
    subscribeWatcherBound = true;

    const getState = options && options.getState;
    const onStateChange = options && options.onStateChange;

    document.addEventListener(
      'click',
      (e) => {
        const TF = root.TubeFolders;
        if (!e.isTrusted || TF.isOwnNode(e.target)) return;

        const target = e.target && e.target.nodeType === Node.ELEMENT_NODE ? e.target : e.target?.parentElement;
        if (!target) return;

        const subHost = target.closest('ytd-subscribe-button-renderer, yt-subscribe-button-view-model');
        if (!subHost) return;
        const btn = target.closest('button, tp-yt-paper-button');
        if (!btn || !subHost.contains(btn)) return;

        const state = typeof getState === 'function' ? getState() : null;
        if (!state || !state.settings || !state.settings.autoOpenPickerOnSubscribe) return;

        if (isSubscribeElementSubscribed(subHost, btn)) return;

        let channel = null;
        const card = subHost.closest('ytd-channel-renderer');
        if (card) {
          channel = TF.extractChannelFromYouTubeElement(card);
        } else if (subHost.closest('ytd-watch-metadata')) {
          channel = getWatchPageChannel()?.channel || null;
        } else {
          channel = getChannelPageInfo()?.channel || null;
        }
        if (!channel) return;

        setTimeout(async () => {
          try {
            const currentBtn = subHost.querySelector('button, tp-yt-paper-button') || btn;
            if (!isSubscribeElementSubscribed(subHost, currentBtn)) return;

            const latestState = await TF.Storage.upsertChannels([channel], { markMissingUnsubscribed: false });
            if (typeof onStateChange === 'function') onStateChange(latestState);

            const folderIds = TF.getChannelFolderIds(latestState, channel);
            if (folderIds.length > 0) return;

            const anchor =
              (subHost.closest('ytd-watch-metadata') && document.getElementById('tf-watch-page-badge')) ||
              document.getElementById('tf-channel-page-badge') ||
              (card && card.querySelector('.tf-channel-row-btn')) ||
              subHost;

            TF.openFolderPicker({
              anchorEl: anchor,
              channel,
              state: latestState,
              onStateChange
            });
          } catch {
            // Non-fatal if context was unloaded or DOM navigated
          }
        }, 450);
      },
      true
    );
  }

  return {
    renderChannelBadges,
    initSubscribeWatcher
  };
});
