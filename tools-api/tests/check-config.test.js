import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {missingSettings, parseJsonc} from '../scripts/check-config.mjs';

const source = name => fileURLToPath(new URL(`../${name}`, import.meta.url));
const text = readFileSync(source('wrangler.example.jsonc'), 'utf8');
const template = parseJsonc(text);
const filled = () => parseJsonc(text.replace(/REPLACE_\w+/g, 'filled-in'));

test('comments and trailing commas go, and strings that look like them stay', () => {
  assert.deepEqual(parseJsonc('{"cron": "*/5 * * * *", /* x */ "url": "https://a.test", // y\n "s": "a,}", "n": [1, 2,],}'),
    {cron: '*/5 * * * *', url: 'https://a.test', s: 'a,}', n: [1, 2]});
});

test('a complete configuration passes, extra settings included', () => {
  assert.deepEqual(missingSettings(template, {...filled(), account_id: 'x'}), []);
});

test('the settings that were once lost are each named', () => {
  const config = filled();
  delete config.vars;
  delete config.routes;
  config.triggers.crons = ['0 * * * *'];
  const problems = missingSettings(template, config);
  assert.equal(problems.length, 3);
  for (const expected of [/^vars is missing/, /^routes is missing/, /^triggers\.crons .*0 8 \* \* \*/]) {
    assert.ok(problems.some(problem => expected.test(problem)), String(expected));
  }
});

test('an unfilled placeholder and a changed value are refused without printing the real value', () => {
  assert.ok(missingSettings(template, template).some(problem => /^vars\.CLOUDFLARE_ACCOUNT_ID is not filled in/.test(problem)));
  const problems = missingSettings(template, {...filled(), name: 'private-value'});
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^name differs/);
  assert.doesNotMatch(problems[0], /private-value/);
});

test('the command stops a deploy and is the first thing a deploy runs', t => {
  const root = mkdtempSync(join(tmpdir(), 'check-config-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  mkdirSync(join(root, 'scripts'));
  copyFileSync(source('scripts/check-config.mjs'), join(root, 'scripts/check-config.mjs'));
  writeFileSync(join(root, 'wrangler.example.jsonc'), text);
  const run = () => spawnSync(process.execPath, [join(root, 'scripts/check-config.mjs')], {encoding: 'utf8'});

  const absent = run();
  assert.equal(absent.status, 1);
  assert.match(absent.stderr, /wrangler\.jsonc could not be read/);
  writeFileSync(join(root, 'wrangler.jsonc'), JSON.stringify(filled()));
  assert.equal(run().status, 0);

  const {predeploy} = JSON.parse(readFileSync(source('package.json'), 'utf8')).scripts;
  assert.ok(predeploy.startsWith('node scripts/check-config.mjs && '));
});
