// Stops a deploy whose wrangler.jsonc has lost something the template has.
//
// wrangler.jsonc is ignored by Git and is what actually runs, so a setting
// missing from it is removed from the live Worker by the next deploy, silently.
// That is how storage reporting and the quarterly backup once stopped.
// Everything in wrangler.example.jsonc must be in the real file with the same
// value; a REPLACE_ placeholder must have been filled in. Extra settings in the
// real file are fine. Messages name the setting and never print its real value.
import {readFileSync, realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

// Comments and trailing commas out, strings untouched: a cron such as "*/5 * * * *"
// and a URL both contain what would otherwise read as a comment.
export const parseJsonc = text => JSON.parse(text
  .replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_, string) => string ?? '')
  .replace(/("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g, (_, string) => string ?? ''));

const isPlaceholder = value => typeof value === 'string' && value.startsWith('REPLACE_');
const isObject = value => value !== null && typeof value === 'object';

export function missingSettings(template, actual, path = '') {
  if (isPlaceholder(template)) {
    return typeof actual === 'string' && actual.trim() && !isPlaceholder(actual) ? [] : [`${path} is not filled in`];
  }
  if (actual === undefined) return [`${path} is missing`];
  if (Array.isArray(template)) {
    if (!Array.isArray(actual)) return [`${path} should be a list`];
    return template.flatMap(entry => actual.some(item => !missingSettings(entry, item).length)
      ? [] : [`${path} has no entry matching ${JSON.stringify(entry)}`]);
  }
  if (isObject(template)) {
    if (!isObject(actual) || Array.isArray(actual)) return [`${path} should be a group of settings`];
    return Object.entries(template).flatMap(([key, value]) =>
      missingSettings(value, actual[key], path ? `${path}.${key}` : key));
  }
  return template === actual ? [] : [`${path} differs from the template's ${JSON.stringify(template)}`];
}

export function checkConfig(directory) {
  const read = name => {
    let text;
    try { text = readFileSync(new URL(name, directory), 'utf8'); } catch { return {problem: `${name} could not be read`}; }
    try { return {value: parseJsonc(text)}; } catch { return {problem: `${name} is not valid JSONC`}; }
  };
  const template = read('wrangler.example.jsonc'), actual = read('wrangler.jsonc');
  const unreadable = [template.problem, actual.problem].filter(Boolean);
  return unreadable.length ? unreadable : missingSettings(template.value, actual.value);
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const problems = checkConfig(new URL('../', import.meta.url));
  if (problems.length) {
    console.error(`Deploy stopped: tools-api/wrangler.jsonc does not match wrangler.example.jsonc.\n${problems.map(problem => `  - ${problem}`).join('\n')}`);
    process.exitCode = 1;
  } else console.log('wrangler.jsonc has every setting in the template.');
}
