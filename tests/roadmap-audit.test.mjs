import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {test} from 'node:test';

test('roadmap inventory is complete, dependency ordered and does not imply independent validation',()=>{
  const report=JSON.parse(execFileSync(process.execPath,['scripts/audit-roadmap.mjs','--json'],{encoding:'utf8'}));
  assert.equal(report.counts.modules,53);
  assert.equal(report.counts.stories,212);
  assert.equal(report.counts.claimedProductionComplete,0);
  assert.equal(report.counts.prototypePartial+report.counts.planned,53);
  const seen=new Set();
  for(const row of report.modules){
    assert.ok(row.dependsOn.every(id=>seen.has(id)),row.id+' emitted before dependency');
    assert.equal(row.independentReview,'not_performed_by_inventory');
    assert.ok(row.acceptanceCriteria.length>0,row.id);
    seen.add(row.id);
  }
});
