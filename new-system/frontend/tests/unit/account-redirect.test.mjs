import assert from 'node:assert/strict';
import test from 'node:test';
import {safeDestination} from '../../src/features/auth/safe-destination.ts';
import {logout} from '../../src/api/auth-api.ts';

test('a password reset cannot loop back to recovery, across roles or off-site', () => {
  globalThis.window = {location:{origin:'http://localhost'}};
  try {
    assert.equal(safeDestination('/forgot-password?redirect=/learn','ROLE_STUDENT'),'/learn');
    assert.equal(safeDestination('/forgot-password','ROLE_ADMIN'),'/admin');
    assert.equal(safeDestination('/admin/users','ROLE_STUDENT'),'/learn');
    assert.equal(safeDestination('//example.test'),'/learn');
    assert.equal(safeDestination('/settings#account','ROLE_STUDENT'),'/settings#account');
  } finally { delete globalThis.window; }
});

test('logout returns to the public landing page and notifies open tabs', async () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  const originalStorage = globalThis.localStorage;
  const stored = new Map();
  const replaced = [];
  const requests = [];
  globalThis.localStorage = {
    getItem: key => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value),
  };
  globalThis.window = {
    location: {
      origin: 'http://localhost',
      replace: url => replaced.push(url),
    },
  };
  globalThis.fetch = async (url, init) => {
    requests.push({url, method: init?.method});
    return new Response('{}', {status: 200, headers: {'Content-Type': 'application/json'}});
  };
  try {
    await logout();
    assert.deepEqual(requests, [{url: '/api/v1/auth/logout', method: 'POST'}]);
    assert.deepEqual(replaced, ['/']);
    assert.match(stored.get('codesomething-auth-session') || '', /^logout:/);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
    if (originalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = originalStorage;
  }
});
