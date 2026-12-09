import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join,dirname} from 'node:path';

test('read-only source verifier accepts the exact approved transfer and refuses modified or extra contents',()=>{
 const root=mkdtempSync(join(tmpdir(),'ben-source-test-'));
 try {
  const repo=join(root,'repo'), source=join(root,'source');
  mkdirSync(repo);mkdirSync(source);
  const git=(...args)=>execFileSync('git',args,{cwd:repo,stdio:['ignore','pipe','pipe']});
  git('init','-q');git('config','user.name','Synthetic');git('config','user.email','synthetic@example.test');
  git('commit','--allow-empty','-qm','baseline');const baseline=git('rev-parse','HEAD').toString().trim();
  const file='docs/Pilot notes.md';
  mkdirSync(join(repo,dirname(file)));
  const original=Buffer.from('Unchanged UTF-8 original: prueba, sí.\n');
  writeFileSync(join(repo,file),original);
  git('add','--',file);git('commit','-qm','release');const candidate=git('rev-parse','HEAD').toString().trim();
  mkdirSync(join(source,dirname(file)));writeFileSync(join(source,file),original);
  const script=resolve('scripts/verify-founder-source-transfer.mjs');
  const verify=()=>spawnSync(process.execPath,[script,baseline,candidate,source],{cwd:repo,encoding:'utf8'});
  const ok=verify();assert.equal(ok.status,0,ok.stderr);assert.equal(JSON.parse(ok.stdout).verifiedFiles,1);
  writeFileSync(join(source,file),Buffer.from('Different'));
  const bad=verify();assert.equal(bad.status,1);assert.match(bad.stderr,/Byte mismatch/);
  writeFileSync(join(source,file),original);writeFileSync(join(source,'worker-secret.txt'),'synthetic check only');
  const extra=verify();assert.equal(extra.status,1);assert.match(extra.stderr,/Unexpected transfer item/);
 } finally {rmSync(root,{recursive:true,force:true});}
});
