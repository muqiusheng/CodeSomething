import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AVATAR_MAX_BYTES,
  AVATAR_WEBP_MAX_BYTES,
  ANNOUNCEMENT_IMAGE_MAX_BYTES,
  DEFAULT_AVATAR_COUNT,
  defaultAvatarPalette,
  defaultAvatarVariant,
  validateAnnouncementImageFile,
  validateAvatarFile,
} from '../../src/features/auth/avatar-validation.mjs';

test('validateAvatarFile accepts PNG/JPEG/WebP within limits and rejects SVG or oversized files', () => {
  assert.equal(validateAvatarFile({name: 'me.png', type: 'image/png', size: 120_000}).ok, true);
  assert.equal(validateAvatarFile({name: 'me.jpg', type: 'image/jpeg', size: AVATAR_MAX_BYTES}).ok, true);
  assert.equal(validateAvatarFile({name: 'me.webp', type: 'image/webp', size: AVATAR_WEBP_MAX_BYTES}).ok, true);

  assert.equal(validateAvatarFile({name: 'bad.svg', type: 'image/svg+xml', size: 1024}).ok, false);
  assert.equal(validateAvatarFile({name: 'bad.svg', type: '', size: 1024}).ok, false);
  assert.equal(validateAvatarFile({name: 'anim.gif', type: 'image/gif', size: 1024}).ok, false);
  assert.equal(validateAvatarFile({name: 'empty.png', type: 'image/png', size: 0}).ok, false);
  assert.equal(validateAvatarFile({name: 'big.png', type: 'image/png', size: AVATAR_MAX_BYTES + 1}).ok, false);
  assert.equal(validateAvatarFile({name: 'big.webp', type: 'image/webp', size: AVATAR_WEBP_MAX_BYTES + 1}).ok, false);
});

test('validateAnnouncementImageFile accepts PNG/JPEG/WebP/GIF up to 5MB and rejects SVG', () => {
  assert.equal(validateAnnouncementImageFile({name: 'shot.png', type: 'image/png', size: 1024}).ok, true);
  assert.equal(validateAnnouncementImageFile({name: 'demo.gif', type: 'image/gif', size: ANNOUNCEMENT_IMAGE_MAX_BYTES}).ok, true);
  assert.equal(validateAnnouncementImageFile({name: 'vector.svg', type: 'image/svg+xml', size: 512}).ok, false);
  assert.equal(validateAnnouncementImageFile({name: 'huge.jpg', type: 'image/jpeg', size: ANNOUNCEMENT_IMAGE_MAX_BYTES + 1}).ok, false);
});

test('defaultAvatarPalette and defaultAvatarVariant produce deterministic indexes', () => {
  const a = defaultAvatarPalette('alice');
  const b = defaultAvatarPalette('alice');
  assert.equal(a, b);
  assert.ok(Number.isInteger(a) && a >= 0 && a < 6);
  const empty = defaultAvatarPalette('');
  assert.ok(Number.isInteger(empty) && empty >= 0 && empty < 6);

  assert.equal(DEFAULT_AVATAR_COUNT, 8);
  const v1 = defaultAvatarVariant('demo_student_1');
  const v2 = defaultAvatarVariant('demo_student_1');
  assert.equal(v1, v2);
  assert.ok(Number.isInteger(v1) && v1 >= 0 && v1 < DEFAULT_AVATAR_COUNT);
  const vEmpty = defaultAvatarVariant('');
  assert.ok(Number.isInteger(vEmpty) && vEmpty >= 0 && vEmpty < DEFAULT_AVATAR_COUNT);
});
