export const ADMIN_PREF_VERSION: number;
export const ALLOWED_PAGE_SIZES: readonly number[];

export const adminOptions: {
  readonly palette: {readonly site: string; readonly classic: string};
  readonly density: {readonly comfortable: string; readonly compact: string};
  readonly pageSize: {readonly '10': string; readonly '20': string; readonly '50': string; readonly '100': string};
  readonly refresh: {readonly normal: string; readonly slow: string; readonly manual: string};
  readonly home: {readonly overview: string; readonly users: string; readonly school: string; readonly submissions: string};
  readonly exportFormat: {readonly word: string; readonly markdown: string};
};

export type AdminPreferences = {
  [K in keyof typeof adminOptions]: keyof (typeof adminOptions)[K];
};

export const adminDefaults: AdminPreferences;

export function readAdminPreferences(raw: string | null): AdminPreferences;
export function serializeAdminPreferences(preferences: AdminPreferences): string;
export function resolvePageSize(rawSize: string | number | null | undefined, fallbackPageSize?: string): number;
