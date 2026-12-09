import {
  DIR_BOTTOM,
  DIR_LEFT,
  DIR_RIGHT,
  DIR_TOP,
  type LevelDefinition,
  type NodeFeature,
  type PipeKind,
  type Rotation,
  type TileBlueprint,
} from './types.ts';
import {defaultBaseMask, rotateMask} from './engine.ts';

function parseCellToken(raw: string): TileBlueprint {
  const token = raw.trim();
  if (token === '.') {
    return {pipe: 'empty', solutionRotation: 0, locked: true};
  }
  if (token === '#') {
    return {pipe: 'firewall', solutionRotation: 0, locked: true};
  }

  // Source / Sink format: "S:R" or "S:R:SRC" or "D:L:API"
  if (token.startsWith('S:') || token.startsWith('D:')) {
    const [kindChar, dirChar, label] = token.split(':');
    const pipe: PipeKind = kindChar === 'S' ? 'source' : 'sink';
    const rot: Rotation =
      dirChar === 'R' ? 0 : dirChar === 'B' ? 1 : dirChar === 'L' ? 2 : 3;
    return {
      pipe,
      solutionRotation: rot,
      locked: true,
      label: label || (pipe === 'source' ? 'SRC' : 'SRV'),
    };
  }

  // Pipe format: "<DIRS>[+C|+G]" where DIRS is subset of T,R,B,L.
  let dirsPart = token;
  let feature: NodeFeature | undefined;
  if (token.includes('+')) {
    const [d, feat] = token.split('+');
    dirsPart = d;
    if (feat === 'C') feature = 'cache';
    else if (feat === 'G') feature = 'gateway';
  }

  let mask = 0;
  if (dirsPart.includes('T')) mask |= DIR_TOP;
  if (dirsPart.includes('R')) mask |= DIR_RIGHT;
  if (dirsPart.includes('B')) mask |= DIR_BOTTOM;
  if (dirsPart.includes('L')) mask |= DIR_LEFT;

  const kinds: PipeKind[] = ['straight', 'elbow', 'tee', 'cross'];
  for (const pipe of kinds) {
    const base = defaultBaseMask(pipe);
    for (let rot = 0; rot < 4; rot++) {
      if (rotateMask(base, rot) === mask) {
        return {
          pipe,
          solutionRotation: rot as Rotation,
          feature,
          locked: pipe === 'cross',
        };
      }
    }
  }

  throw new Error(`Invalid pipe token: ${raw}`);
}

function parseGrid(rows: string[][]): TileBlueprint[][] {
  return rows.map(row => row.map(parseCellToken));
}

export const CAMPAIGN_LEVELS: readonly LevelDefinition[] = [
  {
    id: 'l01-handshake',
    index: 1,
    title: '首次握手',
    subtitle: '点击旋转管道，把数据源连接到目标服务器',
    difficulty: '入门',
    size: 4,
    scrambleSeed: 1011,
    tags: ['4×4', '直管 / 弯管'],
    grid: parseGrid([
      ['S:R:SRC', 'LR', 'BL', 'RB'],
      ['RB', 'TL', 'TB', 'LR'],
      ['LR', 'TR', 'TR', 'BL'],
      ['TR', 'LR', 'TL', 'D:T:SRV'],
    ]),
  },
  {
    id: 'l02-firewall',
    index: 2,
    title: '绕过防火墙',
    subtitle: '红色防火墙不可旋转，规划一条安全的绕行链路',
    difficulty: '入门',
    size: 4,
    scrambleSeed: 2029,
    tags: ['4×4', '防火墙障碍'],
    grid: parseGrid([
      ['S:B:SRC', '#', 'RB', 'BL'],
      ['TR', 'LR', 'TL', 'TB'],
      ['RB', '#', 'TR', 'TB'],
      ['LR', 'TL', '#', 'D:T:SRV'],
    ]),
  },
  {
    id: 'l03-cache',
    index: 3,
    title: '缓存预热',
    subtitle: '数据包必须经过紫色缓存节点（Cache）才能生效',
    difficulty: '入门',
    size: 4,
    scrambleSeed: 3041,
    tags: ['4×4', '必经缓存'],
    grid: parseGrid([
      ['RB', '#', 'BL', 'D:B:SRV'],
      ['S:R:SRC', 'BL', 'TR', 'TB'],
      ['TB', 'TR+C', 'LR', 'TL'],
      ['TR', 'LR', '#', 'TL'],
    ]),
  },
  {
    id: 'l04-tunnel',
    index: 4,
    title: '加密隧道',
    subtitle: '串联缓存与琥珀加密网关（Gateway），穿过双防火墙',
    difficulty: '进阶',
    size: 5,
    scrambleSeed: 4057,
    tags: ['5×5', '加密网关', '必经缓存'],
    grid: parseGrid([
      ['S:R:SRC', 'LR', 'BL+C', '#', 'BL'],
      ['RB', '#', 'TB', 'RB', 'TB'],
      ['TB', 'RB', 'TL', '#', 'D:B:TLS'],
      ['TR', 'TR', 'LR+G', 'LR', 'TL'],
      ['.', 'LR', 'TRB', 'LR', 'TL'],
    ]),
  },
  {
    id: 'l05-splitter',
    index: 5,
    title: '双路分流',
    subtitle: '利用 T 型分流器，让单数据源同时喂饱两台服务器',
    difficulty: '进阶',
    size: 5,
    scrambleSeed: 5077,
    tags: ['5×5', 'T 型分流', '双终点'],
    grid: parseGrid([
      ['RB', 'BL', 'RB', 'LR+C', 'D:L:API-A'],
      ['TB', '#', 'TB', '#', 'TB'],
      ['S:R:SRC', 'LR+G', 'TBL', 'LR', 'TL'],
      ['TR', '#', 'TB', 'RB', 'BL'],
      ['.', 'LR', 'TR', 'LR', 'D:L:API-B'],
    ]),
  },
  {
    id: 'l06-crossbar',
    index: 6,
    title: '交换矩阵',
    subtitle: '借助中央十字枢纽四向派发，激活双缓存与加密网关',
    difficulty: '进阶',
    size: 5,
    scrambleSeed: 6089,
    tags: ['5×5', '十字枢纽', '双缓存'],
    grid: parseGrid([
      ['#', 'BL', 'RB', 'LR', 'D:L:EDGE'],
      ['RB', 'TL', 'TB+C', '#', 'BL'],
      ['S:R:SRC', 'LR', 'TRBL', 'LR+G', 'BL'],
      ['TB', '#', 'TB', 'RB', 'TBL'],
      ['TR', 'LR', 'TR+C', 'TL', 'D:T:CORE'],
    ]),
  },
  {
    id: 'l07-defense',
    index: 7,
    title: '纵深防御',
    subtitle: '在 90 秒内穿过高密度防火墙迷宫，完成双节点部署',
    difficulty: '困难',
    size: 5,
    timeLimitSec: 90,
    scrambleSeed: 7099,
    tags: ['5×5', '限时 90s', '双终点'],
    grid: parseGrid([
      ['S:R:SRC', 'BL', '#', 'RB', 'D:B:AUTH'],
      ['#', 'TR+C', 'BL', '#', 'TB'],
      ['D:R:LOG', 'BL', 'TR', 'LR+G', 'TBL'],
      ['#', 'TB', '#', 'RB', 'TB'],
      ['TR', 'TR', 'LR', 'LR+C', 'TL'],
    ]),
  },
  {
    id: 'l08-balancer',
    index: 8,
    title: '负载均衡',
    subtitle: '6×6 骨干拓扑：平衡上下双集群的缓存与加密通道',
    difficulty: '困难',
    size: 6,
    scrambleSeed: 8111,
    tags: ['6×6', '双网关', '双缓存'],
    grid: parseGrid([
      ['RB', 'BL', 'RB', 'LR', 'BL+C', '#'],
      ['TB', '#', 'TB+G', '#', 'TR', 'D:L:NODE-1'],
      ['S:R:SRC', 'LR', 'TBL', 'LR', '#', 'D:B:NODE-2'],
      ['#', 'RB', 'TB', 'BL', 'RB', 'TB'],
      ['TR', 'TL', 'TR+C', 'LR', 'LR+G', 'TL'],
      ['.', 'LR', 'TRL', 'LR', 'TL', '.'],
    ]),
  },
  {
    id: 'l09-zerotrust',
    index: 9,
    title: '零信任核心',
    subtitle: '120 秒限时：穿透十字交换核与双重加密校验网关',
    difficulty: '大师',
    size: 6,
    timeLimitSec: 120,
    scrambleSeed: 9137,
    tags: ['6×6', '限时 120s', '十字枢纽'],
    grid: parseGrid([
      ['S:B:SRC', '#', 'RB', 'BL', '#', 'BL'],
      ['TR', 'LR+G', 'BL', '#', 'RB+C', 'D:L:VAULT'],
      ['#', 'RB', 'TB', 'BL', 'TB', 'TB'],
      ['RB', 'LR+C', 'TRBL', 'LR+G', 'TBL', '#'],
      ['TB', '#', 'TB', '#', 'TB', 'BL'],
      ['TR', 'LR', 'TRL', 'LR', 'TRL', 'D:L:AUDIT'],
    ]),
  },
  {
    id: 'l10-backbone',
    index: 10,
    title: '赛博骨干网',
    subtitle: '终极试炼：150 秒内同时点亮 CDN、API 与 DB 三集群',
    difficulty: '大师',
    size: 6,
    timeLimitSec: 150,
    scrambleSeed: 10159,
    tags: ['6×6', '三终点集群', '限时 150s'],
    grid: parseGrid([
      ['#', 'BL', 'RB', 'LR+C', 'LR', 'D:L:CDN'],
      ['RB', 'TL', 'TRB', 'LR', 'BL', '#'],
      ['TB', '#', 'TB', '#', 'TRB', 'D:L:API'],
      ['S:R:SRC', 'LR+G', 'TRBL', 'LR+G', 'TL', 'BL'],
      ['#', 'RB', 'TB+C', '#', 'RB', 'D:L:DB'],
      ['TR', 'TL', 'TR', 'LR', 'TL', '.'],
    ]),
  },
];
