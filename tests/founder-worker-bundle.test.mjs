import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {handleRequest as source} from '../cloudflare-worker.mjs';

test('dashboard bundle is deterministic, import-free and preserves private boundaries',async()=>{
  const cmd=()=>JSON.parse(execFileSync(process.execPath,['scripts/bundle-founder-worker.mjs'],{encoding:'utf8'}));
  const manifest=cmd();
  assert.deepEqual(cmd(),manifest);
  const file=new URL('../'+manifest.file,import.meta.url);
  const js=readFileSync(file,'utf8');
  assert.doesNotMatch(js,/^\s*import\s|docs\.google\.com\//m);
  const {default:bundle}=await import(file);
  const base='https://ben-pilot.invalid';
  const env={BEN_BASE_URL:base,GITHUB_CLIENT_ID:'synthetic-id',GITHUB_CLIENT_SECRET:'synthetic-secret',
    DB:{prepare:()=>({first:async()=>({ok:1,n:0})})}};
  for(const [path,method,bindings,status] of [
    ['/api/health','GET',{},503],['/api/health','GET',env,200],
    ['/admin','GET',env,302],['/admin/ask','POST',env,403],
  ]){
    const actual=await bundle.fetch(new Request(base+path,{method}),bindings);
    const expected=await source(new Request(base+path,{method}),bindings);
    assert.equal(actual.status,status);
    assert.deepEqual([...actual.headers],[...expected.headers]);
    assert.equal(await actual.text(),await expected.text());
  }
});
