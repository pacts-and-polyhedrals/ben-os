import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sourcesFor } from '../src/knowledge.mjs';

test('source metadata keeps draft attribution without Drive locators',()=>{
 const files=['charter.json','launch-actions.json','source-registry.json'];
 for(const file of files){
  const contents=readFileSync(new URL('../config/'+file,import.meta.url),'utf8');
  assert.doesNotMatch(contents,/https?:\/\/(?:docs|drive)\.google\.com\//,file);
  JSON.parse(contents);
 }
 const [source]=sourcesFor([{sourceId:'BEN-01'}]);
 assert.deepEqual(Object.keys(source).sort(),['id','status','title']);
 assert.equal(source.id,'BEN-01');
 assert.match(source.status,/draft|proposed/i);
});
