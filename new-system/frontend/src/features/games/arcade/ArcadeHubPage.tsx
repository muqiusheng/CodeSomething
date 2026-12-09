import {useCallback, useEffect, useId, useRef, useState} from 'react';
import {Link} from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import {
  Accessibility,
  ArrowLeft,
  Bug,
  Check,
  Gamepad2,
  Layers,
  Moon,
  Palette,
  Sparkles,
  Sun,
  Terminal,
  Trash2,
  Trophy,
} from 'lucide-react';
import {useTheme, type PaletteId, type ResolvedTheme} from '../../../theme/theme';
import {
  ARCADE_STORAGE_KEYS,
  clearArcadeRecords,
  formatSeconds,
  readActiveGame,
  readArcadeMotionOverride,
  readArcadePaletteOverride,
  readArcadeThemeOverride,
  readNumberRecord,
  readSweeperBestTimes,
  saveActiveGame,
  saveArcadeMotionOverride,
  saveArcadePaletteOverride,
  saveArcadeThemeOverride,
  useExternalReducedMotion,
  type ArcadeGameId,
  type ArcadeMotionOverride,
  type ArcadePaletteOverride,
  type ArcadeThemeOverride,
  type SweeperBestTimes,
} from './arcadeStorage';
import {BugSweeper} from './BugSweeper';
import {Coder2048, getCoderRankLabel} from './Coder2048';
import {TerminalBreakout} from './TerminalBreakout';
import '../../../styles/game-arcade.css';

type ArcadeSummary = {
  sweeper: SweeperBestTimes;
  coder2048Best: number;
  coder2048MaxTile: number;
  breakoutBest: number;
};

function readSummary(): ArcadeSummary {
  return {
    sweeper: readSweeperBestTimes(),
    coder2048Best: readNumberRecord(ARCADE_STORAGE_KEYS.coder2048Best),
    coder2048MaxTile: readNumberRecord(ARCADE_STORAGE_KEYS.coder2048MaxTile),
    breakoutBest: readNumberRecord(ARCADE_STORAGE_KEYS.breakoutBest),
  };
}

function sweeperHeadline(best: SweeperBestTimes): string {
  const candidates = [best.intern, best.oncall, best.deploy].filter(
    (v): v is number => typeof v === 'number',
  );
  if (candidates.length === 0) return '尚无通关纪录';
  return `最快 ${formatSeconds(Math.min(...candidates))}`;
}

function ArcadeThemeControls({
  themeOverride,
  effectiveTheme,
  paletteOverride,
  effectivePalette,
  palettes,
  onChangeTheme,
  onChangePalette,
}: {
  themeOverride: ArcadeThemeOverride;
  effectiveTheme: ResolvedTheme;
  paletteOverride: ArcadePaletteOverride;
  effectivePalette: PaletteId;
  palettes: readonly {id: PaletteId; name: string; detail: string; badge?: string}[];
  onChangeTheme: (next: ArcadeThemeOverride) => void;
  onChangePalette: (next: ArcadePaletteOverride) => void;
}) {
  const modeRadioName = useId();
  const paletteRadioName = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dark = effectiveTheme === 'dark';
  const toggleLabel = dark ? '街机页切换为浅色' : '街机页切换为深色';

  const modeChoices: readonly {value: ArcadeThemeOverride; short: string}[] = [
    {value: 'light', short: '浅色'},
    {value: 'dark', short: '深色'},
    {value: 'inherit', short: '随主站'},
  ];

  return (
    <div className="theme-controls arcade-theme-controls">
      <button
        className="theme-toggle"
        type="button"
        aria-label={toggleLabel}
        title={`${toggleLabel}（仅作用于街机厅，不改动主站设置）`}
        onClick={() => onChangeTheme(dark ? 'light' : 'dark')}
      >
        {dark ? <Sun size={18} aria-hidden="true"/> : <Moon size={18} aria-hidden="true"/>}
      </button>

      <Dialog.Root modal={false}>
        <Dialog.Trigger
          ref={triggerRef}
          className="theme-toggle palette-toggle"
          aria-label="选择街机厅局部配色"
          title="选择街机厅局部配色（仅存于街机厅独立键，不改动主站设置）"
        >
          <Palette size={18} aria-hidden="true"/>
        </Dialog.Trigger>
        <Dialog.Content
          className="palette-popover arcade-palette-popover"
          aria-describedby={undefined}
          onCloseAutoFocus={event => {
            event.preventDefault();
            triggerRef.current?.focus({preventScroll: true});
          }}
        >
          <Dialog.Title className="sr-only">街机厅局部外观设置</Dialog.Title>
          <p className="arcade-popover-note">仅作用于当前街机厅页面，不影响主站全局外观。</p>

          <fieldset className="theme-options">
            <legend>明暗模式</legend>
            <div className="theme-mode-grid">
              {modeChoices.map(({value, short}) => (
                <label className="theme-option theme-mode" key={value}>
                  <input
                    type="radio"
                    name={modeRadioName}
                    value={value}
                    checked={themeOverride === value}
                    onChange={() => onChangeTheme(value)}
                  />
                  <span>{short}</span>
                  {themeOverride === value && <Check className="theme-check" size={14} aria-hidden="true"/>}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="theme-options">
            <legend>配色方案（9 套）</legend>
            <div className="palette-quick-list">
              <label className="theme-option palette-quick-option">
                <input
                  type="radio"
                  name={paletteRadioName}
                  value="inherit"
                  checked={paletteOverride === 'inherit'}
                  onChange={() => onChangePalette('inherit')}
                />
                <span className="palette-swatches" data-palette={effectivePalette} data-theme={effectiveTheme} aria-hidden="true">
                  <i/><i/>
                </span>
                <span>跟随主站配色</span>
                {paletteOverride === 'inherit' && <Check className="theme-check" size={16} aria-hidden="true"/>}
              </label>

              {palettes.map(({id, name: label}) => (
                <label className="theme-option palette-quick-option" key={id}>
                  <input
                    type="radio"
                    name={paletteRadioName}
                    value={id}
                    checked={paletteOverride === id}
                    onChange={() => onChangePalette(id)}
                  />
                  <span className="palette-swatches" data-palette={id} data-theme={effectiveTheme} aria-hidden="true">
                    <i/><i/>
                  </span>
                  <span>{label}</span>
                  {id === 'emerald' && <span className="palette-badge">主配色</span>}
                  {paletteOverride === id && <Check className="theme-check" size={16} aria-hidden="true"/>}
                </label>
              ))}
            </div>
          </fieldset>
        </Dialog.Content>
      </Dialog.Root>
    </div>
  );
}

export function ArcadeHubPage() {
  // Read-only subscription to site appearance; never calls setTheme/setPalette.
  const {resolved: siteTheme, palette: sitePalette, palettes} = useTheme();
  const externalReducedMotion = useExternalReducedMotion();

  const [activeGame, setActiveGame] = useState<ArcadeGameId>(readActiveGame);
  const [themeOverride, setThemeOverride] = useState<ArcadeThemeOverride>(readArcadeThemeOverride);
  const [paletteOverride, setPaletteOverride] = useState<ArcadePaletteOverride>(readArcadePaletteOverride);
  const [motionOverride, setMotionOverride] = useState<ArcadeMotionOverride>(readArcadeMotionOverride);
  const [summary, setSummary] = useState<ArcadeSummary>(readSummary);
  const [resetVersion, setResetVersion] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);

  const effectiveTheme: ResolvedTheme = themeOverride === 'inherit' ? siteTheme : themeOverride;
  const effectivePalette: PaletteId = paletteOverride === 'inherit' ? sitePalette : paletteOverride;
  const effectiveReducedMotion = externalReducedMotion || motionOverride === 'reduce';

  useEffect(() => {
    const prevTitle = document.title;
    document.title = '码起步 · 程序员摸鱼街机厅';
    return () => {
      document.title = prevTitle;
    };
  }, []);

  const refreshSummary = useCallback(() => {
    setSummary(readSummary());
  }, []);

  const selectGame = (id: ArcadeGameId) => {
    setActiveGame(id);
    saveActiveGame(id);
    setConfirmClear(false);
  };

  const handleThemeChange = (next: ArcadeThemeOverride) => {
    setThemeOverride(next);
    saveArcadeThemeOverride(next);
  };

  const handlePaletteChange = (next: ArcadePaletteOverride) => {
    setPaletteOverride(next);
    saveArcadePaletteOverride(next);
  };

  const toggleReducedMotion = () => {
    if (externalReducedMotion) return;
    const next: ArcadeMotionOverride = motionOverride === 'reduce' ? 'inherit' : 'reduce';
    setMotionOverride(next);
    saveArcadeMotionOverride(next);
  };

  const handleClearRecords = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    clearArcadeRecords();
    refreshSummary();
    setResetVersion(v => v + 1);
    setConfirmClear(false);
  };

  const machines: readonly {
    id: ArcadeGameId;
    name: string;
    subtitle: string;
    badge: string;
    record: string;
    Icon: typeof Bug;
  }[] = [
    {
      id: 'sweeper',
      name: 'Bug 排雷',
      subtitle: '首步安全展开 · 3 档运维难度',
      badge: '01 · SWEEPER',
      record: sweeperHeadline(summary.sweeper),
      Icon: Bug,
    },
    {
      id: 'coder2048',
      name: '码农 2048',
      subtitle: 'Hello 到 CTO · 职场技术栈进化',
      badge: '02 · 2048',
      record:
        summary.coder2048Best > 0
          ? `最高 ${summary.coder2048Best} (${getCoderRankLabel(summary.coder2048MaxTile || 2)})`
          : '尚无最高分',
      Icon: Layers,
    },
    {
      id: 'breakout',
      name: '终端打砖块',
      subtitle: '清理技术债 · 3 关道具弹球',
      badge: '03 · BREAKOUT',
      record: summary.breakoutBest > 0 ? `最高 ${summary.breakoutBest} 分` : '尚无最高分',
      Icon: Terminal,
    },
  ];

  const motionLabel = externalReducedMotion
    ? '减动效：已跟随'
    : effectiveReducedMotion
      ? '减少动效：开'
      : '减少动效';

  return (
    <div
      className="arcade-shell"
      data-palette={effectivePalette}
      data-theme={effectiveTheme}
      data-game-motion={effectiveReducedMotion ? 'reduce' : 'normal'}
    >
      <header className="arcade-topbar">
        <div className="arcade-topbar-inner">
          <div className="arcade-brand-cluster">
            <span className="arcade-logo-badge" aria-hidden="true">
              <Gamepad2 size={20}/>
            </span>
            <div className="arcade-brand-copy">
              <div className="arcade-brand-row">
                <strong>程序员摸鱼街机厅</strong>
                <span className="arcade-env-pill">PURE FRONTEND</span>
              </div>
              <small>码起步趣味原型 · 无需后端与登录 · 离线即开即玩</small>
            </div>
          </div>

          <div className="arcade-topbar-tools">
            <button
              type="button"
              className={`arcade-motion-toggle ${effectiveReducedMotion ? 'is-active' : ''}`}
              aria-pressed={effectiveReducedMotion}
              disabled={externalReducedMotion}
              aria-label={
                externalReducedMotion
                  ? '已跟随系统或主站设置开启减少动效'
                  : effectiveReducedMotion
                    ? '已开启街机局部减少动效，点击恢复'
                    : '开启街机局部减少动效'
              }
              title={
                externalReducedMotion
                  ? '系统或主站已开启减少动效，街机厅只读继承生效'
                  : '仅在街机厅局部切换减少动效（不改动主站设置）'
              }
              onClick={toggleReducedMotion}
            >
              <Accessibility size={16} aria-hidden="true"/>
              <span>{motionLabel}</span>
            </button>

            <ArcadeThemeControls
              themeOverride={themeOverride}
              effectiveTheme={effectiveTheme}
              paletteOverride={paletteOverride}
              effectivePalette={effectivePalette}
              palettes={palettes}
              onChangeTheme={handleThemeChange}
              onChangePalette={handlePaletteChange}
            />

            <Link className="arcade-home-link" to="/learn" title="返回码起步主站">
              <ArrowLeft size={15} aria-hidden="true"/>
              <span>回主站</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="arcade-main" id="main" tabIndex={-1}>
        <section className="arcade-hero" aria-label="街机厅欢迎区">
          <div className="arcade-hero-copy">
            <p className="arcade-eyebrow">
              <Sparkles size={13} aria-hidden="true"/>
              <span>CODE BREAK ARCADE // 3-IN-1 PROTOTYPE</span>
            </p>
            <h1>写代码累了？投一枚虚拟币，来局 3 分钟摸鱼挑战</h1>
            <p>
              内置 Bug 排雷、码农 2048 与终端打砖块 3 台复古机台，局部兼容站内 9 套配色、浅深色与减少动效体系。
            </p>
          </div>
          <div className="arcade-hero-records" aria-label="本地战绩总览">
            <div className="arcade-hero-stat">
              <span>排雷最快</span>
              <strong>{sweeperHeadline(summary.sweeper)}</strong>
            </div>
            <div className="arcade-hero-stat">
              <span>2048 最高</span>
              <strong>{summary.coder2048Best > 0 ? `${summary.coder2048Best} 分` : '--'}</strong>
            </div>
            <div className="arcade-hero-stat">
              <span>打砖块最高</span>
              <strong>{summary.breakoutBest > 0 ? `${summary.breakoutBest} 分` : '--'}</strong>
            </div>
          </div>
        </section>

        <nav className="arcade-cabinet-switcher" aria-label="选择街机游戏机台">
          {machines.map(({id, name, subtitle, badge, record, Icon}) => {
            const active = activeGame === id;
            return (
              <button
                key={id}
                type="button"
                className={`arcade-cabinet-card ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => selectGame(id)}
              >
                <div className="arcade-cabinet-top">
                  <span className="arcade-cabinet-code">{badge}</span>
                  <span className="arcade-cabinet-icon" aria-hidden="true">
                    <Icon size={18}/>
                  </span>
                </div>
                <strong className="arcade-cabinet-name">{name}</strong>
                <span className="arcade-cabinet-sub">{subtitle}</span>
                <span className="arcade-cabinet-record">
                  <Trophy size={13} aria-hidden="true"/>
                  <span>{record}</span>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="arcade-viewport">
          {activeGame === 'sweeper' && (
            <BugSweeper key="sweeper" resetVersion={resetVersion} onRecordChange={refreshSummary}/>
          )}
          {activeGame === 'coder2048' && (
            <Coder2048 key="coder2048" resetVersion={resetVersion} onRecordChange={refreshSummary}/>
          )}
          {activeGame === 'breakout' && (
            <TerminalBreakout
              key="breakout"
              theme={effectiveTheme}
              paletteId={effectivePalette}
              reducedMotion={effectiveReducedMotion}
              resetVersion={resetVersion}
              onRecordChange={refreshSummary}
            />
          )}
        </div>

        <footer className="arcade-footer">
          <p>
            本页面为纯前端原型，仅使用独立本地键 <code>cs-game-arcade-*</code> 保存最高分、局部配色与动效偏好，绝不读写任何主站设置或学习进度接口。
          </p>
          <div className="arcade-footer-actions">
            {confirmClear && (
              <button
                type="button"
                className="arcade-clear-cancel"
                onClick={() => setConfirmClear(false)}
              >
                取消
              </button>
            )}
            <button
              type="button"
              className={`arcade-clear-btn ${confirmClear ? 'is-confirm' : ''}`}
              onClick={handleClearRecords}
            >
              <Trash2 size={14} aria-hidden="true"/>
              <span>{confirmClear ? '确认清空本地战绩？' : '清空街机战绩'}</span>
            </button>
          </div>
        </footer>
      </main>
    </div>
  );
}
