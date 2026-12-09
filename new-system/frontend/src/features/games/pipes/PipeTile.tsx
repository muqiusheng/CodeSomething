import React from 'react';
import {
  DIR_BOTTOM,
  DIR_LEFT,
  DIR_RIGHT,
  DIR_TOP,
  type TileState,
} from './types.ts';

export interface PipeTileProps {
  tile: TileState;
  powered: boolean;
  featureVerified: boolean;
  selected: boolean;
  hinted: boolean;
  deployPulse: boolean;
  compact: boolean;
  tabIndex: number;
  registerButton: (row: number, col: number, el: HTMLButtonElement | null) => void;
  onRotate: (row: number, col: number, delta: 1 | -1) => void;
  onSelect: (row: number, col: number) => void;
}

const PIPE_NAMES: Record<TileState['pipe'], string> = {
  empty: '空白底格',
  firewall: '防火墙障碍',
  source: '数据源 Producer',
  sink: '目标服务器 Consumer',
  straight: '直管',
  elbow: '弯管',
  tee: 'T 型分流管',
  cross: '十字交叉枢纽',
};

function renderPipeGeometry(pipe: TileState['pipe'], baseMask: number) {
  const flanges: Array<{x: number; y: number; w: number; h: number; key: string}> = [];
  if (baseMask & DIR_TOP) flanges.push({x: 34, y: 0, w: 32, h: 9, key: 't'});
  if (baseMask & DIR_RIGHT) flanges.push({x: 91, y: 34, w: 9, h: 32, key: 'r'});
  if (baseMask & DIR_BOTTOM) flanges.push({x: 34, y: 91, w: 32, h: 9, key: 'b'});
  if (baseMask & DIR_LEFT) flanges.push({x: 0, y: 34, w: 9, h: 32, key: 'l'});

  let paths: string[] = [];
  switch (pipe) {
    case 'source':
    case 'sink':
      paths = ['M 50 50 L 100 50'];
      break;
    case 'straight':
      paths = ['M 0 50 L 100 50'];
      break;
    case 'elbow':
      paths = ['M 50 0 Q 50 50 100 50'];
      break;
    case 'tee':
      paths = ['M 0 50 L 100 50', 'M 50 0 L 50 50'];
      break;
    case 'cross':
      paths = ['M 0 50 L 100 50', 'M 50 0 L 50 100'];
      break;
    default:
      paths = [];
  }

  return {paths, flanges};
}

export const PipeTile = React.memo(function PipeTile({
  tile,
  powered,
  featureVerified,
  selected,
  hinted,
  deployPulse,
  compact,
  tabIndex,
  registerButton,
  onRotate,
  onSelect,
}: PipeTileProps) {
  const {row, col, pipe, baseMask, visualDegrees, locked, feature, label} = tile;
  const interactive = !locked;
  const {paths, flanges} = renderPipeGeometry(pipe, baseMask);

  const featureName =
    feature === 'cache' ? '，必经缓存节点' : feature === 'gateway' ? '，必经加密网关' : '';
  const stateName =
    pipe === 'firewall' || pipe === 'empty'
      ? ''
      : feature
        ? featureVerified
          ? '，已串联至目标链路'
          : powered
            ? '，已通电但尚未联通目标服务器'
            : '，未导通'
        : powered
          ? '，已通电导通'
          : '，未导通';
  const actionHint = interactive ? '，点击顺时针旋转，右键逆时针旋转' : '，固定节点不可旋转';
  const ariaLabel = `第 ${row + 1} 行第 ${col + 1} 列，${PIPE_NAMES[pipe]}${featureName}${stateName}${actionHint}`;

  function handleClick() {
    onSelect(row, col);
    if (interactive) {
      onRotate(row, col, 1);
    }
  }

  function handleContextMenu(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    onSelect(row, col);
    if (interactive) {
      onRotate(row, col, -1);
    }
  }

  const classList = [
    'pipes-tile',
    `pipes-tile--${pipe}`,
    powered ? 'is-powered' : 'is-idle',
    interactive ? 'is-interactive' : 'is-locked',
    selected ? 'is-selected' : '',
    hinted ? 'is-hinted' : '',
    deployPulse ? 'is-deploy-pulse' : '',
    feature ? `has-feature-${feature}` : '',
    feature && featureVerified ? 'is-feature-verified' : '',
    compact ? 'is-compact' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      ref={el => registerButton(row, col, el)}
      type="button"
      tabIndex={tabIndex}
      className={classList}
      aria-label={ariaLabel}
      aria-disabled={locked ? 'true' : undefined}
      aria-pressed={powered && pipe !== 'empty' && pipe !== 'firewall' ? true : undefined}
      data-row={row}
      data-col={col}
      onClick={handleClick}
      onContextMenu={handleContextMenu}
      onFocus={() => onSelect(row, col)}
    >
      <svg
        className="pipes-tile-svg"
        viewBox="0 0 100 100"
        aria-hidden="true"
        focusable="false"
      >
        {pipe !== 'empty' && pipe !== 'firewall' && (
          <g className="pipes-pcb-dots">
            <circle cx="12" cy="12" r="2" />
            <circle cx="88" cy="12" r="2" />
            <circle cx="12" cy="88" r="2" />
            <circle cx="88" cy="88" r="2" />
          </g>
        )}

        {pipe === 'empty' && (
          <g className="pipes-empty-grid">
            <circle cx="50" cy="50" r="3" />
          </g>
        )}

        {pipe === 'firewall' && (
          <g className="pipes-firewall-art">
            <rect x="8" y="8" width="84" height="84" rx="14" className="pipes-firewall-box" />
            <path
              d="M 18 82 L 82 18 M 18 54 L 54 18 M 46 82 L 82 46"
              className="pipes-firewall-stripes"
            />
            <path
              d="M 50 24 L 70 33 V 51 C 70 64 61 73 50 78 C 39 73 30 64 30 51 V 33 Z"
              className="pipes-firewall-shield"
            />
            <path d="M 41 44 L 59 62 M 59 44 L 41 62" className="pipes-firewall-cross" />
          </g>
        )}

        {paths.length > 0 && (
          <g className="pipes-rotator" style={{transform: `rotate(${visualDegrees}deg)`}}>
            {/* Outer casing */}
            {paths.map((d, idx) => (
              <path key={`case-${idx}`} d={d} className="pipes-casing" />
            ))}

            {/* Inner conduit track */}
            {paths.map((d, idx) => (
              <path key={`core-${idx}`} d={d} className="pipes-core" />
            ))}

            {/* Redundant visual cue: hollow dashed seam when idle vs solid/animated stream when powered */}
            {!powered &&
              paths.map((d, idx) => (
                <path key={`seam-${idx}`} d={d} className="pipes-idle-seam" />
              ))}

            {powered &&
              paths.map((d, idx) => (
                <path key={`flow-${idx}`} d={d} className="pipes-flow" />
              ))}

            {/* Port collar flanges */}
            {flanges.map(f => (
              <rect
                key={f.key}
                x={f.x}
                y={f.y}
                width={f.w}
                height={f.h}
                rx="3"
                className="pipes-flange"
              />
            ))}

            {pipe === 'source' && (
              <path d="M 74 43 L 84 50 L 74 57" className="pipes-port-chevron" />
            )}

            {pipe === 'sink' && (
              <path d="M 83 43 L 73 50 L 83 57" className="pipes-port-chevron" />
            )}

            {(pipe === 'tee' || pipe === 'cross') && (
              <circle cx="50" cy="50" r={pipe === 'cross' ? 14 : 11} className="pipes-hub" />
            )}
            {pipe === 'cross' && (
              <rect x="42" y="42" width="16" height="16" rx="4" className="pipes-cross-chip" />
            )}
          </g>
        )}

        {pipe === 'source' && (
          <g className="pipes-terminal pipes-terminal--source">
            <rect x="19" y="19" width="62" height="62" rx="16" className="pipes-terminal-body" />
            <circle cx="50" cy="40" r="7" className="pipes-terminal-led" />
            <text x="50" y="68" textAnchor="middle" className="pipes-terminal-label">
              {label || 'SRC'}
            </text>
          </g>
        )}

        {pipe === 'sink' && (
          <g className={`pipes-terminal pipes-terminal--sink ${powered ? 'is-online' : ''}`}>
            <rect x="17" y="18" width="66" height="64" rx="14" className="pipes-terminal-body" />
            <rect x="27" y="29" width="46" height="9" rx="3" className="pipes-server-bar" />
            <rect x="27" y="42" width="32" height="7" rx="3" className="pipes-server-bar is-dim" />
            <circle cx="68" cy="45.5" r="4.5" className="pipes-terminal-led" />
            <text x="50" y="70" textAnchor="middle" className="pipes-terminal-label">
              {label || 'SRV'}
            </text>
          </g>
        )}

        {feature === 'cache' && (
          <g
            className={`pipes-feature pipes-feature--cache ${
              featureVerified ? 'is-verified' : powered ? 'is-energized' : ''
            }`}
          >
            <polygon points="50,22 78,50 50,78 22,50" className="pipes-feature-halo" />
            <polygon points="50,25 75,50 50,75 25,50" className="pipes-feature-shape" />
            <text x="50" y="54.5" textAnchor="middle" className="pipes-feature-code">
              C
            </text>
          </g>
        )}

        {feature === 'gateway' && (
          <g
            className={`pipes-feature pipes-feature--gateway ${
              featureVerified ? 'is-verified' : powered ? 'is-energized' : ''
            }`}
          >
            <polygon points="50,20 76,35 76,65 50,80 24,65 24,35" className="pipes-feature-halo" />
            <polygon points="50,24 72,36 72,64 50,76 28,64 28,36" className="pipes-feature-shape" />
            <text x="50" y="54.5" textAnchor="middle" className="pipes-feature-code">
              GW
            </text>
          </g>
        )}

        {hinted && (
          <g className="pipes-hint-beacon">
            <rect x="4" y="4" width="92" height="92" rx="16" className="pipes-hint-ring-underlay" />
            <rect x="4" y="4" width="92" height="92" rx="16" className="pipes-hint-ring" />
          </g>
        )}
      </svg>
    </button>
  );
});
