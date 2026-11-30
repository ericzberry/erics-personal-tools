// UI-66: the popup is drawn, not left to the browser's own controls.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');

test('the on/off control is a switch, never a bare checkbox', () => {
  const html = src('popup.html');
  for (const input of html.match(/<input\b[^>]*type="checkbox"[^>]*>/g) || []) {
    assert.match(input, /role="switch"/, input);
  }
  assert.match(src('popup.css'), /\.switch\s*\{[^}]*appearance:\s*none/);
});

test('native time fields are hidden under their chips', () => {
  assert.doesNotMatch(src('popup.html'), /type="time"/);
  assert.match(src('popup.css'), /\.chip input\s*\{[^}]*opacity:\s*0/);
});

test('the settings page follows the same rules, and the popup only links to it', () => {
  const settings = src('settings.html');
  for (const input of settings.match(/<input\b[^>]*type="checkbox"[^>]*>/g) || []) assert.match(input, /role="switch"/, input);
  assert.doesNotMatch(settings, /type="time"/);
  assert.doesNotMatch(src('popup.html'), /id="sites"/);
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'manifest.json'), 'utf8'));
  assert.equal(manifest.options_ui.page, 'src/settings.html');
});

test('every script a page or the manifest names exists', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'manifest.json'), 'utf8'));
  const files = manifest.content_scripts.flatMap((c) => c.js.concat(c.css || []));
  for (const page of ['popup.html', 'settings.html', 'pause.html']) {
    for (const [, f] of src(page).matchAll(/src="([^"]+\.js)"/g)) files.push(`src/${f}`);
  }
  for (const f of files) assert.ok(fs.existsSync(path.join(__dirname, '..', f)), f);
});
