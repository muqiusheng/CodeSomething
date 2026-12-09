import {useId, useRef} from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {Check, Monitor, Moon, Palette, Sun} from 'lucide-react';
import type {PaletteId, ResolvedTheme} from '../../../theme/theme';
import type {LocalPaletteOverride, LocalThemeOverride} from './petStorage';

interface PetAppearanceControlsProps {
  activeTheme: ResolvedTheme;
  activePalette: PaletteId;
  localTheme: LocalThemeOverride;
  localPalette: LocalPaletteOverride;
  palettes: readonly {id: PaletteId; name: string; detail: string; badge?: string}[];
  onThemeChange: (next: LocalThemeOverride) => void;
  onPaletteChange: (next: LocalPaletteOverride) => void;
}

const MODE_OPTIONS: ReadonlyArray<{
  value: LocalThemeOverride;
  short: string;
  Icon: typeof Sun;
}> = [
  {value: 'inherit', short: '跟主站', Icon: Monitor},
  {value: 'light', short: '浅色', Icon: Sun},
  {value: 'dark', short: '深色', Icon: Moon},
];

export function PetAppearanceControls({
  activeTheme,
  activePalette,
  localTheme,
  localPalette,
  palettes,
  onThemeChange,
  onPaletteChange,
}: PetAppearanceControlsProps) {
  const modeGroupName = useId();
  const paletteGroupName = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dark = activeTheme === 'dark';
  const toggleLabel = dark ? '切换到浅色模式（仅当前宠物页）' : '切换到深色模式（仅当前宠物页）';

  return (
    <div className="theme-controls">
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
          aria-label="选择宠物页配色方案（不影响主站设置）"
          title="选择宠物页配色方案"
        >
          <Palette size={18} aria-hidden="true" />
        </Dialog.Trigger>

        <Dialog.Content
          className="palette-popover"
          aria-describedby={undefined}
          onCloseAutoFocus={event => {
            event.preventDefault();
            triggerRef.current?.focus({preventScroll: true});
          }}
        >
          <Dialog.Title className="sr-only">宠物页独立外观设置</Dialog.Title>

          <fieldset className="theme-options">
            <legend>明暗模式（仅宠物页）</legend>
            <div className="theme-mode-grid">
              {MODE_OPTIONS.map(({value, short}) => (
                <label className="theme-option theme-mode" key={value}>
                  <input
                    type="radio"
                    name={modeGroupName}
                    value={value}
                    checked={localTheme === value}
                    onChange={() => onThemeChange(value)}
                  />
                  <span>{short}</span>
                  {localTheme === value && (
                    <Check className="theme-check" size={16} aria-hidden="true" />
                  )}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="theme-options">
            <legend>配色方案（9 套局部预览）</legend>
            <div className="palette-quick-list">
              <label className="theme-option palette-quick-option">
                <input
                  type="radio"
                  name={paletteGroupName}
                  value="inherit"
                  checked={localPalette === 'inherit'}
                  onChange={() => onPaletteChange('inherit')}
                />
                <span
                  className="palette-swatches"
                  data-palette={activePalette}
                  data-theme={activeTheme}
                  aria-hidden="true"
                >
                  <i />
                  <i />
                </span>
                <span>跟随主站配色</span>
                {localPalette === 'inherit' && (
                  <Check className="theme-check" size={16} aria-hidden="true" />
                )}
              </label>

              {palettes.map(({id, name: label}) => (
                <label className="theme-option palette-quick-option" key={id}>
                  <input
                    type="radio"
                    name={paletteGroupName}
                    value={id}
                    checked={localPalette === id}
                    onChange={() => onPaletteChange(id)}
                  />
                  <span
                    className="palette-swatches"
                    data-palette={id}
                    data-theme={activeTheme}
                    aria-hidden="true"
                  >
                    <i />
                    <i />
                  </span>
                  <span>{label}</span>
                  {id === 'emerald' && <span className="palette-badge">主配色</span>}
                  {localPalette === id && (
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
