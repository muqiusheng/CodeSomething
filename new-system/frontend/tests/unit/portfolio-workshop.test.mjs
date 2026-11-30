import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  coreInstructions,
  explanationPromptsFor,
  findTemplate,
  portfolioTemplates,
  skeletonInstructions,
  templateDesign,
} from '../../src/features/portfolio/portfolio-workshop.ts';

test('each portfolio template keeps consistent domain terminology across all 5 steps', () => {
  const equipment = findTemplate('equipment');
  const eqText = [
    templateDesign(equipment).api,
    ...skeletonInstructions(equipment).map(i => i.title + i.instruction + i.expected + i.pitfall),
    ...coreInstructions(equipment).map(i => i.title + i.instruction + i.expected + i.pitfall),
    ...explanationPromptsFor(equipment).map(([, t, tip]) => t + tip),
  ].join('\n');
  assert.match(eqText, /借用/);
  assert.match(eqText, /归还/);
  assert.match(eqText, /最后一台相机/);
  assert.equal(/预约|取消预约/.test(eqText), false);

  const events = findTemplate('events');
  const evText = [
    templateDesign(events).api,
    ...skeletonInstructions(events).map(i => i.title + i.instruction + i.expected + i.pitfall),
    ...coreInstructions(events).map(i => i.title + i.instruction + i.expected + i.pitfall),
    ...explanationPromptsFor(events).map(([, t, tip]) => t + tip),
  ].join('\n');
  assert.match(evText, /报名/);
  assert.match(evText, /取消报名/);
  assert.equal(/借用|预约/.test(evText), false);

  for (const tpl of portfolioTemplates) {
    assert.equal(explanationPromptsFor(tpl).length, 4);
    assert.equal(skeletonInstructions(tpl).length, 3);
    assert.equal(coreInstructions(tpl).length, 4);
  }
});
