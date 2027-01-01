// This module runs only inside the disposable, unlocked mobile frame.
let token = '';
export function assertMobileAccess() {
  if (!token || parent === window || !parent.mobileAccessAllowed?.()) throw Error('Unlock the mobile app first.');
}
export function initialize(value) { token = value; }
export const mobileCredentials = {
  async get() { assertMobileAccess(); return token; },
  async set(value) { assertMobileAccess(); if (value !== token) throw Error('Disconnect this device before changing its access token.'); },
  async remove() { assertMobileAccess(); token = ''; parent.postMessage({type: 'mobile-disconnected'}, location.origin); }
};
export async function mobileRequest(value, path, {method = 'GET', value: body, timeoutMs = 30000} = {}) {
  assertMobileAccess();
  if (!token || value !== token) throw Error('Unlock the mobile app first.');
  if (!/^\/(health|v1\/)/.test(path)) throw Error('Unknown mobile request.');
  const response = await fetch(path, {
    method, headers: {Authorization: `Bearer ${token}`, ...(body === undefined ? {} : {'Content-Type': 'application/json'})},
    body: body === undefined ? undefined : JSON.stringify(body), credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(timeoutMs)
  });
  assertMobileAccess();
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw Object.assign(Error(response.status === 401 ? 'Your access token was rejected. Check your connection credentials.' : data.error || 'Cloud access is unavailable. Try again.'), {status: response.status});
  }
  const result = await response.json();
  assertMobileAccess();
  return result;
}

// A document goes up as itself rather than as JSON, for the same reason it does
// on the desktop: base64 in a record body would not fit. Every guard the JSON
// path has still applies - the frame must be unlocked before and after.
export async function mobileUpload(value, path, {file, timeoutMs = 120000} = {}) {
  assertMobileAccess();
  if (!token || value !== token) throw Error('Unlock the mobile app first.');
  if (!/^\/v1\//.test(path)) throw Error('Unknown mobile request.');
  const response = await fetch(path, {
    method: 'POST', headers: {Authorization: `Bearer ${token}`, 'Content-Type': file.type || 'application/octet-stream'},
    body: file, credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(timeoutMs)
  });
  assertMobileAccess();
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw Object.assign(Error(response.status === 401 ? 'Your access token was rejected. Check your connection credentials.' : data.error || 'The upload did not complete. Try filing it again.'), {status: response.status});
  }
  const result = await response.json();
  assertMobileAccess();
  return result;
}

// A document comes down as itself, under the name the Worker gives it, so a
// trust agreement in Drive can be read on the phone the way a picked file is.
export async function mobileDownload(value, path, {name = 'document', timeoutMs = 120000} = {}) {
  assertMobileAccess();
  if (!token || value !== token) throw Error('Unlock the mobile app first.');
  if (!/^\/v1\//.test(path)) throw Error('Unknown mobile request.');
  const response = await fetch(path, {headers: {Authorization: `Bearer ${token}`}, credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(timeoutMs)});
  assertMobileAccess();
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw Object.assign(Error(response.status === 401 ? 'Your access token was rejected. Check your connection credentials.' : data.error || 'The document did not arrive. Try again.'), {status: response.status});
  }
  const given = /filename\*=UTF-8''([^;]+)/.exec(response.headers.get('Content-Disposition') || '')?.[1];
  const file = new File([await response.blob()], given ? decodeURIComponent(given) : name, {type: response.headers.get('Content-Type') || ''});
  assertMobileAccess();
  return file;
}

export function protectedStore(store) {
  return Object.fromEntries(['read','write','remove'].map(method => [method, async (...args) => {
    assertMobileAccess();
    const result = await store[method](...args);
    assertMobileAccess();
    return result;
  }]));
}
