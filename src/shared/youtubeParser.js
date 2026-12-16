(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.TubeFolders = root.TubeFolders || {};
  Object.assign(root.TubeFolders, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function extractBalancedJson(text, startIndex) {
    if (!text || startIndex < 0 || startIndex >= text.length) return null;
    const braceStart = text.indexOf('{', startIndex);
    if (braceStart === -1) return null;

    let depth = 0;
    let inString = false;
    let escape = false;

    for (let i = braceStart; i < text.length; i++) {
      const ch = text[i];
      if (inString) {
        if (escape) {
          escape = false;
        } else if (ch === '\\') {
          escape = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }

      if (ch === '"') {
        inString = true;
      } else if (ch === '{') {
        depth++;
      } else if (ch === '}') {
        depth--;
        if (depth === 0) {
          const jsonStr = text.slice(braceStart, i + 1);
          try {
            return JSON.parse(jsonStr);
          } catch {
            return null;
          }
        }
      }
    }
    return null;
  }

  function extractYtInitialData(html) {
    if (!html || typeof html !== 'string') return null;
    const markers = [
      'var ytInitialData =',
      'var ytInitialData=',
      'window["ytInitialData"] =',
      'window["ytInitialData"]=',
      "window['ytInitialData'] =",
      "window['ytInitialData']="
    ];
    for (const marker of markers) {
      const idx = html.indexOf(marker);
      if (idx !== -1) {
        const parsed = extractBalancedJson(html, idx + marker.length);
        if (parsed) return parsed;
      }
    }
    return null;
  }

  function extractYtCfg(html) {
    const cfg = {};
    if (!html || typeof html !== 'string') return cfg;
    let searchFrom = 0;
    const marker = 'ytcfg.set(';
    while (searchFrom < html.length) {
      const idx = html.indexOf(marker, searchFrom);
      if (idx === -1) break;
      const after = idx + marker.length;
      // Only parse object arguments ytcfg.set({ ... })
      const trimmedCheck = html.slice(after, after + 12).trimStart();
      if (trimmedCheck.startsWith('{')) {
        const obj = extractBalancedJson(html, after);
        if (obj && typeof obj === 'object') {
          Object.assign(cfg, obj);
        }
      }
      searchFrom = after;
    }
    return cfg;
  }

  function extractRunsText(field) {
    if (!field) return '';
    if (typeof field === 'string') return field;
    if (typeof field.simpleText === 'string') return field.simpleText;
    if (Array.isArray(field.runs)) {
      return field.runs.map((r) => (r && r.text ? r.text : '')).join('');
    }
    if (typeof field.content === 'string') return field.content;
    return '';
  }

  function normalizeThumbUrl(url) {
    if (!url || typeof url !== 'string') return '';
    if (url.startsWith('//')) return 'https:' + url;
    return url;
  }

  function pickAvatar(thumbnailObj) {
    const thumbs = thumbnailObj && Array.isArray(thumbnailObj.thumbnails) ? thumbnailObj.thumbnails : [];
    if (thumbs.length === 0) return '';
    const last = thumbs[thumbs.length - 1];
    return normalizeThumbUrl(last && last.url ? last.url : thumbs[0].url || '');
  }

  function parseChannelRenderer(renderer) {
    if (!renderer || typeof renderer !== 'object') return null;
    const channelId = typeof renderer.channelId === 'string' ? renderer.channelId.trim() : '';
    const title = extractRunsText(renderer.title).trim();

    const nav = renderer.navigationEndpoint || {};
    const browseUrl = nav.browseEndpoint && nav.browseEndpoint.canonicalBaseUrl ? nav.browseEndpoint.canonicalBaseUrl : '';
    const cmdUrl = nav.commandMetadata && nav.commandMetadata.webCommandMetadata && nav.commandMetadata.webCommandMetadata.url
      ? nav.commandMetadata.webCommandMetadata.url
      : '';
    const rawUrl = browseUrl || cmdUrl || (channelId ? '/channel/' + channelId : '');

    let handle = '';
    const handleMatch = rawUrl.match(/\/(@[^/?#]+)/);
    if (handleMatch && handleMatch[1]) {
      handle = handleMatch[1];
    } else {
      const subText = extractRunsText(renderer.subscriberCountText).trim();
      if (subText.startsWith('@') && !subText.includes(' ')) {
        handle = subText;
      }
    }

    if (!channelId && !rawUrl && !handle) return null;

    return {
      channelId: channelId || null,
      handle: handle || null,
      url: rawUrl.startsWith('http') ? rawUrl : 'https://www.youtube.com' + (rawUrl.startsWith('/') ? rawUrl : '/' + rawUrl),
      title: title || handle || channelId,
      avatar: pickAvatar(renderer.thumbnail),
      subscribed: true
    };
  }

  function resolveScopedChannelsRoot(rootObj) {
    if (!rootObj || typeof rootObj !== 'object') return rootObj;
    if (rootObj.contents && rootObj.contents.twoColumnBrowseResultsRenderer) {
      return rootObj.contents.twoColumnBrowseResultsRenderer;
    }
    if (rootObj.onResponseReceivedActions) {
      return rootObj.onResponseReceivedActions;
    }
    if (rootObj.continuationContents) {
      return rootObj.continuationContents;
    }
    return rootObj;
  }

  function extractChannelsAndContinuation(rootObj) {
    const channels = [];
    const seenIds = new Set();
    let continuationToken = null;

    const scopedRoot = resolveScopedChannelsRoot(rootObj);
    const stack = [scopedRoot];
    const visited = new Set();

    while (stack.length > 0) {
      const node = stack.pop();
      if (!node || typeof node !== 'object') continue;
      if (visited.has(node)) continue;
      visited.add(node);

      if (Array.isArray(node)) {
        for (let i = node.length - 1; i >= 0; i--) {
          stack.push(node[i]);
        }
        continue;
      }

      if (node.channelRenderer) {
        const ch = parseChannelRenderer(node.channelRenderer);
        if (ch) {
          const dedupKey = ch.channelId || ch.handle || ch.url;
          if (!seenIds.has(dedupKey)) {
            seenIds.add(dedupKey);
            channels.push(ch);
          }
        }
      }

      if (node.gridChannelRenderer) {
        const ch = parseChannelRenderer(node.gridChannelRenderer);
        if (ch) {
          const dedupKey = ch.channelId || ch.handle || ch.url;
          if (!seenIds.has(dedupKey)) {
            seenIds.add(dedupKey);
            channels.push(ch);
          }
        }
      }

      if (!continuationToken && node.continuationItemRenderer) {
        const cir = node.continuationItemRenderer;
        const token =
          (cir.continuationEndpoint &&
            cir.continuationEndpoint.continuationCommand &&
            cir.continuationEndpoint.continuationCommand.token) ||
          (cir.button &&
            cir.button.buttonRenderer &&
            cir.button.buttonRenderer.command &&
            cir.button.buttonRenderer.command.continuationCommand &&
            cir.button.buttonRenderer.command.continuationCommand.token) ||
          null;
        if (typeof token === 'string' && token.length > 0) {
          continuationToken = token;
        }
      }

      if (!continuationToken && node.nextContinuationData && typeof node.nextContinuationData.continuation === 'string') {
        continuationToken = node.nextContinuationData.continuation;
      }

      const entries = Object.entries(node);
      for (let i = entries.length - 1; i >= 0; i--) {
        const [k, val] = entries[i];
        if (k === 'header' || k === 'topbar' || k === 'trackingParams') continue;
        if (val && typeof val === 'object') {
          stack.push(val);
        }
      }
    }

    return { channels, continuationToken };
  }

  async function fetchAllSubscribedChannels(options) {
    const opts = options || {};
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    if (!fetchImpl) {
      return { ok: false, reason: 'NO_FETCH', error: 'fetch is unavailable' };
    }

    const maxPages = typeof opts.maxPages === 'number' ? opts.maxPages : 25;

    try {
      const resp = await fetchImpl('https://www.youtube.com/feed/channels', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store'
      });

      if (!resp.ok) {
        return { ok: false, reason: 'HTTP_ERROR', error: 'HTTP ' + resp.status };
      }

      const html = await resp.text();
      const cfg = extractYtCfg(html);
      const initialData = extractYtInitialData(html);

      if (cfg.LOGGED_IN === false) {
        return { ok: false, reason: 'NOT_LOGGED_IN', error: 'Not signed in to YouTube' };
      }

      if (!initialData) {
        return { ok: false, reason: 'PARSE_ERROR', error: 'Could not extract ytInitialData' };
      }

      const allChannels = [];
      const seen = new Set();
      function appendChannels(list) {
        for (const ch of list) {
          const id = ch.channelId || ch.handle || ch.url;
          if (!seen.has(id)) {
            seen.add(id);
            allChannels.push(ch);
          }
        }
      }

      const page1 = extractChannelsAndContinuation(initialData);
      appendChannels(page1.channels);

      let token = page1.continuationToken;
      let page = 1;
      const apiKey = cfg.INNERTUBE_API_KEY;
      const context = cfg.INNERTUBE_CONTEXT || {
        client: {
          clientName: 'WEB',
          clientVersion: cfg.INNERTUBE_CLIENT_VERSION || '2.20250101.00.00'
        }
      };

      while (token && apiKey && page < maxPages) {
        page++;
        const headers = {
          'Content-Type': 'application/json'
        };
        if (cfg.SESSION_INDEX !== undefined) {
          headers['X-Goog-AuthUser'] = String(cfg.SESSION_INDEX);
        }
        if (cfg.DELEGATED_SESSION_ID) {
          headers['X-Goog-PageId'] = String(cfg.DELEGATED_SESSION_ID);
        }

        const contResp = await fetchImpl(
          'https://www.youtube.com/youtubei/v1/browse?key=' + encodeURIComponent(apiKey),
          {
            method: 'POST',
            credentials: 'include',
            headers,
            body: JSON.stringify({
              context,
              continuation: token
            })
          }
        );

        if (!contResp.ok) break;
        const contJson = await contResp.json();
        const nextPage = extractChannelsAndContinuation(contJson);
        if (nextPage.channels.length === 0 && !nextPage.continuationToken) break;
        appendChannels(nextPage.channels);
        if (nextPage.continuationToken === token) break;
        token = nextPage.continuationToken;
      }

      if (allChannels.length === 0 && cfg.LOGGED_IN !== true) {
        return { ok: false, reason: 'NOT_LOGGED_IN', error: 'No channels found and login unconfirmed' };
      }

      return {
        ok: true,
        channels: allChannels,
        complete: !token
      };
    } catch (err) {
      return {
        ok: false,
        reason: 'NETWORK_ERROR',
        error: err && err.message ? err.message : String(err)
      };
    }
  }

  function decodeXmlEntities(str) {
    if (!str || typeof str !== 'string') return '';
    return str
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(parseInt(dec, 10)))
      .replace(/&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&gt;/g, '>')
      .replace(/&lt;/g, '<')
      .replace(/&amp;/g, '&');
  }

  function extractXmlTag(block, tagName) {
    const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
    const m = block.match(re);
    return m ? decodeXmlEntities(m[1]).trim() : '';
  }

  function parseChannelRssXml(xmlText, fallbackChannelId) {
    if (!xmlText || typeof xmlText !== 'string') {
      return { channelId: fallbackChannelId || '', channelTitle: '', videos: [] };
    }
    const firstEntryIdx = xmlText.indexOf('<entry');
    const headerSlice = firstEntryIdx !== -1 ? xmlText.slice(0, firstEntryIdx) : xmlText;
    const channelTitle = extractXmlTag(headerSlice, 'title') || extractXmlTag(headerSlice, 'name');
    const feedChannelId = extractXmlTag(headerSlice, 'yt:channelId') || fallbackChannelId || '';

    const videos = [];
    const entryRegex = /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi;
    let match;
    while ((match = entryRegex.exec(xmlText)) !== null) {
      const entry = match[1];
      const videoId = extractXmlTag(entry, 'yt:videoId');
      if (!videoId) continue;
      const title = extractXmlTag(entry, 'title');
      const publishedStr = extractXmlTag(entry, 'published') || extractXmlTag(entry, 'updated');
      const publishedAt = publishedStr ? Date.parse(publishedStr) : 0;
      const linkMatch = entry.match(/<link[^>]+href=["']([^"']+)["']/i);
      const thumbMatch = entry.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i);
      const rawUrl = linkMatch ? decodeXmlEntities(linkMatch[1]).trim() : '';
      const rawThumb = thumbMatch ? decodeXmlEntities(thumbMatch[1]).trim() : '';
      videos.push({
        videoId,
        channelId: feedChannelId,
        channelTitle,
        title: title || videoId,
        url: /^https?:\/\//i.test(rawUrl) ? rawUrl : 'https://www.youtube.com/watch?v=' + videoId,
        thumbnail: /^https?:\/\//i.test(rawThumb)
          ? rawThumb
          : 'https://i.ytimg.com/vi/' + videoId + '/mqdefault.jpg',
        publishedAt: Number.isFinite(publishedAt) ? publishedAt : 0
      });
    }

    return {
      channelId: feedChannelId,
      channelTitle,
      videos
    };
  }

  async function fetchRssForChannels(channelList, options) {
    const opts = options || {};
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    if (!fetchImpl || !Array.isArray(channelList) || channelList.length === 0) {
      return { videos: [], latestByChannel: {} };
    }

    const targets = channelList
      .filter((c) => c && c.channelId && /^UC[A-Za-z0-9_-]{10,}$/.test(c.channelId))
      .slice(0, typeof opts.maxChannels === 'number' ? opts.maxChannels : 80);

    const videos = [];
    const latestByChannel = {};
    const concurrency = 5;
    let cursor = 0;

    async function worker() {
      while (cursor < targets.length) {
        const idx = cursor++;
        const ch = targets[idx];
        const url = 'https://www.youtube.com/feeds/videos.xml?channel_id=' + encodeURIComponent(ch.channelId);
        try {
          const resp = await fetchImpl(url, { method: 'GET', cache: 'no-store' });
          if (!resp.ok) continue;
          const xml = await resp.text();
          const parsed = parseChannelRssXml(xml, ch.channelId);
          for (const v of parsed.videos) {
            videos.push({
              ...v,
              channelTitle: ch.title || v.channelTitle || ch.channelId,
              channelAvatar: ch.avatar || ''
            });
            if (v.publishedAt && (!latestByChannel[ch.channelId] || v.publishedAt > latestByChannel[ch.channelId])) {
              latestByChannel[ch.channelId] = v.publishedAt;
            }
          }
        } catch {
          // Skip transient feed error for individual channel
        }
      }
    }

    const workers = [];
    for (let i = 0; i < Math.min(concurrency, targets.length); i++) {
      workers.push(worker());
    }
    await Promise.all(workers);

    videos.sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0));
    return { videos, latestByChannel };
  }

  return {
    extractBalancedJson,
    extractYtInitialData,
    extractYtCfg,
    extractRunsText,
    parseChannelRenderer,
    extractChannelsAndContinuation,
    fetchAllSubscribedChannels,
    parseChannelRssXml,
    fetchRssForChannels
  };
});
