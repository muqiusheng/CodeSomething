import assert from 'node:assert/strict';
import test from 'node:test';
import {safeDestination} from '../../src/features/auth/safe-destination.ts';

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
