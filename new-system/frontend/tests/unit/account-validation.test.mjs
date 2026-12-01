import assert from 'node:assert/strict';
import test from 'node:test';
import {avatarInitial, inspectCodeEmail, inspectPassword, suggestCodeEmail, validateUsername} from '../../src/features/auth/account-validation.mjs';

test('domain corrections cover common domestic and international providers without guessing for unrelated domains', () => {
  for (const [domain, expected] of [
    ['foxmial.com', 'foxmail.com'], ['yeha.net', 'yeah.net'], ['189.con', '189.cn'],
    ['outlok.cm', 'outlook.com'], ['yahho.com', 'yahoo.com'], ['icluod.com', 'icloud.com'],
    ['protom.me', 'proton.me'], ['fastmial.com', 'fastmail.com'],
  ]) {
    assert.equal(suggestCodeEmail(`Name+tag@${domain}`), `Name+tag@${expected}`);
  }
  for (const domain of ['live.com', 'pm.me', 'gmail.com', 'yahoo.co.jp', 'soporielelem.ne', 'school.example.edu.cn']) {
    assert.equal(suggestCodeEmail(`name@${domain}`), '');
  }
});

test('inspectCodeEmail rejects malformed addresses and offers corrections for common domain typos', () => {
  for (const address of ['learner', 'learner@qq', 'a..b@example.com', 'learner@-example.com', 'a'.repeat(65) + '@example.com']) {
    assert.ok(inspectCodeEmail(address).error, address);
  }
  for (const [address, correction] of [
    ['  Learner+test@GMIAL.COM  ', 'Learner+test@gmail.com'],
    ['qiusheng@gmil.cm', 'qiusheng@gmail.com'],
    ['qiusheng@gmail.cm', 'qiusheng@gmail.com'],
    ['123@qq.con', '123@qq.com'],
  ]) {
    const result = inspectCodeEmail(address);
    assert.equal(result.email, address.trim());
    assert.match(result.error, /邮箱域名/);
    assert.equal(result.suggestion, correction);
  }
  assert.deepEqual(inspectCodeEmail('Learner@school.example.edu.cn'), {
    email: 'Learner@school.example.edu.cn', error: '', suggestion: '',
  });
  assert.equal(inspectCodeEmail('learner@campus.example.cm').error, '');
  assert.equal(inspectCodeEmail('learner@gmil.cm', false).error, '');
});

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
