export const AVATAR_ACCEPT = 'image/png,image/jpeg,image/webp';
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_WEBP_MAX_BYTES = 1024 * 1024;

export const ANNOUNCEMENT_IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif';
export const ANNOUNCEMENT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const ANNOUNCEMENT_IMAGE_MAX_COUNT = 4;

const AVATAR_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const AVATAR_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp']);

const ANNOUNCEMENT_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const ANNOUNCEMENT_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);

function extensionOf(name) {
  if (typeof name !== 'string') return '';
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot + 1).trim().toLowerCase() : '';
}

function isSvgFile(type, ext) {
  return type === 'image/svg+xml' || ext === 'svg';
}

export function validateAvatarFile(file) {
  if (!file || typeof file.size !== 'number' || file.size <= 0) {
    return {ok: false, message: '请选择需要上传的头像图片。'};
  }
  const type = typeof file.type === 'string' ? file.type.trim().toLowerCase() : '';
  const ext = extensionOf(file.name);
  if (isSvgFile(type, ext)) {
    return {ok: false, message: '出于安全考虑，头像不支持 SVG 格式，请改用 PNG、JPG 或 WebP。'};
  }
  const allowedType = type ? AVATAR_MIME_TYPES.has(type) : AVATAR_EXTENSIONS.has(ext);
  const allowedExt = !ext || AVATAR_EXTENSIONS.has(ext);
  if (!allowedType || !allowedExt) {
    return {ok: false, message: '头像仅支持 PNG、JPG 和 WebP 图片。'};
  }
  if (file.size > AVATAR_MAX_BYTES) {
    return {ok: false, message: '头像图片不能超过 2 MB，请压缩后重试。'};
  }
  const isWebp = type === 'image/webp' || ext === 'webp';
  if (isWebp && file.size > AVATAR_WEBP_MAX_BYTES) {
    return {ok: false, message: 'WebP 头像最大为 1 MB，请压缩后重试或改用 PNG、JPG。'};
  }
  return {ok: true, message: ''};
}

export function validateAnnouncementImageFile(file) {
  if (!file || typeof file.size !== 'number' || file.size <= 0) {
    return {ok: false, message: '请选择需要上传的公告图片。'};
  }
  const type = typeof file.type === 'string' ? file.type.trim().toLowerCase() : '';
  const ext = extensionOf(file.name);
  if (isSvgFile(type, ext)) {
    return {ok: false, message: '出于安全考虑，公告配图不支持 SVG 格式，请改用 PNG、JPG、WebP 或 GIF。'};
  }
  const allowedType = type ? ANNOUNCEMENT_MIME_TYPES.has(type) : ANNOUNCEMENT_EXTENSIONS.has(ext);
  const allowedExt = !ext || ANNOUNCEMENT_EXTENSIONS.has(ext);
  if (!allowedType || !allowedExt) {
    return {ok: false, message: '公告配图仅支持 PNG、JPG、WebP 和 GIF 图片。'};
  }
  if (file.size > ANNOUNCEMENT_IMAGE_MAX_BYTES) {
    return {ok: false, message: '单张公告配图不能超过 5 MB，请压缩后重试。'};
  }
  return {ok: true, message: ''};
}

export const DEFAULT_AVATAR_COUNT = 8;

function hashSeed(seed) {
  const input = typeof seed === 'string' && seed.trim() ? seed.trim() : 'codesomething';
  let hash = 2166136261;
  for (const ch of input) {
    hash ^= ch.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

export function defaultAvatarPalette(seed) {
  return hashSeed(seed) % 6;
}

export function defaultAvatarVariant(seed) {
  return hashSeed(seed) % DEFAULT_AVATAR_COUNT;
}
