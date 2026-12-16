const test = require('node:test');
const assert = require('node:assert/strict');
const Parser = require('../src/shared/youtubeParser');

test('extractYtCfg and extractYtInitialData parse embedded scripts with braces inside strings', () => {
  const html = `
    <html><head>
    <script>ytcfg.set({"INNERTUBE_API_KEY":"key123","LOGGED_IN":true,"SESSION_INDEX":0,"DELEGATED_SESSION_ID":"1044"});</script>
    <script>ytcfg.set({"INNERTUBE_CLIENT_VERSION":"2.20260101.00.00"});</script>
    <script>var ytInitialData = {"contents":{"msg":"hello {world} \\"test\\"","items":[{"channelRenderer":{"channelId":"UC1234567890123456789012","title":{"simpleText":"Demo {Channel}"},"navigationEndpoint":{"browseEndpoint":{"canonicalBaseUrl":"/@demochannel"}},"thumbnail":{"thumbnails":[{"url":"//yt3.ggpht.com/a.jpg"}]}}},{"continuationItemRenderer":{"continuationEndpoint":{"continuationCommand":{"token":"CONT_PAGE_2"}}}}]}};</script>
    </head></html>
  `;

  const cfg = Parser.extractYtCfg(html);
  assert.equal(cfg.INNERTUBE_API_KEY, 'key123');
  assert.equal(cfg.LOGGED_IN, true);
  assert.equal(cfg.DELEGATED_SESSION_ID, '1044');
  assert.equal(cfg.INNERTUBE_CLIENT_VERSION, '2.20260101.00.00');

  const data = Parser.extractYtInitialData(html);
  assert.ok(data);

  const parsed = Parser.extractChannelsAndContinuation(data);
  assert.equal(parsed.channels.length, 1);
  assert.equal(parsed.channels[0].channelId, 'UC1234567890123456789012');
  assert.equal(parsed.channels[0].handle, '@demochannel');
  assert.equal(parsed.channels[0].title, 'Demo {Channel}');
  assert.equal(parsed.channels[0].avatar, 'https://yt3.ggpht.com/a.jpg');
  assert.equal(parsed.continuationToken, 'CONT_PAGE_2');
});

test('fetchAllSubscribedChannels follows continuation pages and sends auth headers', async () => {
  const calls = [];
  const mockHtml = `
    <script>ytcfg.set({"INNERTUBE_API_KEY":"abc","LOGGED_IN":true,"SESSION_INDEX":1,"DELEGATED_SESSION_ID":"page99","INNERTUBE_CONTEXT":{"client":{"clientName":"WEB","clientVersion":"2.0"}}});</script>
    <script>var ytInitialData = {"items":[{"channelRenderer":{"channelId":"UCAAAAAAAAAAAAAAAAAAAAAA","title":{"runs":[{"text":"First Channel"}]},"subscriberCountText":{"simpleText":"@first"},"navigationEndpoint":{"commandMetadata":{"webCommandMetadata":{"url":"/@first"}}},"thumbnail":{"thumbnails":[{"url":"https://yt3.ggpht.com/1.jpg"}]}}},{"continuationItemRenderer":{"continuationEndpoint":{"continuationCommand":{"token":"TOK2"}}}}]};</script>
  `;

  const mockContJson = {
    onResponseReceivedActions: [
      {
        appendContinuationItemsAction: {
          continuationItems: [
            {
              gridChannelRenderer: {
                channelId: 'UCBBBBBBBBBBBBBBBBBBBBBB',
                title: { simpleText: 'Second Channel' },
                navigationEndpoint: { browseEndpoint: { canonicalBaseUrl: '/@second' } },
                thumbnail: { thumbnails: [{ url: 'https://yt3.ggpht.com/2.jpg' }] }
              }
            }
          ]
        }
      }
    ]
  };

  async function mockFetch(url, init) {
    calls.push({ url, init });
    if (url === 'https://www.youtube.com/feed/channels') {
      return { ok: true, text: async () => mockHtml };
    }
    return { ok: true, json: async () => mockContJson };
  }

  const res = await Parser.fetchAllSubscribedChannels({ fetchImpl: mockFetch });
  assert.equal(res.ok, true);
  assert.equal(res.complete, true);
  assert.equal(res.channels.length, 2);
  assert.equal(res.channels[0].channelId, 'UCAAAAAAAAAAAAAAAAAAAAAA');
  assert.equal(res.channels[1].channelId, 'UCBBBBBBBBBBBBBBBBBBBBBB');

  assert.equal(calls.length, 2);
  assert.equal(calls[1].init.headers['X-Goog-AuthUser'], '1');
  assert.equal(calls[1].init.headers['X-Goog-PageId'], 'page99');
});

test('fetchAllSubscribedChannels detects signed-out users cleanly', async () => {
  const signedOutHtml = `<script>ytcfg.set({"LOGGED_IN":false});</script><script>var ytInitialData = {};</script>`;
  const res = await Parser.fetchAllSubscribedChannels({
    fetchImpl: async () => ({ ok: true, text: async () => signedOutHtml })
  });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'NOT_LOGGED_IN');
});

test('extractChannelsAndContinuation scopes to twoColumnBrowseResultsRenderer and ignores header tokens', () => {
  const data = {
    header: {
      continuationItemRenderer: {
        continuationEndpoint: { continuationCommand: { token: 'UNRELATED_HEADER_TOKEN' } }
      }
    },
    topbar: {
      continuationItemRenderer: {
        continuationEndpoint: { continuationCommand: { token: 'UNRELATED_TOPBAR_TOKEN' } }
      }
    },
    contents: {
      twoColumnBrowseResultsRenderer: {
        tabs: [
          {
            tabRenderer: {
              content: {
                sectionListRenderer: {
                  contents: [
                    {
                      channelRenderer: {
                        channelId: 'UCCCCCCCCCCCCCCCCCCCCCCC',
                        title: { simpleText: 'Scoped Channel' },
                        navigationEndpoint: { browseEndpoint: { canonicalBaseUrl: '/@scoped' } }
                      }
                    },
                    {
                      continuationItemRenderer: {
                        continuationEndpoint: { continuationCommand: { token: 'REAL_CHANNELS_TOKEN' } }
                      }
                    }
                  ]
                }
              }
            }
          }
        ]
      }
    }
  };

  const res = Parser.extractChannelsAndContinuation(data);
  assert.equal(res.channels.length, 1);
  assert.equal(res.channels[0].channelId, 'UCCCCCCCCCCCCCCCCCCCCCCC');
  assert.equal(res.continuationToken, 'REAL_CHANNELS_TOKEN');
});

test('parseChannelRssXml extracts video entries and decodes XML entities', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
  <yt:channelId>UCAAAAAAAAAAAAAAAAAAAAAA</yt:channelId>
  <title>Tech &amp; Code</title>
  <entry>
    <yt:videoId>dQw4w9WgXcQ</yt:videoId>
    <title>Build &quot;Zero&quot; &lt;App&gt;</title>
    <link rel="alternate" href="https://www.youtube.com/watch?v=dQw4w9WgXcQ"/>
    <published>2026-01-15T12:00:00+00:00</published>
    <media:group>
      <media:thumbnail url="https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg"/>
    </media:group>
  </entry>
</feed>`;

  const parsed = Parser.parseChannelRssXml(xml, 'UC_FALLBACK');
  assert.equal(parsed.channelId, 'UCAAAAAAAAAAAAAAAAAAAAAA');
  assert.equal(parsed.channelTitle, 'Tech & Code');
  assert.equal(parsed.videos.length, 1);
  assert.equal(parsed.videos[0].videoId, 'dQw4w9WgXcQ');
  assert.equal(parsed.videos[0].title, 'Build "Zero" <App>');
  assert.equal(parsed.videos[0].url, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(parsed.videos[0].thumbnail, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  assert.equal(parsed.videos[0].publishedAt, Date.parse('2026-01-15T12:00:00+00:00'));
});

test('fetchRssForChannels sorts merged videos newest-first and tracks latestByChannel', async () => {
  const feeds = {
    UCAAAAAAAAAAAAAAAAAAAAAA: `<feed><yt:channelId>UCAAAAAAAAAAAAAAAAAAAAAA</yt:channelId><title>Chan A</title><entry><yt:videoId>vidOld</yt:videoId><title>Older</title><published>2026-01-01T10:00:00Z</published></entry></feed>`,
    UCBBBBBBBBBBBBBBBBBBBBBB: `<feed><yt:channelId>UCBBBBBBBBBBBBBBBBBBBBBB</yt:channelId><title>Chan B</title><entry><yt:videoId>vidNew</yt:videoId><title>Newer</title><published>2026-02-01T10:00:00Z</published></entry></feed>`
  };

  const mockFetch = async (url) => {
    const idMatch = url.match(/channel_id=([^&]+)/);
    const id = idMatch ? decodeURIComponent(idMatch[1]) : '';
    const body = feeds[id];
    return body ? { ok: true, text: async () => body } : { ok: false, status: 404, text: async () => '' };
  };

  const result = await Parser.fetchRssForChannels(
    [
      { channelId: 'UCAAAAAAAAAAAAAAAAAAAAAA', title: 'Alpha Title', avatar: 'https://img/a.jpg' },
      { channelId: 'UCBBBBBBBBBBBBBBBBBBBBBB', title: 'Beta Title', avatar: 'https://img/b.jpg' },
      { channelId: 'bad-id', title: 'Ignored' }
    ],
    { fetchImpl: mockFetch }
  );

  assert.equal(result.videos.length, 2);
  assert.equal(result.videos[0].videoId, 'vidNew');
  assert.equal(result.videos[0].channelTitle, 'Beta Title');
  assert.equal(result.videos[0].channelAvatar, 'https://img/b.jpg');
  assert.equal(result.videos[1].videoId, 'vidOld');
  assert.equal(result.latestByChannel.UCAAAAAAAAAAAAAAAAAAAAAA, Date.parse('2026-01-01T10:00:00Z'));
  assert.equal(result.latestByChannel.UCBBBBBBBBBBBBBBBBBBBBBB, Date.parse('2026-02-01T10:00:00Z'));
});

test('extractBalancedJson, extractRunsText, parseChannelRenderer, and RSS fallbacks', () => {
  assert.deepEqual(Parser.extractBalancedJson('prefix {"a":"x\\\"{}"}', 0), { a: 'x"{}' });
  assert.equal(Parser.extractBalancedJson('no braces here', 0), null);

  assert.equal(Parser.extractRunsText({ simpleText: 'Simple' }), 'Simple');
  assert.equal(Parser.extractRunsText({ runs: [{ text: 'Hello ' }, { text: 'World' }] }), 'Hello World');
  assert.equal(Parser.extractRunsText(null), '');

  const parsedCh = Parser.parseChannelRenderer({
    channelId: 'UCCCCCCCCCCCCCCCCCCCCCCC',
    title: { runs: [{ text: 'Chan Name' }] },
    subscriberCountText: { simpleText: '@chanhandle' },
    thumbnail: { thumbnails: [{ url: '//yt3.ggpht.com/small.jpg' }, { url: '//yt3.ggpht.com/big.jpg' }] }
  });
  assert.equal(parsedCh.channelId, 'UCCCCCCCCCCCCCCCCCCCCCCC');
  assert.equal(parsedCh.handle, '@chanhandle');
  assert.equal(parsedCh.avatar, 'https://yt3.ggpht.com/big.jpg');
  assert.equal(Parser.parseChannelRenderer({}), null);

  // RSS empty and minimal fallback
  assert.deepEqual(Parser.parseChannelRssXml('', 'UC_FB'), { channelId: 'UC_FB', channelTitle: '', videos: [] });
  const minimalXml = `<feed><title>Chan</title><entry><yt:videoId>vid12345</yt:videoId><updated>2026-03-01T00:00:00Z</updated></entry></feed>`;
  const minParsed = Parser.parseChannelRssXml(minimalXml, 'UCAAAAAAAAAAAAAAAAAAAAAA');
  assert.equal(minParsed.channelId, 'UCAAAAAAAAAAAAAAAAAAAAAA');
  assert.equal(minParsed.videos[0].url, 'https://www.youtube.com/watch?v=vid12345');
  assert.equal(minParsed.videos[0].thumbnail, 'https://i.ytimg.com/vi/vid12345/mqdefault.jpg');
  assert.equal(minParsed.videos[0].publishedAt, Date.parse('2026-03-01T00:00:00Z'));

  const unsafeXml = `<feed><entry><yt:videoId>vidSafe123</yt:videoId><link href="javascript:alert(1)"/><media:thumbnail url="data:image/svg+xml,bad"/></entry></feed>`;
  const safeParsed = Parser.parseChannelRssXml(unsafeXml, 'UCAAAAAAAAAAAAAAAAAAAAAA');
  assert.equal(safeParsed.videos[0].url, 'https://www.youtube.com/watch?v=vidSafe123');
  assert.equal(safeParsed.videos[0].thumbnail, 'https://i.ytimg.com/vi/vidSafe123/mqdefault.jpg');
});
