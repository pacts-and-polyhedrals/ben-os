import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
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
