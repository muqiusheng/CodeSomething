import type {
  DifficultyConfig,
  EnemyPacket,
  PacketKind,
  WordEntry,
  WordPackId,
} from './types';
import {getWordsForPack} from './wordBank';

let idSeq = 1;
export function nextEntityId(prefix: string): string {
  idSeq += 1;
  return `${prefix}_${idSeq}_${Math.random().toString(36).slice(2, 6)}`;
}

export function currentWordOf(packet: EnemyPacket): string {
  return packet.stages[packet.stageIndex] ?? '';
}

export function currentHintOf(packet: EnemyPacket): string {
  return packet.hints[packet.stageIndex] ?? '';
}

export function computeWaveTarget(wave: number): number {
  return 7 + wave * 3;
}

export function computeSpawnInterval(config: DifficultyConfig, wave: number): number {
  const reduced = config.spawnIntervalMs - (wave - 1) * 145;
  return Math.max(config.minSpawnIntervalMs, reduced);
}

export function computeMetrics(correctChars: number, totalChars: number, elapsedMs: number): {
  wpm: number;
  cpm: number;
  accuracy: number;
} {
  const accuracy =
    totalChars === 0
      ? 100
      : Math.max(0, Math.min(100, Math.round((correctChars / totalChars) * 100)));
  if (elapsedMs < 1500 || correctChars === 0) {
    return {wpm: 0, cpm: 0, accuracy};
  }
  const minutes = elapsedMs / 60000;
  const cpm = Math.round(correctChars / minutes);
  const wpm = Math.round(correctChars / 5 / minutes);
  return {wpm, cpm, accuracy};
}

/** Estimate rendered pixel width of a threat node (including Boss armor badges and lock pill). */
export function estimatePacketWidthPx(kind: PacketKind, stages: readonly string[], arenaWidthPx: number): number {
  const maxLen = Math.max(4, ...stages.map(w => w.length));
  const isNarrow = arenaWidthPx <= 520;
  const charPx = isNarrow ? 9.5 : 11;
  const maxCap = isNarrow ? Math.min(198, Math.max(120, arenaWidthPx - 16)) : 230;
  if (kind === 'boss') {
    const minW = isNarrow ? 142 : 164;
    return Math.min(maxCap, Math.max(minW, maxLen * charPx + 66));
  }
  if (kind === 'flash') {
    const minW = isNarrow ? 114 : 132;
    return Math.min(maxCap, Math.max(minW, maxLen * charPx + 58));
  }
  const minW = isNarrow ? 108 : 124;
  return Math.min(maxCap, Math.max(minW, maxLen * charPx + 50));
}

/** Compute safe [minX, maxX] percentage bounds so the centered node never clips past arena edges. */
export function getSafeXBounds(
  kind: PacketKind,
  stages: readonly string[],
  arenaWidthPx: number,
): {minX: number; maxX: number} {
  const safeArenaWidth = Math.max(240, arenaWidthPx);
  const packetWidth = estimatePacketWidthPx(kind, stages, safeArenaWidth);
  const halfPercent = ((packetWidth / 2 + 10) / safeArenaWidth) * 100;
  const minX = Math.min(48, Math.max(10, Math.ceil(halfPercent * 10) / 10));
  const maxX = Math.max(52, Math.round((100 - minX) * 10) / 10);
  return {minX, maxX};
}

/** Clamp an existing packet's horizontal center percentage for the current arena width. */
export function clampPacketX(packet: EnemyPacket, arenaWidthPx: number): number {
  const {minX, maxX} = getSafeXBounds(packet.kind, packet.stages, arenaWidthPx);
  return Math.max(minX, Math.min(maxX, packet.x));
}

function pickWordEntry(
  pool: readonly WordEntry[],
  excludedFirstChars: Set<string>,
  predicate?: (entry: WordEntry) => boolean,
): WordEntry {
  const filtered = predicate ? pool.filter(predicate) : [...pool];
  const source = filtered.length > 0 ? filtered : [...pool];
  const uniqueFirst = source.filter(item => !excludedFirstChars.has(item.word[0] ?? ''));
  const candidates = uniqueFirst.length > 0 ? uniqueFirst : source;
  return candidates[Math.floor(Math.random() * candidates.length)]!;
}

/** Pick an x-coordinate within safe [minX, maxX] bounds avoiding overlap near the top. */
function pickLaneX(
  existing: readonly EnemyPacket[],
  minX: number,
  maxX: number,
): number {
  if (maxX <= minX) return 50;
  const topPeers = existing.filter(p => p.y < 30);
  let bestX = (minX + maxX) / 2;
  let bestDistance = -1;

  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = minX + Math.random() * (maxX - minX);
    const minDist =
      topPeers.length === 0
        ? 999
        : Math.min(...topPeers.map(peer => Math.abs(peer.x - candidate)));
    if (minDist > bestDistance) {
      bestDistance = minDist;
      bestX = candidate;
    }
  }
  return Math.round(bestX * 10) / 10;
}

export function spawnEnemyPacket(
  pack: WordPackId,
  config: DifficultyConfig,
  wave: number,
  existing: readonly EnemyPacket[],
  gameTimeMs: number,
  arenaWidthPx = 760,
): EnemyPacket {
  const pool = getWordsForPack(pack);
  const usedFirstChars = new Set(
    existing.map(item => (currentWordOf(item)[0] ?? '').toLowerCase()),
  );

  // Determine packet kind without inflating flashChance when Boss is not unlocked
  const activeBossCount = existing.filter(item => item.kind === 'boss').length;
  const canSpawnBoss = wave >= config.bossWaveStart && activeBossCount < 2;
  const effectiveBossChance = canSpawnBoss ? config.bossChance : 0;
  const roll = Math.random();

  let kind: PacketKind = 'normal';
  if (roll < effectiveBossChance) {
    kind = 'boss';
  } else if (roll < effectiveBossChance + config.flashChance) {
    kind = 'flash';
  }

  const waveSpeed = config.baseSpeed + (wave - 1) * config.speedRampPerWave;

  if (kind === 'boss') {
    const first = pickWordEntry(pool, usedFirstChars, e => e.word.length >= 5);
    const secondPool = pool.filter(e => e.word !== first.word && e.word.length >= 4);
    const second =
      secondPool[Math.floor(Math.random() * secondPool.length)] ??
      pickWordEntry(pool, new Set([first.word[0] ?? '']));
    const stages = [first.word, second.word];
    const {minX, maxX} = getSafeXBounds('boss', stages, arenaWidthPx);
    return {
      id: nextEntityId('pkt'),
      kind: 'boss',
      stages,
      hints: [first.hint, second.hint],
      stageIndex: 0,
      typedIndex: 0,
      tag: first.tag,
      x: pickLaneX(existing, minX, maxX),
      y: 2,
      baseSpeed: waveSpeed * 0.62,
      shakeUntil: 0,
      slowedUntil: 0,
      hitFlashUntil: 0,
      spawnedAt: gameTimeMs,
    };
  }

  if (kind === 'flash') {
    const entry = pickWordEntry(pool, usedFirstChars, e => e.word.length <= 6);
    const stages = [entry.word];
    const {minX, maxX} = getSafeXBounds('flash', stages, arenaWidthPx);
    return {
      id: nextEntityId('pkt'),
      kind: 'flash',
      stages,
      hints: [entry.hint],
      stageIndex: 0,
      typedIndex: 0,
      tag: entry.tag,
      x: pickLaneX(existing, minX, maxX),
      y: 2,
      baseSpeed: waveSpeed * 1.42,
      shakeUntil: 0,
      slowedUntil: 0,
      hitFlashUntil: 0,
      spawnedAt: gameTimeMs,
    };
  }

  const entry = pickWordEntry(pool, usedFirstChars);
  const stages = [entry.word];
  const {minX, maxX} = getSafeXBounds('normal', stages, arenaWidthPx);
  return {
    id: nextEntityId('pkt'),
    kind: 'normal',
    stages,
    hints: [entry.hint],
    stageIndex: 0,
    typedIndex: 0,
    tag: entry.tag,
    x: pickLaneX(existing, minX, maxX),
    y: 2,
    baseSpeed: waveSpeed * (0.94 + Math.random() * 0.14),
    shakeUntil: 0,
    slowedUntil: 0,
    hitFlashUntil: 0,
    spawnedAt: gameTimeMs,
  };
}

/** Find the closest-to-gateway packet whose current stage starts with `char`. */
export function findAutoLockTarget(
  packets: readonly EnemyPacket[],
  char: string,
): EnemyPacket | null {
  const lower = char.toLowerCase();
  let chosen: EnemyPacket | null = null;
  for (const packet of packets) {
    const word = currentWordOf(packet);
    if (word.length > 0 && word[0]!.toLowerCase() === lower) {
      if (!chosen || packet.y > chosen.y) {
        chosen = packet;
      }
    }
  }
  return chosen;
}

/** Cycle lock to the next threat packet ordered by proximity to gateway (closest first). */
export function pickNextCycleTarget(
  packets: readonly EnemyPacket[],
  currentLockedId: string | null,
): EnemyPacket | null {
  if (packets.length === 0) return null;
  const sorted = [...packets].sort((a, b) => b.y - a.y);
  if (!currentLockedId) return sorted[0] ?? null;
  const idx = sorted.findIndex(item => item.id === currentLockedId);
  if (idx === -1) return sorted[0] ?? null;
  return sorted[(idx + 1) % sorted.length] ?? null;
}

export function scoreForPacket(
  packet: EnemyPacket,
  combo: number,
  multiplier: number,
  isArmorCrack = false,
): number {
  const comboFactor = 1 + Math.min(combo, 50) * 0.04;
  if (isArmorCrack) {
    return Math.round(70 * comboFactor * multiplier);
  }
  const base = packet.kind === 'boss' ? 240 : packet.kind === 'flash' ? 135 : 95;
  const lengthBonus = currentWordOf(packet).length * 8;
  return Math.round((base + lengthBonus) * comboFactor * multiplier);
}

export function empGainForPacket(packet: EnemyPacket, isArmorCrack = false): number {
  if (isArmorCrack) return 10;
  if (packet.kind === 'boss') return 24;
  if (packet.kind === 'flash') return 15;
  return 11;
}
