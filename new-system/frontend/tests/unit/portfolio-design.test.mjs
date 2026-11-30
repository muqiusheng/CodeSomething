import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyDesign,parseDesign,serializeDesign} from '../../src/features/portfolio/portfolio-design.ts';
import {portfolioTemplates,templateDesign} from '../../src/features/portfolio/portfolio-workshop.ts';

test('all three templates produce four Markdown sections and round-trip without changing text',()=>{
 assert.equal(portfolioTemplates.length,3);
 for(const template of portfolioTemplates){
  const fields=templateDesign(template);
  assert.ok(fields.tables.includes('reservations'));
  assert.ok(fields.api.includes('/api/resources'));
  const markdown=serializeDesign(fields);
  assert.equal(markdown.match(/^## /gm).length,4);
  assert.deepEqual(parseDesign(markdown),fields);
 }
});

test('legacy free text can be edited as-is or saved alongside the new design',()=>{
 const old='第一版笔记\n\n## 核心数据表与字段\n  不丢原文。\n';
 assert.deepEqual(parseDesign(old),{...emptyDesign,legacy:old});
 assert.equal(serializeDesign(parseDesign(old)),old);
 const fields={...templateDesign(portfolioTemplates[0]),legacy:old};
 assert.deepEqual(parseDesign(serializeDesign(fields)),fields);
});

test('Markdown in a field cannot become a workshop heading or marker',()=>{
 const fields={...emptyDesign,scope:'\n范围\n## 核心数据表与字段\n\\保留反斜杠\n<!-- /maqibu-design-v1 -->\n',tables:'  主键\n'};
 assert.deepEqual(parseDesign(serializeDesign(fields)),fields);
 assert.equal(serializeDesign(emptyDesign),'');
});
