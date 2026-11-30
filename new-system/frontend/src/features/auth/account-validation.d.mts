export interface UsernameValidation {
  valid: boolean;
  trimmed: string;
  count: number;
  error: string;
}

export interface PasswordInspection {
  minLengthOk: boolean;
  maxLengthOk: boolean;
  hasNonBlank: boolean;
  matchOk: boolean;
  allValid: boolean;
  charCount: number;
  error: string;
}

export function validateUsername(raw: string): UsernameValidation;
export function inspectPassword(password: string, confirm?: string): PasswordInspection;
export function avatarInitial(username?: string | null): string;
