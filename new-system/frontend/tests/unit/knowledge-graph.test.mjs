import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  collectLineage,
  computeGraphLayout,
  filterGraphNodes,
  validateNoteDraft,
} from '../../src/features/knowledge/graph-layout.mjs';
import {resolveWorkspaceSpace} from '../../src/components/layout/exploration-routes.mjs';

const PACKS_DIR = path.resolve('..', 'course-packs', 'knowledge-graph');

function loadGraphFixture(filename) {
  const raw = JSON.parse(fs.readFileSync(path.join(PACKS_DIR, filename), 'utf8'));
  return {
    groups: raw.groups,
    nodes: raw.nodes.map((node, index) => ({
      ...node,
      status: index === 0 ? 'mastered' : index === 1 ? 'weak' : index === 2 ? 'in_progress' : 'ready',
      scorePercent: index === 0 ? 95 : index === 1 ? 45 : null,
      mistakeCount: index === 1 ? 2 : 0,
      evidenceSummary: `测试证据 ${node.title}`,
      prerequisiteIds: [],
      dependentIds: [],
      pinned: index === 1,
      confidence: index === 0 ? 'solid' : 'unset',
      hasNote: index === 0,
      primaryAction: node.links[0],
    })),
    edges: raw.edges,
  };
}

function boxesOverlap(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

test('computeGraphLayout produces non-overlapping layouts and valid SVG paths for all 3 real packs', () => {
  const expectations = [
    {file: 'database-systems.json', mode: 'layered', nodeCount: 28, edgeCount: 34},
    {file: 'information-security.json', mode: 'layered', nodeCount: 26, edgeCount: 30},
    {file: 'web-journey.json', mode: 'swimlane', nodeCount: 27, edgeCount: 30},
  ];

  for (const item of expectations) {
    const fixture = loadGraphFixture(item.file);
    const layout = computeGraphLayout(fixture);

    assert.equal(layout.mode, item.mode, item.file);
    assert.equal(layout.nodes.length, item.nodeCount, item.file);
    assert.equal(layout.edges.length, item.edgeCount, item.file);
    assert.ok(Number.isFinite(layout.width) && layout.width > 0);
    assert.ok(Number.isFinite(layout.height) && layout.height > 0);

    for (const placed of layout.nodes) {
      assert.ok(Number.isFinite(placed.x) && Number.isFinite(placed.y));
      assert.ok(placed.x >= 0 && placed.y >= 0);
      assert.ok(placed.x + placed.width <= layout.width);
      assert.ok(placed.y + placed.height <= layout.height);
    }

    for (let i = 0; i < layout.nodes.length; i++) {
      for (let j = i + 1; j < layout.nodes.length; j++) {
        assert.equal(
          boxesOverlap(layout.nodes[i], layout.nodes[j]),
          false,
          `${item.file}: ${layout.nodes[i].id} overlaps ${layout.nodes[j].id}`,
        );
      }
    }

    for (const edge of layout.edges) {
      assert.match(edge.d, /^M\s+-?\d+(\.\d+)?\s+-?\d+(\.\d+)?\s+C\s+/, `${item.file}: invalid path ${edge.id}`);
      assert.equal(edge.d.includes('NaN'), false, `${item.file}: NaN in path ${edge.id}`);
      assert.ok(Number.isFinite(edge.labelX) && Number.isFinite(edge.labelY));
    }

    if (item.mode === 'swimlane') {
      assert.equal(layout.lanes.length, 5);
    } else {
      assert.ok(layout.columns.length >= 5);
    }
  }
});

test('collectLineage traverses multi-hop prerequisite ancestors, descendants, and related links', () => {
  const edges = [
    {id: 'e1', source: 'n1', target: 'n2', relation: 'prerequisite', label: '前置'},
    {id: 'e2', source: 'n2', target: 'n3', relation: 'prerequisite', label: '前置'},
    {id: 'e3', source: 'n3', target: 'n4', relation: 'prerequisite', label: '前置'},
    {id: 'e4', source: 'n2', target: 'n5', relation: 'related', label: '对比'},
    {id: 'e5', source: 'n1', target: 'n6', relation: 'applies_to', label: '应用'},
  ];

  const lineage = collectLineage('n2', edges);
  assert.deepEqual([...lineage.ancestors], ['n1']);
  assert.deepEqual([...lineage.descendants].sort(), ['n3', 'n4']);
  assert.deepEqual([...lineage.directRelated], ['n5']);
  assert.deepEqual([...lineage.highlightedEdges].sort(), ['e1', 'e2', 'e3', 'e4']);
  assert.equal(lineage.highlightedNodes.has('n6'), false);
});

test('filterGraphNodes filters by status, groupId, pinnedOnly, and search query', () => {
  const nodes = [
    {id: 'a', title: '主键约束', summary: '唯一标识每行', evidenceSummary: '得分 90%', status: 'mastered', groupId: 'g1', pinned: false},
    {id: 'b', title: '外键约束', summary: '表间参照完整性', evidenceSummary: '未掌握错题 2 道', status: 'weak', groupId: 'g1', pinned: true},
    {id: 'c', title: '连接查询', summary: '多表 JOIN', evidenceSummary: '得分 70%', status: 'in_progress', groupId: 'g2', pinned: true},
  ];

  assert.deepEqual([...filterGraphNodes(nodes, {status: 'weak'})], ['b']);
  assert.deepEqual([...filterGraphNodes(nodes, {pinnedOnly: true})], ['b', 'c']);
  assert.deepEqual([...filterGraphNodes(nodes, {groupId: 'g2', pinnedOnly: true})], ['c']);
  assert.deepEqual([...filterGraphNodes(nodes, {query: 'join'})], ['c']);
  assert.deepEqual([...filterGraphNodes(nodes, {query: '错题'})], ['b']);
});

test('validateNoteDraft enforces 1000 Unicode code point limit and valid confidence', () => {
  assert.equal(validateNoteDraft('  主键唯一且非空  ', 'solid').valid, true);
  assert.equal(validateNoteDraft('👍'.repeat(1000), 'shaky').valid, true);
  assert.equal(validateNoteDraft('👍'.repeat(1001), 'unset').valid, false);
  assert.equal(validateNoteDraft('ok', 'invalid').valid, false);
});

test('resolveWorkspaceSpace keeps /graph workspace context for school and explore spaces', () => {
  assert.equal(resolveWorkspaceSpace('/graph', '', null), 'school');
  assert.equal(resolveWorkspaceSpace('/graph', '?space=explore', null), 'explore');
  assert.equal(resolveWorkspaceSpace('/graph', '', 'explore'), 'explore');
  assert.equal(resolveWorkspaceSpace('/graph', '?space=school', 'explore'), 'school');
});
