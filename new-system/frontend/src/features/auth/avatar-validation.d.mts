export const AVATAR_ACCEPT: string;
export const AVATAR_MAX_BYTES: number;
export const AVATAR_WEBP_MAX_BYTES: number;
export const ANNOUNCEMENT_IMAGE_ACCEPT: string;
export const ANNOUNCEMENT_IMAGE_MAX_BYTES: number;
export const ANNOUNCEMENT_IMAGE_MAX_COUNT: number;
export const DEFAULT_AVATAR_COUNT: number;

export interface FileValidationResult {
  ok: boolean;
  message: string;
}

export function validateAvatarFile(file: {name?: string; type?: string; size?: number} | null | undefined): FileValidationResult;
export function validateAnnouncementImageFile(file: {name?: string; type?: string; size?: number} | null | undefined): FileValidationResult;
export function defaultAvatarPalette(seed?: string | null): number;
export function defaultAvatarVariant(seed?: string | null): number;
