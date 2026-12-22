const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const I18n = require('../src/shared/i18n');
const Models = require('../src/shared/models');

function extractPlaceholders(str) {
  const matches = String(str).match(/\{[a-zA-Z0-9_]+\}/g) || [];
  return matches.slice().sort();
}

function collectJsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) collectJsFiles(p, out);
    else if (p.endsWith('.js')) out.push(p);
  }
  return out;
}

test('all 14 popular languages exist in DICT with identical keys, placeholders, and clean wording', () => {
  assert.equal(I18n.LANGUAGES.length, 14);
  const baseKeys = Object.keys(I18n.DICT.ru).sort();
  const forbidden = /(бесплат|100%|\bfree\b|kostenlos|gratuit|gratuito|ücretsiz|darmow|безкоштов|無料|무료|免费|मुफ़्त)/i;

  for (const { code } of I18n.LANGUAGES) {
    const dict = I18n.DICT[code];
    assert.ok(dict, `Missing DICT entry for ${code}`);
    const langKeys = Object.keys(dict).sort();
    assert.deepEqual(langKeys, baseKeys, `Key mismatch in language ${code}`);

    for (const k of baseKeys) {
      assert.equal(typeof dict[k], 'string', `Expected string for ${code}.${k}`);
      assert.ok(dict[k].trim().length > 0, `Empty translation for ${code}.${k}`);
      assert.equal(forbidden.test(dict[k]), false, `Forbidden wording in ${code}.${k}: ${dict[k]}`);
      assert.deepEqual(
        extractPlaceholders(dict[k]),
        extractPlaceholders(I18n.DICT.ru[k]),
        `Placeholder mismatch for ${code}.${k}`
      );
    }
  }
});

test('normalizeLang, getLang, t() interpolation, and starter presets work across all 14 languages', () => {
  const localeMappings = [
    ['ru-RU', 'ru'],
    ['en-US', 'en'],
    ['en-GB', 'en'],
    ['es-419', 'es'],
    ['pt-BR', 'pt'],
    ['pt_PT', 'pt'],
    ['de-DE', 'de'],
    ['fr-FR', 'fr'],
    ['it-IT', 'it'],
    ['tr-TR', 'tr'],
    ['pl-PL', 'pl'],
    ['uk-UA', 'uk'],
    ['ja-JP', 'ja'],
    ['ko-KR', 'ko'],
    ['zh_CN', 'zh'],
    ['zh-TW', 'zh'],
    ['hi-IN', 'hi'],
    ['xx-UNKNOWN', 'ko']
  ];
  for (const [input, expected] of localeMappings) {
    assert.equal(I18n.normalizeLang(input), expected);
  }

  const sampleParams = {
    count: 7,
    name: 'Test',
    shown: 3,
    total: 10,
    folders: 2,
    channels: 5,
    time: '12:00',
    date: '2026-12-16',
    version: '1.2.0',
    current: '1.0.0',
    error: 'ERR'
  };

  for (const { code } of I18n.LANGUAGES) {
    let state = Models.createDefaultState();
    state = Models.updateSettings(state, { language: code });
    const sanitized = Models.sanitizeAndMigrateState(state);
    assert.equal(sanitized.settings.language, code);
    assert.equal(I18n.getLang(sanitized.settings), code);

    for (const key of Object.keys(I18n.DICT[code])) {
      const rendered = I18n.t(code, key, sampleParams);
      assert.ok(rendered.length > 0);
      assert.equal(/\{[a-zA-Z0-9_]+\}/.test(rendered), false, `Unreplaced placeholder in ${code}.${key}: ${rendered}`);
    }

    const starter = Models.applyStarterFolders(sanitized, code);
    assert.equal(starter.createdCount, Models.STARTER_PRESETS.length);

    const rules = Models.createSuggestedAutoRules(starter.state);
    assert.equal(rules.addedCount, Models.STARTER_PRESETS.length);
  }
});

test('all t() literal keys used in src/ exist in DICT and all _locales files are valid', () => {
  const srcRoot = path.join(__dirname, '..', 'src');
  const i18nFile = path.join(srcRoot, 'shared', 'i18n.js');
  const jsFiles = collectJsFiles(srcRoot).filter((f) => f !== i18nFile);

  for (const file of jsFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const re = /\bt\s*\(\s*[^,]+,\s*'([^']+)'/g;
    let m;
    while ((m = re.exec(content)) !== null) {
      for (const { code } of I18n.LANGUAGES) {
        assert.ok(
          I18n.DICT[code][m[1]] !== undefined,
          `Missing translation key "${m[1]}" (referenced in ${path.basename(file)}) for language ${code}`
        );
      }
    }
  }

  const localesRoot = path.join(__dirname, '..', '_locales');
  const localeDirs = fs.readdirSync(localesRoot);
  assert.equal(localeDirs.length, 15);
  const forbidden = /(бесплат|100%|\bfree\b|kostenlos|gratuit|gratuito|ücretsiz|darmow|безкоштов|無料|무료|免费|मुफ़्त)/i;

  for (const dir of localeDirs) {
    const json = JSON.parse(fs.readFileSync(path.join(localesRoot, dir, 'messages.json'), 'utf8'));
    assert.ok(json.extName && typeof json.extName.message === 'string' && json.extName.message.trim().length > 0);
    assert.ok(json.extDescription && typeof json.extDescription.message === 'string' && json.extDescription.message.trim().length > 0);
    assert.equal(forbidden.test(json.extName.message), false, `Forbidden wording in _locales/${dir} extName`);
    assert.equal(forbidden.test(json.extDescription.message), false, `Forbidden wording in _locales/${dir} extDescription`);
  }
});
