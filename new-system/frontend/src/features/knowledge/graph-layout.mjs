export const STATUS_ORDER = ['weak', 'in_progress', 'ready', 'mastered', 'not_started'];

export const STATUS_META = {
  mastered: {
    key: 'mastered',
    label: '已掌握',
    shortLabel: '已掌握',
    symbol: '✓',
    description: '练习与考评表现稳定',
  },
  in_progress: {
    key: 'in_progress',
    label: '学习中',
    shortLabel: '学习中',
    symbol: '◐',
    description: '已有作答、实验或示例通过记录',
  },
  weak: {
    key: 'weak',
    label: '待巩固',
    shortLabel: '待巩固',
    symbol: '!',
    description: '存在未掌握错题、待复查项或得分偏低',
  },
  ready: {
    key: 'ready',
    label: '建议下一步',
    shortLabel: '可开始',
    symbol: '→',
    description: '前置知识已就绪，可直接开始练习',
  },
  not_started: {
    key: 'not_started',
    label: '未解锁',
    shortLabel: '未开始',
    symbol: '○',
    description: '建议先完成前置知识点',
  },
};

export const CONFIDENCE_META = {
  unset: {key: 'unset', label: '未标记'},
  shaky: {key: 'shaky', label: '还不稳'},
  solid: {key: 'solid', label: '挺有把握'},
};

export const EDGE_RELATION_META = {
  prerequisite: {key: 'prerequisite', label: '前置依赖'},
  applies_to: {key: 'applies_to', label: '实战应用'},
  related: {key: 'related', label: '相关对照'},
};

export const MAX_NOTE_CODE_POINTS = 1000;

function shortGroupTitle(title) {
  if (!title) return '';
  const parts = String(title).split('·');
  return parts[0].trim();
}

function buildEdgePath(edge, sourceBox, targetBox, mode) {
  const sxCenter = sourceBox.x + sourceBox.width / 2;
  const syCenter = sourceBox.y + sourceBox.height / 2;
  const txCenter = targetBox.x + targetBox.width / 2;
  const tyCenter = targetBox.y + targetBox.height / 2;

  if (mode === 'swimlane') {
    const sameRow = Math.abs(sourceBox.y - targetBox.y) < 4;
    if (sameRow && targetBox.x > sourceBox.x) {
      const gapCount = sourceBox.colIndex !== undefined && targetBox.colIndex !== undefined
        ? targetBox.colIndex - sourceBox.colIndex
        : 1;
      if (gapCount <= 1) {
        const x1 = sourceBox.x + sourceBox.width;
        const y1 = syCenter;
        const x2 = targetBox.x;
        const y2 = tyCenter;
        const midX = (x1 + x2) / 2;
        return {
          d: `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`,
          labelX: midX,
          labelY: (y1 + y2) / 2 - 10,
        };
      }
      // Same-row skip edge arcs cleanly above the intermediate cards.
      const x1 = sxCenter;
      const y1 = sourceBox.y;
      const x2 = txCenter;
      const y2 = targetBox.y;
      const lift = Math.min(34, 18 + gapCount * 4);
      const cy = Math.min(y1, y2) - lift;
      return {
        d: `M ${x1} ${y1} C ${x1} ${cy}, ${x2} ${cy}, ${x2} ${y2}`,
        labelX: (x1 + x2) / 2,
        labelY: cy + 8,
      };
    }

    if (targetBox.y > sourceBox.y) {
      // Cross-swimlane progression exits bottom of source and enters top of target.
      const x1 = sxCenter;
      const y1 = sourceBox.y + sourceBox.height;
      const x2 = txCenter;
      const y2 = targetBox.y;
      const dy = Math.max(24, (y2 - y1) * 0.52);
      return {
        d: `M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`,
        labelX: (x1 + x2) / 2,
        labelY: (y1 + y2) / 2,
      };
    }

    const x1 = sxCenter;
    const y1 = sourceBox.y;
    const x2 = txCenter;
    const y2 = targetBox.y + targetBox.height;
    const dy = Math.max(24, (y1 - y2) * 0.52);
    return {
      d: `M ${x1} ${y1} C ${x1} ${y1 - dy}, ${x2} ${y2 + dy}, ${x2} ${y2}`,
      labelX: (x1 + x2) / 2,
      labelY: (y1 + y2) / 2,
    };
  }

  // Layered mode (left -> right)
  if (targetBox.x > sourceBox.x) {
    const x1 = sourceBox.x + sourceBox.width;
    const y1 = syCenter;
    const x2 = targetBox.x;
    const y2 = tyCenter;
    const dx = x2 - x1;
    const layerSpan = (targetBox.layer ?? 0) - (sourceBox.layer ?? 0);
    const arch = layerSpan > 1 && Math.abs(y2 - y1) < 12 ? -36 : 0;
    const c1x = x1 + Math.max(28, dx * 0.45);
    const c2x = x2 - Math.max(28, dx * 0.45);
    return {
      d: `M ${x1} ${y1} C ${c1x} ${y1 + arch}, ${c2x} ${y2 + arch}, ${x2} ${y2}`,
      labelX: (x1 + x2) / 2,
      labelY: (y1 + y2) / 2 + arch * 0.65 - 8,
    };
  }

  if (Math.abs(targetBox.x - sourceBox.x) < 4) {
    // Same-layer relation arcs cleanly along the right edge of the column.
    const x1 = sourceBox.x + sourceBox.width;
    const y1 = syCenter;
    const x2 = targetBox.x + targetBox.width;
    const y2 = tyCenter;
    const offset = Math.min(48, 28 + Math.abs(y2 - y1) * 0.08);
    return {
      d: `M ${x1} ${y1} C ${x1 + offset} ${y1}, ${x2 + offset} ${y2}, ${x2} ${y2}`,
      labelX: x1 + offset * 0.78,
      labelY: (y1 + y2) / 2,
    };
  }

  // Backward edge arches below the two nodes.
  const x1 = sxCenter;
  const y1 = sourceBox.y + sourceBox.height;
  const x2 = txCenter;
  const y2 = targetBox.y + targetBox.height;
  const curveY = Math.max(y1, y2) + 46;
  return {
    d: `M ${x1} ${y1} C ${x1} ${curveY}, ${x2} ${curveY}, ${x2} ${y2}`,
    labelX: (x1 + x2) / 2,
    labelY: curveY - 8,
  };
}

export function computeGraphLayout(detail) {
  const rawGroups = Array.isArray(detail?.groups) ? [...detail.groups] : [];
  const rawNodes = Array.isArray(detail?.nodes) ? [...detail.nodes] : [];
  const rawEdges = Array.isArray(detail?.edges) ? [...detail.edges] : [];

  rawGroups.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.id).localeCompare(String(b.id)));
  const groupById = new Map(rawGroups.map(group => [group.id, group]));

  const layerMap = new Map();
  for (const node of rawNodes) {
    const layer = Number.isFinite(node.layer) ? node.layer : 0;
    if (!layerMap.has(layer)) layerMap.set(layer, []);
    layerMap.get(layer).push(node);
  }
  const layerKeys = [...layerMap.keys()].sort((a, b) => a - b);
  const maxPerLayer = layerKeys.reduce((max, key) => Math.max(max, layerMap.get(key).length), 0);
  const isSwimlane = layerKeys.length > 10 && maxPerLayer <= 2;

  const nodeWidth = 216;
  const nodeHeight = 92;
  const padX = 36;
  const padY = 32;

  const placedNodes = [];
  const nodeBoxMap = new Map();
  const lanes = [];
  const columns = [];
  let width = 640;
  let height = 360;

  if (isSwimlane) {
    const laneHeaderWidth = 196;
    const laneGap = 24;
    const lanePaddingY = 24;
    const colGap = 40;
    const laneHeight = nodeHeight + lanePaddingY * 2;

    let maxCols = 1;
    let currentY = padY;

    for (const group of rawGroups) {
      const groupNodes = rawNodes
        .filter(node => node.groupId === group.id)
        .sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0) || (a.order ?? 0) - (b.order ?? 0) || String(a.id).localeCompare(String(b.id)));
      maxCols = Math.max(maxCols, groupNodes.length);

      groupNodes.forEach((node, colIndex) => {
        const x = padX + laneHeaderWidth + 24 + colIndex * (nodeWidth + colGap);
        const y = currentY + lanePaddingY;
        const box = {
          id: node.id,
          node,
          x,
          y,
          width: nodeWidth,
          height: nodeHeight,
          layer: node.layer ?? 0,
          colIndex,
        };
        placedNodes.push(box);
        nodeBoxMap.set(node.id, box);
      });

      lanes.push({
        id: group.id,
        title: group.title,
        shortTitle: shortGroupTitle(group.title),
        description: group.description,
        x: padX,
        y: currentY,
        height: laneHeight,
        headerWidth: laneHeaderWidth,
        nodeCount: groupNodes.length,
      });

      currentY += laneHeight + laneGap;
    }

    width = Math.max(760, padX * 2 + laneHeaderWidth + 24 + maxCols * nodeWidth + Math.max(0, maxCols - 1) * colGap);
    height = Math.max(360, currentY - laneGap + padY);
    for (const lane of lanes) {
      lane.width = width - padX * 2;
    }
  } else {
    const headerHeight = 46;
    const colGap = 78;
    const rowGap = 20;
    const maxColumnHeight = maxPerLayer * nodeHeight + Math.max(0, maxPerLayer - 1) * rowGap;
    const contentTop = padY + headerHeight;

    layerKeys.forEach((layer, colIndex) => {
      const colNodes = [...layerMap.get(layer)].sort((a, b) => {
        const ga = groupById.get(a.groupId)?.order ?? 0;
        const gb = groupById.get(b.groupId)?.order ?? 0;
        return ga - gb || (a.order ?? 0) - (b.order ?? 0) || String(a.id).localeCompare(String(b.id));
      });
      const colHeight = colNodes.length * nodeHeight + Math.max(0, colNodes.length - 1) * rowGap;
      const startY = contentTop + Math.round((maxColumnHeight - colHeight) / 2);
      const x = padX + colIndex * (nodeWidth + colGap);

      colNodes.forEach((node, rowIndex) => {
        const y = startY + rowIndex * (nodeHeight + rowGap);
        const box = {
          id: node.id,
          node,
          x,
          y,
          width: nodeWidth,
          height: nodeHeight,
          layer,
          colIndex,
        };
        placedNodes.push(box);
        nodeBoxMap.set(node.id, box);
      });

      const groupCounts = new Map();
      for (const node of colNodes) {
        groupCounts.set(node.groupId, (groupCounts.get(node.groupId) || 0) + 1);
      }
      const dominantGroupId = [...groupCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      const dominantGroup = groupById.get(dominantGroupId);

      columns.push({
        layer,
        x,
        y: padY,
        width: nodeWidth,
        label: dominantGroup ? shortGroupTitle(dominantGroup.title) : `第 ${colIndex + 1} 阶`,
        fullLabel: dominantGroup ? dominantGroup.title : `第 ${colIndex + 1} 阶`,
        nodeCount: colNodes.length,
      });
    });

    width = Math.max(680, padX * 2 + layerKeys.length * nodeWidth + Math.max(0, layerKeys.length - 1) * colGap);
    height = Math.max(380, contentTop + maxColumnHeight + padY);
  }

  const placedEdges = [];
  for (const edge of rawEdges) {
    const sourceBox = nodeBoxMap.get(edge.source);
    const targetBox = nodeBoxMap.get(edge.target);
    if (!sourceBox || !targetBox) continue;
    const geom = buildEdgePath(edge, sourceBox, targetBox, isSwimlane ? 'swimlane' : 'layered');
    placedEdges.push({
      id: edge.id,
      edge,
      source: edge.source,
      target: edge.target,
      relation: edge.relation,
      label: edge.label,
      d: geom.d,
      labelX: geom.labelX,
      labelY: geom.labelY,
    });
  }

  return {
    mode: isSwimlane ? 'swimlane' : 'layered',
    width,
    height,
    lanes,
    columns,
    nodes: placedNodes,
    edges: placedEdges,
  };
}

export function collectLineage(nodeId, edges) {
  if (!nodeId) {
    return {
      ancestors: new Set(),
      descendants: new Set(),
      directRelated: new Set(),
      highlightedNodes: new Set(),
      highlightedEdges: new Set(),
    };
  }

  const upstream = new Map();
  const downstream = new Map();
  const nonPrereq = [];

  for (const edge of edges || []) {
    if (edge.relation === 'prerequisite') {
      if (!upstream.has(edge.target)) upstream.set(edge.target, []);
      upstream.get(edge.target).push(edge);
      if (!downstream.has(edge.source)) downstream.set(edge.source, []);
      downstream.get(edge.source).push(edge);
    } else {
      nonPrereq.push(edge);
    }
  }

  const ancestors = new Set();
  const highlightedEdges = new Set();
  const upQueue = [nodeId];
  while (upQueue.length > 0) {
    const current = upQueue.shift();
    for (const edge of upstream.get(current) || []) {
      highlightedEdges.add(edge.id);
      if (!ancestors.has(edge.source) && edge.source !== nodeId) {
        ancestors.add(edge.source);
        upQueue.push(edge.source);
      }
    }
  }

  const descendants = new Set();
  const downQueue = [nodeId];
  while (downQueue.length > 0) {
    const current = downQueue.shift();
    for (const edge of downstream.get(current) || []) {
      highlightedEdges.add(edge.id);
      if (!descendants.has(edge.target) && edge.target !== nodeId) {
        descendants.add(edge.target);
        downQueue.push(edge.target);
      }
    }
  }

  const directRelated = new Set();
  for (const edge of nonPrereq) {
    if (edge.source === nodeId) {
      directRelated.add(edge.target);
      highlightedEdges.add(edge.id);
    } else if (edge.target === nodeId) {
      directRelated.add(edge.source);
      highlightedEdges.add(edge.id);
    }
  }

  const highlightedNodes = new Set([nodeId, ...ancestors, ...descendants, ...directRelated]);
  return {ancestors, descendants, directRelated, highlightedNodes, highlightedEdges};
}

export function filterGraphNodes(nodes, {status = 'all', groupId = 'all', query = '', pinnedOnly = false} = {}) {
  const normalizedQuery = String(query || '').trim().toLowerCase();
  const matched = new Set();
  for (const node of nodes || []) {
    if (status !== 'all' && node.status !== status) continue;
    if (groupId !== 'all' && node.groupId !== groupId) continue;
    if (pinnedOnly && !node.pinned) continue;
    if (normalizedQuery) {
      const haystack = `${node.title || ''} ${node.summary || ''} ${node.evidenceSummary || ''}`.toLowerCase();
      if (!haystack.includes(normalizedQuery)) continue;
    }
    matched.add(node.id);
  }
  return matched;
}

export function countCodePoints(text) {
  return Array.from(String(text ?? '')).length;
}

export function validateNoteDraft(note, confidence) {
  const trimmed = String(note ?? '').trim();
  const length = countCodePoints(trimmed);
  if (length > MAX_NOTE_CODE_POINTS) {
    return {valid: false, trimmed, length, error: `笔记最多 ${MAX_NOTE_CODE_POINTS} 字（当前 ${length} 字）。`};
  }
  if (!['unset', 'shaky', 'solid'].includes(confidence)) {
    return {valid: false, trimmed, length, error: '请选择有效的心得把握程度。'};
  }
  return {valid: true, trimmed, length, error: null};
}
