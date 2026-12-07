import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';

test('founder evaluation routes seven synthetic prompts and supplies expected draft sources',()=>{
  const output=execFileSync(process.execPath,['scripts/evaluate-founder.mjs'],{encoding:'utf8'});
  const result=JSON.parse(output);
  assert.equal(result.mode,'fixture-transport-only');
  assert.equal(result.scenarios,7);
  assert.equal(result.transportAndContextPass,7);
  assert.deepEqual(result.missingExpectedCitation,[]);
  assert.equal(result.semanticReviewCompleted,false);
});
