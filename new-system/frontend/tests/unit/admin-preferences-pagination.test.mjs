import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADMIN_PREF_VERSION,
  adminDefaults,
  adminOptions,
  readAdminPreferences,
  resolvePageSize,
  serializeAdminPreferences,
} from '../../src/features/admin/admin-preferences-state.mjs';

test('admin preferences default pageSize to 10 and include 10/20/50/100 options', () => {
  assert.equal(adminDefaults.pageSize, '10');
  assert.deepEqual(Object.keys(adminOptions.pageSize), ['10', '20', '50', '100']);
  assert.equal(readAdminPreferences(null).pageSize, '10');
});

test('legacy v1 preference with pageSize=20 migrates smoothly to 10 while keeping explicit v2=20', () => {
  const legacy = JSON.stringify({palette: 'classic', density: 'compact', pageSize: '20', refresh: 'slow'});
  const migrated = readAdminPreferences(legacy);
  assert.equal(migrated.pageSize, '10');
  assert.equal(migrated.palette, 'classic');
  assert.equal(migrated.density, 'compact');

  const v2Saved = serializeAdminPreferences({...adminDefaults, pageSize: '20'});
  const parsedV2 = JSON.parse(v2Saved);
  assert.equal(parsedV2.prefVersion, ADMIN_PREF_VERSION);
  assert.equal(readAdminPreferences(v2Saved).pageSize, '20');
});

test('resolvePageSize accepts valid choices and falls back cleanly', () => {
  assert.equal(resolvePageSize('50', '10'), 50);
  assert.equal(resolvePageSize('100', '10'), 100);
  assert.equal(resolvePageSize('999', '10'), 10);
  assert.equal(resolvePageSize(null, '20'), 20);
  assert.equal(resolvePageSize('invalid', 'invalid'), 10);
});
