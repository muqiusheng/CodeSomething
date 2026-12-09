import type {CanvasThemePalette} from './types';

const COLOR_VAR_NAMES = [
  '--canvas',
  '--surface',
  '--surface-muted',
  '--surface-elevated',
  '--text',
  '--text-secondary',
  '--muted',
  '--border',
  '--border-strong',
  '--primary',
  '--primary-soft',
  '--primary-ink',
  '--on-primary',
  '--secondary',
  '--secondary-soft',
  '--secondary-ink',
  '--accent',
  '--accent-soft',
  '--accent-ink',
  '--info',
  '--info-soft',
  '--info-ink',
  '--success',
  '--warning',
  '--danger',
  '--code-bg',
  '--code-text',
] as const;

type ColorVarName = (typeof COLOR_VAR_NAMES)[number];

const PROBE_SENTINEL = 'rgb(1, 2, 3)';

const FALLBACK_CHAIN: Readonly<Record<ColorVarName, readonly ColorVarName[]>> = {
  '--canvas': ['--surface'],
  '--surface': ['--canvas'],
  '--surface-muted': ['--canvas', '--surface'],
  '--surface-elevated': ['--surface', '--canvas'],
  '--text': ['--primary-ink'],
  '--text-secondary': ['--text'],
  '--muted': ['--text-secondary', '--text'],
  '--border': ['--border-strong', '--muted'],
  '--border-strong': ['--muted', '--text'],
  '--primary': ['--primary-ink', '--text'],
  '--primary-soft': ['--surface-muted', '--surface'],
  '--primary-ink': ['--text', '--primary'],
  '--on-primary': ['--surface', '--text'],
  '--secondary': ['--secondary-ink', '--primary'],
  '--secondary-soft': ['--surface-muted', '--surface'],
  '--secondary-ink': ['--text', '--secondary'],
  '--accent': ['--accent-ink', '--primary'],
  '--accent-soft': ['--surface-muted', '--surface'],
  '--accent-ink': ['--text', '--accent'],
  '--info': ['--info-ink', '--secondary'],
  '--info-soft': ['--surface-muted', '--surface'],
  '--info-ink': ['--text', '--info'],
  '--success': ['--primary-ink', '--text'],
  '--warning': ['--accent-ink', '--text'],
  '--danger': ['--text'],
  '--code-bg': ['--surface-muted', '--surface'],
  '--code-text': ['--text'],
};

function isValidResolvedColor(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  if (!normalized || normalized === PROBE_SENTINEL) return false;
  if (normalized === 'transparent' || normalized === 'rgba(0, 0, 0, 0)') return false;
  return true;
}

/**
 * Resolves CSS custom properties (including color-mix() and oklch() expressions)
 * from the scoped game root element (or documentElement) using a sentinel color
 * probe so missing/unparseable values deterministically fall back to validated
 * site tokens across all 9 palettes and light/dark themes.
 */
export function readCanvasTheme(scopeElement?: HTMLElement | null): CanvasThemePalette {
  const scope = scopeElement ?? document.documentElement;
  const scopeStyle = getComputedStyle(scope);
  const isDark =
    scope.dataset.theme === 'dark' ||
    (!scope.dataset.theme && document.documentElement.dataset.theme === 'dark');

  const probe = document.createElement('span');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.position = 'fixed';
  probe.style.visibility = 'hidden';
  probe.style.pointerEvents = 'none';
  probe.style.inset = '-9999px auto auto -9999px';
  scope.appendChild(probe);

  const resolved = {} as Partial<Record<ColorVarName, string>>;
  try {
    for (const varName of COLOR_VAR_NAMES) {
      probe.style.color = PROBE_SENTINEL;
      probe.style.color = `var(${varName}, ${PROBE_SENTINEL})`;
      const computed = getComputedStyle(probe).color.trim();
      if (isValidResolvedColor(computed)) {
        resolved[varName] = computed;
      }
    }
  } finally {
    probe.remove();
  }

  const pick = (varName: ColorVarName): string => {
    const direct = resolved[varName];
    if (direct) return direct;
    for (const fallbackVar of FALLBACK_CHAIN[varName]) {
      const candidate = resolved[fallbackVar];
      if (candidate) return candidate;
    }
    const isSurfaceToken =
      varName === '--canvas' ||
      varName === '--surface' ||
      varName === '--surface-muted' ||
      varName === '--surface-elevated' ||
      varName.endsWith('-soft');
    if (isSurfaceToken) {
      return isDark ? 'rgb(20, 29, 35)' : 'rgb(247, 250, 248)';
    }
    return isDark ? 'rgb(226, 236, 233)' : 'rgb(20, 34, 29)';
  };

  const fontMono =
    scopeStyle.getPropertyValue('--font-mono').trim() ||
    '"JetBrains Mono", "Cascadia Code", Consolas, monospace';
  const fontSans =
    scopeStyle.getPropertyValue('--font-sans').trim() ||
    '"Inter", -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';

  return {
    isDark,
    canvas: pick('--canvas'),
    surface: pick('--surface'),
    surfaceMuted: pick('--surface-muted'),
    surfaceElevated: pick('--surface-elevated'),
    text: pick('--text'),
    textSecondary: pick('--text-secondary'),
    muted: pick('--muted'),
    border: pick('--border'),
    borderStrong: pick('--border-strong'),
    primary: pick('--primary'),
    primarySoft: pick('--primary-soft'),
    primaryInk: pick('--primary-ink'),
    onPrimary: pick('--on-primary'),
    secondary: pick('--secondary'),
    secondarySoft: pick('--secondary-soft'),
    secondaryInk: pick('--secondary-ink'),
    accent: pick('--accent'),
    accentSoft: pick('--accent-soft'),
    accentInk: pick('--accent-ink'),
    info: pick('--info'),
    infoSoft: pick('--info-soft'),
    infoInk: pick('--info-ink'),
    success: pick('--success'),
    warning: pick('--warning'),
    danger: pick('--danger'),
    codeBg: pick('--code-bg'),
    codeText: pick('--code-text'),
    fontMono,
    fontSans,
  };
}

export function resolveRoleColor(
  theme: CanvasThemePalette,
  role: 'primary' | 'info' | 'secondary' | 'accent' | 'danger' | 'warning' | 'success',
): string {
  switch (role) {
    case 'primary':
      return theme.primary;
    case 'info':
      return theme.info;
    case 'secondary':
      return theme.secondary;
    case 'accent':
      return theme.accent;
    case 'danger':
      return theme.danger;
    case 'warning':
      return theme.warning;
    case 'success':
      return theme.success;
  }
}

export function resolveRoleInk(
  theme: CanvasThemePalette,
  role: 'primary' | 'info' | 'secondary' | 'accent' | 'danger' | 'warning' | 'success',
): string {
  switch (role) {
    case 'primary':
      return theme.primaryInk;
    case 'info':
      return theme.infoInk;
    case 'secondary':
      return theme.secondaryInk;
    case 'accent':
      return theme.accentInk;
    case 'danger':
      return theme.danger;
    case 'warning':
      return theme.warning;
    case 'success':
      return theme.success;
  }
}

export function resolveRoleSoft(
  theme: CanvasThemePalette,
  role: 'primary' | 'info' | 'secondary' | 'accent',
): string {
  switch (role) {
    case 'primary':
      return theme.primarySoft;
    case 'info':
      return theme.infoSoft;
    case 'secondary':
      return theme.secondarySoft;
    case 'accent':
      return theme.accentSoft;
  }
}
