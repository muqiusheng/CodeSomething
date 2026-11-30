import assert from 'node:assert/strict';
import test from 'node:test';
import {avatarInitial, inspectPassword, validateUsername} from '../../src/features/auth/account-validation.mjs';

test('validateUsername accepts Chinese characters and visible symbols while rejecting @, spaces and control chars', () => {
  for (const name of ['码农_#1!', '小王.dev+2', '☆学习★', 'ab', '  码起步~2026  ']) {
    const result = validateUsername(name);
    assert.equal(result.valid, true, name);
    assert.equal(result.error, '');
  }

  assert.equal(validateUsername('a').valid, false);
  assert.equal(validateUsername('a'.repeat(33)).valid, false);
  assert.equal(validateUsername('user@example.com').valid, false);
  assert.equal(validateUsername('has space').valid, false);
  assert.equal(validateUsername('line\nbreak').valid, false);
  assert.equal(validateUsername('ctrl\u0007char').valid, false);
});

test('inspectPassword checks 9-char min, 24-char max, non-blank and confirmation match', () => {
  assert.equal(inspectPassword('short', 'short').minLengthOk, false);
  assert.equal(inspectPassword('         ', '         ').hasNonBlank, false);
  assert.equal(inspectPassword('ValidPass123', 'ValidPass124').matchOk, false);
  assert.match(inspectPassword('ValidPass123', 'ValidPass124').error, /不一致/);

  const ok = inspectPassword('ValidPass123', 'ValidPass123');
  assert.equal(ok.allValid, true);
  assert.equal(ok.error, '');

  const max24 = '密'.repeat(24);
  assert.equal(inspectPassword(max24, max24).allValid, true);

  const over24 = 'a'.repeat(25);
  const overRes = inspectPassword(over24, over24);
  assert.equal(overRes.maxLengthOk, false);
  assert.doesNotMatch(overRes.error, /字节/);
});

test('avatarInitial extracts whole Unicode code points safely', () => {
  assert.equal(avatarInitial('码起步'), '码');
  assert.equal(avatarInitial('#dev'), '#');
  assert.equal(avatarInitial('🚀learner'), '🚀');
  assert.equal(avatarInitial('   alice'), 'A');
  assert.equal(avatarInitial(''), 'C');
});
