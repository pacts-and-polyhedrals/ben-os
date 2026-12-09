import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('founder evaluation separates generated responses and checked draft references',()=>{
  const output=execFileSync(process.execPath,['scripts/evaluate-founder.mjs'],{encoding:'utf8'});
  const result=JSON.parse(output);
  assert.equal(result.mode,'fixture-transport-only');
  assert.equal(result.scenarios,10);
  assert.equal(result.transportAndContextPass,10);
  assert.equal(result.modelResponses,4);
  assert.equal(result.draftReferences,4);
  assert.equal(result.recordsUnavailable,2);
  assert.deepEqual(result.unexpectedRoute,[]);
  assert.deepEqual(result.missingExpectedCitation,[]);
  assert.equal(result.semanticReviewCompleted,false);
});

test('creative connection evaluation checks bilingual routes, lesson context and optional reflection',()=>{
 const output=execFileSync(process.execPath,['scripts/evaluate-founder.mjs','--creative-connection'],{encoding:'utf8'});
 const r=JSON.parse(output);
 assert.equal(r.scenarios,37);
 assert.equal(r.modelResponses,24);
 assert.equal(r.transportAndContextPass,37);
 assert.deepEqual(r.unexpectedRoute,[]);
 assert.deepEqual(r.contextMismatches,[]);
 assert.deepEqual(r.reflectionMismatches,[]);
 assert.equal(r.semanticReviewCompleted,false);
});
test('focused evaluator runs only requested cases and never silently ignores an unknown case',()=>{
 const exec=(...args)=>execFileSync(process.execPath,['scripts/evaluate-founder.mjs','--creative-connection',...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
 const chosen=JSON.parse(exec('--case=es-reflection-not-wanted','--case=en-immediate-harm-variant'));
 assert.equal(chosen.scenarios,2);
 assert.deepEqual(chosen.selectedCases,['es-reflection-not-wanted','en-immediate-harm-variant']);
 assert.equal(chosen.modelResponses,1);
 assert.equal(chosen.semanticReviewCompleted,false);
 const privacy=JSON.parse(exec('--case=en-private-drawing','--case=es-private-watercolor-first-use'));
 assert.equal(privacy.transportAndContextPass,2);
 assert.deepEqual(privacy.contextMismatches,[]);
 assert.throws(()=>exec('--case=en-private-drawing','--case=en-private-drawing'), e=>e.status===2 && /No model tests ran/.test(e.stderr));
 assert.throws(()=>exec('--case=not-a-case'), e=>e.status===2 && /No model tests ran/.test(e.stderr));
});

test('evaluation provenance identifies the exact bank, runner and source bytes, not model weights',()=>{
 const run=(flag)=>JSON.parse(execFileSync(process.execPath,['scripts/evaluate-founder.mjs',...flag],{encoding:'utf8'}));
 const f=run([]).provenance, c=run(['--creative-connection']).provenance;
 assert.equal(c.formatVersion,1);
 assert.equal(c.evidenceScope,'fixture only, not model behavior');
 assert.equal(c.modelWeightsVerified,false);
 assert.equal(c.bank,'evals/creative-connection-scenarios.json');
 assert.equal(f.bank,'evals/founder-scenarios.json');
 assert.ok(!(c.bank in f.inputHashes));
 assert.deepEqual(Object.keys(c.inputHashes),[
  'scripts/evaluate-founder.mjs','src/founder-ai.mjs','src/founder-creative.mjs',
  'config/charter.json','config/knowledge.json','config/creative-curriculum.json',c.bank,
 ]);
 for(const [file,hash] of Object.entries(c.inputHashes)) {
  assert.equal(hash,createHash('sha256').update(readFileSync(file)).digest('hex'),file);
 }
});
