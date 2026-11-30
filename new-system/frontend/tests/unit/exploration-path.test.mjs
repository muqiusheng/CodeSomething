import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pathStages,bridgePath} from '../../src/features/projects/path-stages.ts';

test('the website path starts with the editable page and progressively adds four modules',()=>{
 assert.deepEqual(pathStages.map(stage=>stage.entries.length),[3,4,3]);
 const [foundations,build,electives]=pathStages;
 assert.deepEqual(foundations.entries.map(entry=>entry.href),[
  '/learn/web-basics','/projects/backend-foundations','/projects/sql-foundations',
 ]);
 assert.deepEqual(build.entries.map(entry=>entry.href),[
  '/learn/task-manager/1.0/a-read','/learn/task-manager/1.0/a-create',
  '/learn/task-manager/1.0/a-update-delete',bridgePath,
 ]);
 assert.ok(build.entries[0].links.some(([,link])=>link==='/learn/boot-foundations/1.0/boot-jdbc'));
 assert.ok(build.entries[0].links.some(([,link])=>link.endsWith('feature=read')));
 assert.ok(build.entries[1].links.some(([,link])=>link.endsWith('feature=create')));
 assert.ok(build.entries[2].links.some(([,link])=>link.endsWith('/a-pagination')));
 assert.deepEqual(electives.entries.map(entry=>entry.href),['/projects/collaboration','/projects/tlias','/portfolio']);
 for(const stage of pathStages)for(const entry of stage.entries)assert.ok(entry.level&&entry.action&&entry.result);
});
