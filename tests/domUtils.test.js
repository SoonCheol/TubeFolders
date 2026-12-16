const test = require('node:test');
const assert = require('node:assert/strict');
const DomUtils = require('../src/content/domUtils');

test('extractVideoIdFromUrl handles watch, shorts, live, and invalid URLs', () => {
  assert.equal(DomUtils.extractVideoIdFromUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(DomUtils.extractVideoIdFromUrl('/watch?v=abc123XYZ&list=WL&index=2'), 'abc123XYZ');
  assert.equal(DomUtils.extractVideoIdFromUrl('https://www.youtube.com/shorts/short_12345?feature=share'), 'short_12345');
  assert.equal(DomUtils.extractVideoIdFromUrl('/live/live_987654'), 'live_987654');

  assert.equal(DomUtils.extractVideoIdFromUrl('https://www.youtube.com/@channel'), null);
  assert.equal(DomUtils.extractVideoIdFromUrl('/watch?v=abc'), null);
  assert.equal(DomUtils.extractVideoIdFromUrl(''), null);
  assert.equal(DomUtils.extractVideoIdFromUrl(null), null);
});

test('parseDurationSeconds parses mm:ss and hh:mm:ss and rejects non-durations', () => {
  assert.equal(DomUtils.parseDurationSeconds('0:45'), 45);
  assert.equal(DomUtils.parseDurationSeconds('4:32'), 272);
  assert.equal(DomUtils.parseDurationSeconds(' 12:00 '), 720);
  assert.equal(DomUtils.parseDurationSeconds('1:02:03'), 3723);
  assert.equal(DomUtils.parseDurationSeconds('100:00'), 6000);

  assert.equal(DomUtils.parseDurationSeconds('LIVE'), null);
  assert.equal(DomUtils.parseDurationSeconds('UPCOMING'), null);
  assert.equal(DomUtils.parseDurationSeconds('SHORTS'), null);
  assert.equal(DomUtils.parseDurationSeconds('1:2:3:4'), null);
  assert.equal(DomUtils.parseDurationSeconds(''), null);
  assert.equal(DomUtils.parseDurationSeconds(null), null);
});
