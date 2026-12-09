import {useId, useRef} from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {Check, Monitor, Moon, Palette, Sun} from 'lucide-react';
import {PALETTES, type PaletteId, type ResolvedTheme} from '../../../theme/theme';
import type {LocalThemeOverride} from './types.ts';

interface GameAppearanceControlsProps {
  themeOverride: LocalThemeOverride;
  paletteOverride: 'inherit' | PaletteId;
  effectiveTheme: ResolvedTheme;
  effectivePalette: PaletteId;
  siteTheme: ResolvedTheme;
  sitePalette: PaletteId;
  onThemeChange: (next: LocalThemeOverride) => void;
  onPaletteChange: (next: 'inherit' | PaletteId) => void;
}

const MODE_OPTIONS: ReadonlyArray<{value: LocalThemeOverride; short: string; Icon: typeof Sun}> = [
  {value: 'inherit', short: '跟随站点', Icon: Monitor},
  {value: 'light', short: '浅色', Icon: Sun},
  {value: 'dark', short: '深色', Icon: Moon},
];

/**
 * Game-scoped appearance switcher: reads site theme/palette as fallback,
 * stores local overrides strictly under `cs-game-pipes-*`, and never mutates
 * global `cs-theme`, `cs-palette`, or `<html data-theme/data-palette>`.
 */
export function GameAppearanceControls({
  themeOverride,
  paletteOverride,
  effectiveTheme,
  effectivePalette,
  siteTheme,
  sitePalette,
  onThemeChange,
  onPaletteChange,
}: GameAppearanceControlsProps) {
  const modeGroupName = useId();
  const paletteGroupName = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dark = effectiveTheme === 'dark';
  const toggleLabel = dark ? '游戏内切换到浅色模式' : '游戏内切换到深色模式';

  return (
    <div className="theme-controls pipes-appearance-controls">
      <button
        className="theme-toggle"
        type="button"
        aria-label={toggleLabel}
        title={toggleLabel}
        onClick={() => onThemeChange(dark ? 'light' : 'dark')}
      >
        {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
      </button>

      <Dialog.Root modal={false}>
        <Dialog.Trigger
          ref={triggerRef}
          className="theme-toggle palette-toggle"
          aria-label="选择游戏配色方案"
          title="选择游戏配色方案（仅作用于本游戏）"
        >
          <Palette size={18} aria-hidden="true" />
        </Dialog.Trigger>
        <Dialog.Content
          className="palette-popover pipes-palette-popover"
          aria-describedby={undefined}
          onCloseAutoFocus={event => {
            event.preventDefault();
            triggerRef.current?.focus({preventScroll: true});
          }}
        >
          <Dialog.Title className="sr-only">游戏外观设置</Dialog.Title>
          <p className="pipes-popover-note">仅作用于本游戏，不修改站点全局设置</p>
          <fieldset className="theme-options">
            <legend>明暗模式</legend>
            <div className="theme-mode-grid">
              {MODE_OPTIONS.map(({value, short}) => (
                <label className="theme-option theme-mode" key={value}>
                  <input
                    type="radio"
                    name={modeGroupName}
                    value={value}
                    checked={themeOverride === value}
                    onChange={() => onThemeChange(value)}
                  />
                  <span>{short}</span>
                  {themeOverride === value && (
                    <Check className="theme-check" size={14} aria-hidden="true" />
                  )}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="theme-options">
            <legend>配色方案</legend>
            <div className="palette-quick-list">
              <label className="theme-option palette-quick-option">
                <input
                  type="radio"
                  name={paletteGroupName}
                  value="inherit"
                  checked={paletteOverride === 'inherit'}
                  onChange={() => onPaletteChange('inherit')}
                />
                <span
                  className="palette-swatches"
                  data-palette={sitePalette}
                  data-theme={siteTheme}
                  aria-hidden="true"
                >
                  <i />
                  <i />
                </span>
                <span>跟随站点配色</span>
                {paletteOverride === 'inherit' && (
                  <Check className="theme-check" size={16} aria-hidden="true" />
                )}
              </label>

              {PALETTES.map(({id, name: label}) => (
                <label className="theme-option palette-quick-option" key={id}>
                  <input
                    type="radio"
                    name={paletteGroupName}
                    value={id}
                    checked={paletteOverride === id}
                    onChange={() => onPaletteChange(id)}
                  />
                  <span
                    className="palette-swatches"
                    data-palette={id}
                    data-theme={effectiveTheme}
                    aria-hidden="true"
                  >
                    <i />
                    <i />
                  </span>
                  <span>{label}</span>
                  {id === 'emerald' && <span className="palette-badge">主配色</span>}
                  {paletteOverride === id && effectivePalette === id && (
                    <Check className="theme-check" size={16} aria-hidden="true" />
                  )}
                </label>
              ))}
            </div>
          </fieldset>
        </Dialog.Content>
      </Dialog.Root>
    </div>
  );
}
