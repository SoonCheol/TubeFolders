const test = require('node:test');
const assert = require('node:assert/strict');
const Models = require('../src/shared/models');

test('parseChannelIdentifier handles URLs, handles, channelIds, Cyrillic, and rejects non-channels', () => {
  const h1 = Models.parseChannelIdentifier('https://www.youtube.com/@MKBHD/videos');
  assert.equal(h1.key, '@mkbhd');
  assert.equal(h1.handle, '@mkbhd');
  assert.equal(h1.channelId, null);

  const h2 = Models.parseChannelIdentifier('@LinusTechTips');
  assert.equal(h2.key, '@linustechtips');

  const h3 = Models.parseChannelIdentifier('/@%D0%9F%D1%80%D0%B8%D0%BC%D0%B5%D1%80/streams');
  assert.equal(h3.key, '@пример');

  const c1 = Models.parseChannelIdentifier('https://www.youtube.com/channel/UCBJycsmduvYEL83R_U4JriQ/featured');
  assert.equal(c1.key, 'UCBJycsmduvYEL83R_U4JriQ');
  assert.equal(c1.channelId, 'UCBJycsmduvYEL83R_U4JriQ');

  const c2 = Models.parseChannelIdentifier('/c/SomeCustomChannel');
  assert.equal(c2.key, 'c:somecustomchannel');

  const u1 = Models.parseChannelIdentifier('/user/LegacyUser');
  assert.equal(u1.key, 'user:legacyuser');

  assert.equal(Models.parseChannelIdentifier('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(Models.parseChannelIdentifier('/feed/subscriptions'), null);
  assert.equal(Models.parseChannelIdentifier('https://example.com/@mkbhd'), null);
});

test('folder CRUD and exclusive move semantics', () => {
  let state = Models.createDefaultState();
  const res1 = Models.createFolder(state, { name: 'Tech', color: '#3ea6ff', icon: '💻' });
  state = res1.state;
  const f1 = res1.folder;

  const res2 = Models.createFolder(state, { name: 'Music', color: '#ff4e45', icon: '🎵' });
  state = res2.state;
  const f2 = res2.folder;

  assert.equal(state.folders.length, 2);

  const ch = { url: 'https://www.youtube.com/@mkbhd', title: 'MKBHD' };
  state = Models.moveChannelToFolder(state, ch, f1.id);
  assert.deepEqual(state.folderChannels[f1.id], ['@mkbhd']);
  assert.deepEqual(state.folderChannels[f2.id], []);

  // Moving to f2 removes from f1 in default exclusive mode
  state = Models.moveChannelToFolder(state, '@mkbhd', f2.id);
  assert.deepEqual(state.folderChannels[f1.id], []);
  assert.deepEqual(state.folderChannels[f2.id], ['@mkbhd']);

  // Deleting folder keeps channel in state.channels without crashing
  state = Models.deleteFolder(state, f2.id);
  assert.equal(state.folders.length, 1);
  assert.ok(state.channels['@mkbhd']);
});

test('multiFolderMode allows a channel in multiple folders', () => {
  let state = Models.createDefaultState();
  state = Models.updateSettings(state, { multiFolderMode: true });
  const f1 = Models.createFolder(state, { name: 'F1' });
  state = f1.state;
  const f2 = Models.createFolder(state, { name: 'F2' });
  state = f2.state;

  state = Models.toggleChannelInFolder(state, '@veritasium', f1.folder.id);
  state = Models.toggleChannelInFolder(state, '@veritasium', f2.folder.id);
  assert.deepEqual(Models.getChannelFolderIds(state, '@veritasium'), [f1.folder.id, f2.folder.id]);

  // Toggle off f1 keeps f2
  state = Models.toggleChannelInFolder(state, '@veritasium', f1.folder.id);
  assert.deepEqual(Models.getChannelFolderIds(state, '@veritasium'), [f2.folder.id]);
});

test('upsertChannels migrates handle key to UC channelId and preserves folder membership', () => {
  let state = Models.createDefaultState();
  const { state: s1, folder } = Models.createFolder(state, { name: 'Tech' });
  state = Models.moveChannelToFolder(s1, { url: '/@mkbhd', title: 'Marques Brownlee' }, folder.id);
  assert.deepEqual(state.folderChannels[folder.id], ['@mkbhd']);

  // Full sync discovers UC... id for @mkbhd
  state = Models.upsertChannels(
    state,
    [
      {
        channelId: 'UCBJycsmduvYEL83R_U4JriQ',
        handle: '@MKBHD',
        url: 'https://www.youtube.com/@MKBHD',
        title: 'Marques Brownlee',
        avatar: 'https://yt3.ggpht.com/avatar.jpg'
      }
    ],
    { updateSyncTimestamp: true }
  );

  assert.equal(state.channels['@mkbhd'], undefined);
  assert.ok(state.channels['UCBJycsmduvYEL83R_U4JriQ']);
  assert.deepEqual(state.folderChannels[folder.id], ['UCBJycsmduvYEL83R_U4JriQ']);
  assert.equal(state.aliases['@mkbhd'], 'UCBJycsmduvYEL83R_U4JriQ');

  // Lookup matches by handle, UC id, or title
  const lookup = Models.buildChannelMatchLookup(state);
  assert.equal(lookup.isCandidateInFolder({ url: 'https://www.youtube.com/@MKBHD' }, folder.id), true);
  assert.equal(lookup.isCandidateInFolder({ url: '/channel/UCBJycsmduvYEL83R_U4JriQ' }, folder.id), true);
  assert.equal(lookup.isCandidateInFolder({ title: 'Marques Brownlee' }, folder.id), true);
  assert.equal(lookup.isCandidateInFolder({ url: '/@otherchannel' }, folder.id), false);
  assert.equal(lookup.isCandidateInFolder({ url: '/@otherchannel' }, '__unsorted__'), true);
});

test('bulkMoveChannels, reorderFolders, and export/import JSON round-trip', () => {
  let state = Models.createDefaultState();
  const r1 = Models.createFolder(state, { name: 'Alpha' });
  state = r1.state;
  const r2 = Models.createFolder(state, { name: 'Beta' });
  state = r2.state;

  state = Models.bulkMoveChannels(state, ['@ch1', '@ch2', '@ch3'], r1.folder.id);
  assert.deepEqual(state.folderChannels[r1.folder.id], ['@ch1', '@ch2', '@ch3']);

  state = Models.reorderFolders(state, [r2.folder.id, r1.folder.id]);
  assert.deepEqual(state.folders.map((f) => f.name), ['Beta', 'Alpha']);

  const json = Models.exportStateJson(state);
  const imported = Models.parseImportJson(json);
  assert.equal(imported.folders.length, 2);
  assert.deepEqual(imported.folderChannels[r1.folder.id], ['@ch1', '@ch2', '@ch3']);
});

test('applyStarterFolders creates presets without duplicating existing folders', () => {
  let state = Models.createDefaultState();
  const existing = Models.createFolder(state, { name: 'музыка' });
  state = existing.state;

  const firstRun = Models.applyStarterFolders(state, 'ru');
  assert.equal(firstRun.createdCount, Models.STARTER_PRESETS.length - 1);
  assert.equal(firstRun.state.folders.length, Models.STARTER_PRESETS.length);

  const secondRun = Models.applyStarterFolders(firstRun.state, 'ru');
  assert.equal(secondRun.createdCount, 0);
  assert.equal(secondRun.state.folders.length, Models.STARTER_PRESETS.length);
});

test('autoRules match keywords accurately, apply only to unsorted channels, and clean up on folder delete', () => {
  let state = Models.createDefaultState();
  const starter = Models.applyStarterFolders(state, 'ru');
  state = starter.state;

  const suggested = Models.createSuggestedAutoRules(state);
  state = suggested.state;
  assert.equal(suggested.addedCount, Models.STARTER_PRESETS.length);

  const musicFolder = state.folders.find((f) => f.name === 'Музыка');
  const techFolder = state.folders.find((f) => f.name === 'Технологии');
  const gamesFolder = state.folders.find((f) => f.name === 'Игры');

  // Add explicit short ASCII rule 'it' to test boundary matching vs 'kitchen'
  state = Models.addAutoRule(state, { keyword: 'it', folderId: techFolder.id });

  state = Models.upsertChannels(state, [
    { url: '/@vevomusic', title: 'Top VEVO Hits' },
    { url: '/@kitchenshow', title: 'Kitchen Cooking' },
    { url: '/@itchannel', title: 'IT Channel Daily' },
    { url: '/@alreadyplaced', title: 'Tech News Official' }
  ]);

  // Pre-place @alreadyplaced into Games to verify auto-rules do not overwrite already-sorted channels
  state = Models.moveChannelToFolder(state, '@alreadyplaced', gamesFolder.id);

  const applied = Models.applyAutoRulesToUnsorted(state);
  state = applied.state;

  assert.equal(applied.movedCount, 2);
  assert.deepEqual(Models.getChannelFolderIds(state, '@vevomusic'), [musicFolder.id]);
  assert.deepEqual(Models.getChannelFolderIds(state, '@itchannel'), [techFolder.id]);
  assert.deepEqual(Models.getChannelFolderIds(state, '@kitchenshow'), []);
  assert.deepEqual(Models.getChannelFolderIds(state, '@alreadyplaced'), [gamesFolder.id]);

  // Export & import preserves autoRules; deleteFolder removes rules pointing to deleted folder
  const roundTripped = Models.parseImportJson(Models.exportStateJson(state));
  assert.equal(roundTripped.autoRules.length, state.autoRules.length);

  const afterDelete = Models.deleteFolder(roundTripped, musicFolder.id);
  assert.equal(afterDelete.autoRules.some((r) => r.folderId === musicFolder.id), false);
});

test('purgeUnsubscribedChannels removes only subscribed:false entries and updates folderChannels', () => {
  let state = Models.createDefaultState();
  const { state: s1, folder } = Models.createFolder(state, { name: 'Dev' });
  state = Models.upsertChannels(s1, [
    { channelId: 'UC1111111111111111111111', title: 'Active', subscribed: true },
    { channelId: 'UC2222222222222222222222', title: 'Removed', subscribed: false }
  ]);
  state = Models.bulkMoveChannels(state, ['UC1111111111111111111111', 'UC2222222222222222222222'], folder.id);

  const res = Models.purgeUnsubscribedChannels(state);
  assert.equal(res.removedCount, 1);
  assert.ok(res.state.channels['UC1111111111111111111111']);
  assert.equal(res.state.channels['UC2222222222222222222222'], undefined);
  assert.deepEqual(res.state.folderChannels[folder.id], ['UC1111111111111111111111']);
});

test('importFromText imports Google Takeout CSV and PocketTube JSON cleanly', () => {
  let state = Models.createDefaultState();

  const csv = [
    '\uFEFFChannel Id,Channel Url,Channel Title',
    'UCAAAAAAAAAAAAAAAAAAAAAA,http://www.youtube.com/channel/UCAAAAAAAAAAAAAAAAAAAAAA,"Alpha, Official"',
    'UCBBBBBBBBBBBBBBBBBBBBBB,https://www.youtube.com/channel/UCBBBBBBBBBBBBBBBBBBBBBB,Beta Show'
  ].join('\n');

  const csvRes = Models.importFromText(state, csv, 'subscriptions.csv');
  assert.equal(csvRes.format, 'csv');
  assert.equal(csvRes.channelsAdded, 2);
  assert.equal(csvRes.state.channels['UCAAAAAAAAAAAAAAAAAAAAAA'].title, 'Alpha, Official');

  const pocketTubeJson = JSON.stringify({
    ytsub_groups: {
      'Наука и Тех': ['UCAAAAAAAAAAAAAAAAAAAAAA', 'UCBBBBBBBBBBBBBBBBBBBBBB'],
      'Игры': ['/@gamerchannel']
    },
    ytsub_icons: {
      'Наука и Тех': '🔬'
    }
  });

  const ptRes = Models.importFromText(csvRes.state, pocketTubeJson, 'pockettube.json');
  assert.equal(ptRes.format, 'pockettube');
  assert.equal(ptRes.foldersAdded, 2);
  const sciFolder = ptRes.state.folders.find((f) => f.name === 'Наука и Тех');
  assert.equal(sciFolder.icon, '🔬');
  assert.deepEqual(ptRes.state.folderChannels[sciFolder.id], [
    'UCAAAAAAAAAAAAAAAAAAAAAA',
    'UCBBBBBBBBBBBBBBBBBBBBBB'
  ]);
  // Preserved original title from CSV
  assert.equal(ptRes.state.channels['UCAAAAAAAAAAAAAAAAAAAAAA'].title, 'Alpha, Official');
});

test('compact Chrome Sync chunking and merge preserves local channel metadata', () => {
  let local = Models.createDefaultState();
  const { state: s1, folder } = Models.createFolder(local, { name: 'Технологии', color: '#3ea6ff', icon: '💻' });
  local = Models.upsertChannels(s1, [
    { channelId: 'UCAAAAAAAAAAAAAAAAAAAAAA', title: 'Local Cached Title', avatar: 'https://yt3.ggpht.com/local.jpg' }
  ]);
  local = Models.moveChannelToFolder(local, 'UCAAAAAAAAAAAAAAAAAAAAAA', folder.id);
  local = Models.addAutoRule(local, { keyword: 'tech, dev', folderId: folder.id });
  local.cloudUpdatedAt = 5000;

  const compact = Models.buildCompactSyncPayload(local);
  const chunks = Models.splitSyncChunks(compact, 40);
  assert.ok(chunks.tfSyncMeta.chunks > 1);

  const reassembled = Models.reassembleSyncChunks(chunks);
  assert.deepEqual(reassembled.folders.length, 1);

  // Merge into a fresh device state that already cached local title for UCAAAA...
  let device2 = Models.createDefaultState();
  device2 = Models.upsertChannels(device2, [
    { channelId: 'UCAAAAAAAAAAAAAAAAAAAAAA', title: 'Local Cached Title', avatar: 'https://yt3.ggpht.com/local.jpg' }
  ]);
  const merged = Models.mergeCompactSyncPayload(device2, reassembled);
  assert.equal(merged.folders.length, 1);
  assert.equal(merged.folders[0].name, 'Технологии');
  assert.deepEqual(merged.folderChannels[folder.id], ['UCAAAAAAAAAAAAAAAAAAAAAA']);
  assert.equal(merged.channels['UCAAAAAAAAAAAAAAAAAAAAAA'].title, 'Local Cached Title');
  assert.equal(merged.autoRules.length, 1);
});

test('subfolders: hierarchy tree, cycle guard, descendant filtering, and reparenting on delete', () => {
  let state = Models.createDefaultState();
  const rootRes = Models.createFolder(state, { name: 'Dev', color: '#3ea6ff', icon: '💻' });
  state = rootRes.state;
  const childRes = Models.createFolder(state, {
    name: 'Frontend',
    color: '#00c853',
    icon: '🎨',
    parentId: rootRes.folder.id
  });
  state = childRes.state;
  const grandRes = Models.createFolder(state, {
    name: 'CSS',
    color: '#ffab00',
    icon: '📐',
    parentId: childRes.folder.id
  });
  state = grandRes.state;

  const tree = Models.getOrderedFolderTree(state);
  assert.deepEqual(
    tree.map((n) => [n.folder.name, n.depth]),
    [
      ['Dev', 0],
      ['Frontend', 1],
      ['CSS', 2]
    ]
  );

  // Attempting to set root's parentId to its grandchild must be ignored (cycle guard)
  const cycled = Models.updateFolder(state, rootRes.folder.id, { parentId: grandRes.folder.id });
  assert.equal(cycled.folders.find((f) => f.id === rootRes.folder.id).parentId, null);

  state = Models.upsertChannels(state, [
    { channelId: 'UCAAAAAAAAAAAAAAAAAAAAAA', handle: '@cssmaster', title: 'CSS Master' },
    { channelId: 'UCBBBBBBBBBBBBBBBBBBBBBB', handle: '@devroot', title: 'Dev Root' }
  ]);
  state = Models.moveChannelToFolder(state, 'UCAAAAAAAAAAAAAAAAAAAAAA', grandRes.folder.id);
  state = Models.moveChannelToFolder(state, 'UCBBBBBBBBBBBBBBBBBBBBBB', rootRes.folder.id);

  const lookup = Models.buildChannelMatchLookup(state);
  assert.equal(lookup.isCandidateInFolder({ handle: '@cssmaster' }, rootRes.folder.id), true);
  assert.equal(lookup.isCandidateInFolder({ handle: '@cssmaster' }, childRes.folder.id), true);
  assert.equal(lookup.isCandidateInFolder({ handle: '@devroot' }, childRes.folder.id), false);

  // Deleting middle child reparents CSS under Dev
  state = Models.deleteFolder(state, childRes.folder.id);
  const movedGrand = state.folders.find((f) => f.id === grandRes.folder.id);
  assert.equal(movedGrand.parentId, rootRes.folder.id);
});

test('channel mute, note, OPML/CSV export, and cloud sync preservation', () => {
  let state = Models.createDefaultState();
  const rootRes = Models.createFolder(state, { name: 'Tech & "Science"' });
  state = rootRes.state;
  const childRes = Models.createFolder(state, { name: 'AI', parentId: rootRes.folder.id });
  state = childRes.state;

  state = Models.upsertChannels(state, [
    {
      channelId: 'UCAAAAAAAAAAAAAAAAAAAAAA',
      handle: '@alpha',
      title: 'Alpha & Co',
      url: 'https://www.youtube.com/@alpha'
    }
  ]);
  state = Models.moveChannelToFolder(state, 'UCAAAAAAAAAAAAAAAAAAAAAA', childRes.folder.id);
  state = Models.setChannelMeta(state, 'UCAAAAAAAAAAAAAAAAAAAAAA', {
    muted: true,
    note: 'Check weekly, top episodes'
  });
  state = Models.updateSettings(state, {
    hideLiveAndPremieres: true,
    hideMutedInFeed: true
  });

  const lookup = Models.buildChannelMatchLookup(state);
  assert.equal(lookup.isCandidateMuted({ channelId: 'UCAAAAAAAAAAAAAAAAAAAAAA' }), true);

  const opml = Models.exportStateOpml(state);
  assert.ok(opml.includes('<opml version="2.0">'));
  assert.ok(opml.includes('Tech &amp; &quot;Science&quot;'));
  assert.ok(opml.includes('xmlUrl="https://www.youtube.com/feeds/videos.xml?channel_id=UCAAAAAAAAAAAAAAAAAAAAAA"'));

  const csv = Models.exportChannelsCsv(state);
  assert.ok(csv.startsWith('\uFEFFChannel Id,Channel Url,Channel Title,Folders,Muted,Note'));
  assert.ok(csv.includes('UCAAAAAAAAAAAAAAAAAAAAAA'));
  assert.ok(csv.includes('"Check weekly, top episodes"'));
  assert.ok(csv.includes(',1,'));

  // Cloud sync round-trip preserves parentId, muted, note, and new settings
  const compact = Models.buildCompactSyncPayload(state);
  const reassembled = Models.reassembleSyncChunks(Models.splitSyncChunks(compact));
  let remote = Models.createDefaultState();
  const synced = Models.mergeCompactSyncPayload(remote, reassembled);
  assert.equal(synced.folders.find((f) => f.id === childRes.folder.id).parentId, rootRes.folder.id);
  assert.equal(synced.channels['UCAAAAAAAAAAAAAAAAAAAAAA'].muted, true);
  assert.equal(synced.channels['UCAAAAAAAAAAAAAAAAAAAAAA'].note, 'Check weekly, top episodes');
  assert.equal(synced.settings.hideLiveAndPremieres, true);
  assert.equal(synced.settings.hideMutedInFeed, true);
});

test('color, icon, theme, semver, and GitHub repo helpers handle valid and edge inputs', () => {
  assert.equal(Models.FOLDER_COLORS.length, 20);
  assert.equal(Models.FOLDER_ICONS.length, 48);

  assert.equal(Models.normalizeFolderColor('#3EA6FF'), '#3ea6ff');
  assert.equal(Models.normalizeFolderColor('#f0a'), '#ff00aa');
  assert.equal(Models.normalizeFolderColor('not-a-color', '#123456'), '#123456');

  assert.equal(Models.normalizeFolderIcon('  🎮  '), '🎮');
  assert.equal(Models.normalizeFolderIcon('👨‍💻'), '👨‍💻');
  assert.equal(Models.normalizeFolderIcon('   ', '📂'), '📂');
  assert.equal(Models.normalizeFolderIcon(null), '📁');

  assert.equal(Models.resolveUiTheme('dark', true), 'dark');
  assert.equal(Models.resolveUiTheme('light', false), 'light');
  assert.equal(Models.resolveUiTheme('auto', true), 'light');
  assert.equal(Models.resolveUiTheme('auto', false), 'dark');
  assert.equal(Models.resolveUiTheme('invalid', true), 'dark');

  assert.equal(Models.normalizeGitHubRepo('octocat/TubeFolders'), 'octocat/TubeFolders');
  assert.equal(Models.normalizeGitHubRepo('https://github.com/octocat/TubeFolders.git'), 'octocat/TubeFolders');
  assert.equal(Models.normalizeGitHubRepo('https://github.com/octocat/TubeFolders/releases'), 'octocat/TubeFolders');
  assert.equal(Models.normalizeGitHubRepo('https://gitlab.com/a/b'), null);
  assert.equal(Models.normalizeGitHubRepo('just-owner'), null);

  assert.equal(Models.compareSemver('1.0.0', 'v1.2.0'), -1);
  assert.equal(Models.compareSemver('v1.10.0', '1.2.0'), 1);
  assert.equal(Models.compareSemver('1.0.0', 'v1.0.0'), 0);

  const up = Models.evaluateReleaseUpdate('1.0.0', {
    tag_name: 'v1.2.0',
    html_url: 'https://github.com/a/b/releases/tag/v1.2.0',
    zipball_url: 'https://api.github.com/repos/a/b/zipball/v1.2.0',
    assets: [{ name: 'TubeFolders-v1.2.0.zip', browser_download_url: 'https://github.com/a/b/releases/download/v1.2.0/TubeFolders-v1.2.0.zip' }],
    body: 'Changelog'
  });
  assert.equal(up.hasUpdate, true);
  assert.equal(up.latestVersion, '1.2.0');
  assert.ok(up.zipUrl.endsWith('TubeFolders-v1.2.0.zip'));

  const same = Models.evaluateReleaseUpdate('1.2.0', { tag_name: 'v1.2.0', html_url: 'https://x' });
  assert.equal(same.hasUpdate, false);
  assert.equal(Models.evaluateReleaseUpdate('1.0.0', null), null);

  const unsafeRelease = Models.evaluateReleaseUpdate('1.0.0', {
    tag_name: 'v1.5.0',
    html_url: 'javascript:alert(1)',
    zipball_url: 'data:text/html,evil',
    assets: [{ name: 'bad.zip', browser_download_url: 'javascript:evil()' }]
  });
  assert.equal(unsafeRelease.releaseUrl, '');
  assert.equal(unsafeRelease.zipUrl, '');
});

test('toggleChannelInFolder, reorderFolders, updateChannelActivity, and updateSettings', () => {
  let state = Models.createDefaultState();
  const f1 = Models.createFolder(state, { name: 'One', color: '#abc', icon: ' 🎯 ' });
  state = f1.state;
  const f2 = Models.createFolder(state, { name: 'Two' });
  state = f2.state;
  assert.equal(f1.folder.color, '#aabbcc');
  assert.equal(f1.folder.icon, '🎯');

  // Reorder folders
  state = Models.reorderFolders(state, [f2.folder.id, f1.folder.id]);
  assert.deepEqual(state.folders.map((f) => f.id), [f2.folder.id, f1.folder.id]);

  // Toggle channel in exclusive mode
  state = Models.toggleChannelInFolder(state, 'UCAAAAAAAAAAAAAAAAAAAAAA', f1.folder.id);
  assert.deepEqual(state.folderChannels[f1.folder.id], ['UCAAAAAAAAAAAAAAAAAAAAAA']);
  state = Models.toggleChannelInFolder(state, 'UCAAAAAAAAAAAAAAAAAAAAAA', f1.folder.id);
  assert.deepEqual(state.folderChannels[f1.folder.id], []);

  // Toggle channel in multiFolderMode
  state = Models.updateSettings(state, {
    multiFolderMode: true,
    uiTheme: 'auto',
    githubRepo: '  octo/tubefolders  ',
    language: 'ja-JP'
  });
  assert.equal(state.settings.uiTheme, 'auto');
  assert.equal(state.settings.githubRepo, 'octo/tubefolders');
  assert.equal(state.settings.language, 'ja');

  state = Models.toggleChannelInFolder(state, 'UCAAAAAAAAAAAAAAAAAAAAAA', f1.folder.id);
  state = Models.toggleChannelInFolder(state, 'UCAAAAAAAAAAAAAAAAAAAAAA', f2.folder.id);
  assert.deepEqual(Models.getChannelFolderIds(state, 'UCAAAAAAAAAAAAAAAAAAAAAA'), [f2.folder.id, f1.folder.id]);

  // updateChannelActivity tracks max timestamp safely
  state = Models.updateChannelActivity(state, { UCAAAAAAAAAAAAAAAAAAAAAA: 2000 });
  state = Models.updateChannelActivity(state, { UCAAAAAAAAAAAAAAAAAAAAAA: 1000 });
  assert.equal(state.channels.UCAAAAAAAAAAAAAAAAAAAAAA.lastVideoAt, 2000);
});

test('sanitizeAndMigrateState repairs malformed states and sync chunks guard errors', () => {
  const broken = {
    settings: { uiTheme: 'neon', language: 'xx', activeFilterFolderId: 'missing_fld', githubRepo: ' user/repo ' },
    folders: [
      { id: 'f1', name: 'A', parentId: 'f2', color: 'bad', icon: '' },
      { id: 'f2', name: 'B', parentId: 'f1', color: '#0f0', icon: '🚀' },
      { id: 'f1', name: 'Duplicate' },
      { id: '__proto__', name: 'Evil' }
    ],
    folderChannels: { f1: ['UCAAAAAAAAAAAAAAAAAAAAAA', 'UCAAAAAAAAAAAAAAAAAAAAAA'], nope: ['x'] },
    channels: {
      UCAAAAAAAAAAAAAAAAAAAAAA: { channelId: 'UCAAAAAAAAAAAAAAAAAAAAAA', title: 'Chan A' }
    },
    autoRules: [
      { id: 'r1', keyword: 'a', folderId: 'f1' },
      { id: 'r2', keyword: 'b', folderId: 'deleted' }
    ]
  };

  const clean = Models.sanitizeAndMigrateState(broken);
  assert.equal(clean.settings.uiTheme, 'dark');
  assert.equal(clean.settings.language, 'ru');
  assert.equal(clean.settings.activeFilterFolderId, null);
  assert.equal(clean.settings.githubRepo, 'user/repo');
  assert.equal(clean.folders.length, 2);
  assert.ok(/^#[0-9a-f]{6}$/.test(clean.folders[0].color));
  assert.equal(clean.folders[1].color, '#00ff00');
  assert.equal(clean.folders[0].icon, '📁');
  assert.equal(clean.autoRules.length, 1);
  assert.deepEqual(clean.folderChannels.f1, ['UCAAAAAAAAAAAAAAAAAAAAAA']);

  // Parse errors & chunk reassembly missing piece
  assert.throws(() => Models.parseImportJson('{bad'));
  assert.throws(() => Models.parseTakeoutCsv('bad'));
  assert.equal(Models.reassembleSyncChunks({ tfSyncMeta: { chunks: 2 }, tfSync_0: '{}' }), null);

  assert.deepEqual(
    Models.DONATE_WALLETS.map((w) => [w.id, w.network, w.address]),
    [
      ['btc', 'BTC', 'bc1q67htlnx5xslwwch5dqr6fngsarsan03mhvqez4'],
      ['eth', 'ETH', '0xC7Fc76915e8ffc8430278BFc743F562C088BaaF5'],
      ['usdt', 'TRX', 'TPDjNpzajhWBLVFXhTPGByCttB8aUYJ323']
    ]
  );
});


test('YouTube AI result import preserves existing memberships and adds review folder', () => {
  let state = Models.createDefaultState();
  const existing = Models.createFolder(state, { name: '기존 폴더' });
  state = Models.moveChannelToFolder(
    existing.state,
    'UCAAAAAAAAAAAAAAAAAAAAAA',
    existing.folder.id
  );

  const payload = {
    format: 'yt-sub-manager-ai-result-v1',
    groups: [
      { title: 'IT·컴퓨터·AI', members: ['UCAAAAAAAAAAAAAAAAAAAAAA', 'UCBBBBBBBBBBBBBBBBBBBBBB'] },
      { title: '음악', members: ['UCBBBBBBBBBBBBBBBBBBBBBB'] }
    ],
    review: ['UCCCCCCCCCCCCCCCCCCCCCC']
  };

  const result = Models.importFromText(state, JSON.stringify(payload), 'youtube-ai-result.json');
  assert.equal(result.format, 'youtube-ai-result');
  assert.equal(result.foldersAdded, 3);
  assert.equal(result.channelsAdded, 2);
  assert.equal(result.channelsTotal, 3);
  assert.equal(result.reviewChannels, 1);
  assert.equal(result.state.settings.multiFolderMode, true);

  const existingFolder = result.state.folders.find((f) => f.name === '기존 폴더');
  const itFolder = result.state.folders.find((f) => f.name === 'IT·컴퓨터·AI');
  const musicFolder = result.state.folders.find((f) => f.name === '음악');
  const reviewFolder = result.state.folders.find((f) => f.name === '검토 필요');

  assert.deepEqual(result.state.folderChannels[existingFolder.id], ['UCAAAAAAAAAAAAAAAAAAAAAA']);
  assert.deepEqual(result.state.folderChannels[itFolder.id], [
    'UCAAAAAAAAAAAAAAAAAAAAAA',
    'UCBBBBBBBBBBBBBBBBBBBBBB'
  ]);
  assert.deepEqual(result.state.folderChannels[musicFolder.id], ['UCBBBBBBBBBBBBBBBBBBBBBB']);
  assert.deepEqual(result.state.folderChannels[reviewFolder.id], ['UCCCCCCCCCCCCCCCCCCCCCC']);
});
