import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {cpSync,mkdtempSync,readFileSync,rmSync,writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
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

test('M03 inventory carries the WhatsApp directory scope down to each story',()=>{
  const report=JSON.parse(execFileSync(process.execPath,['scripts/audit-roadmap.mjs','--json'],{encoding:'utf8'}));
  const stories=report.modules.find(x=>x.id==='M03').stories;
  assert.deepEqual(stories.map(x=>x.id),['M03-01','M03-02','M03-03','M03-04']);
  assert.match(stories[0].title,/WhatsApp/);
  assert.match(stories[1].title,/human-reviewed/);
  assert.match(stories[2].acceptanceCriteria[0],/not scraped chats/);
  assert.match(stories[3].acceptanceCriteria[0],/not an automatic trigger/);
  assert.ok(report.modules.every(m=>m.stories.every(s=>s.acceptanceCriteria.length)));
});

test('roadmap audit rejects equal-count story drift, missing acceptance, and cycles',()=>{
  const temp=mkdtempSync(join(tmpdir(),'ben-roadmap-audit-'));
  try {
    mkdirSync(join(temp,'scripts'));
    cpSync('scripts/audit-roadmap.mjs',join(temp,'scripts','audit-roadmap.mjs'));
    cpSync('config',join(temp,'config'),{recursive:true});
    const issueFile=join(temp,'config','roadmap-issues.json');
    const moduleFile=join(temp,'config','roadmap-modules.json');
    const issues=JSON.parse(readFileSync(issueFile,'utf8'));
    const original=JSON.stringify(issues);
    const run=()=>spawnSync(process.execPath,[join(temp,'scripts','audit-roadmap.mjs'),'--json'],{encoding:'utf8'});
    const checkFailure=(expected)=>{
      const result=run();
      assert.equal(result.status,1,result.stderr);
      assert.match(result.stderr,expected);
      assert.equal(result.stdout,'','no partial report should look authoritative');
    };
    assert.equal(run().status,0);
    const row=issues.issues.find(x=>x.id==='M03-01');
    const title=row.title;
    row.title='Replace the community with website chat';
    writeFileSync(issueFile,JSON.stringify(issues));
    checkFailure(/Story mapping differs from source for M03-01/);
    row.title=title;
    row.acceptance=[];
    writeFileSync(issueFile,JSON.stringify(issues));
    checkFailure(/No story acceptance criteria for M03-01/);
    writeFileSync(issueFile,original);
    const modules=JSON.parse(readFileSync(moduleFile,'utf8'));
    modules.modules.find(x=>x.id==='P01').depends=['P01'];
    writeFileSync(moduleFile,JSON.stringify(modules));
    checkFailure(/Dependency cycle at P01/);
  } finally {
    rmSync(temp,{recursive:true,force:true});
  }
});
