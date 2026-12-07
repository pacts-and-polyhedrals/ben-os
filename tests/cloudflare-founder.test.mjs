import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleRequest } from '../cloudflare-worker.mjs';
const BASE='https://ben-os-staging.selvagrow7.workers.dev';
const identitySchema=readFileSync(new URL('../ben-pilot-identity-schema.sql', import.meta.url), 'utf8');
const migration=readFileSync(new URL('../ben-founder-schema.sql', import.meta.url), 'utf8');
function dbMock(){
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys=ON;');
  sqlite.exec(identitySchema);
  function stmt(sql, args=[]){return {
    bind(...next){return stmt(sql, next)},
    async first(){return sqlite.prepare(sql).get(...args) || null},
    async all(){return {results:sqlite.prepare(sql).all(...args)}},
    async run(){return {meta:{changes:sqlite.prepare(sql).run(...args).changes}}},
  }}
  return {raw:sqlite,prepare:sql=>stmt(sql),async batch(statements){
    sqlite.exec('BEGIN');try{const out=[];for(const statement of statements)out.push(await statement.run());sqlite.exec('COMMIT');return out}catch(e){sqlite.exec('ROLLBACK');throw e}
  }};
}
const req=(path,opts={})=>new Request(BASE+path,opts);
const cookie=(res,name)=>res.headers.getSetCookie().find(x=>x.startsWith(name+'='))?.split(';')[0]||'';
function env(){return {DB:dbMock(),GITHUB_CLIENT_ID:'Iv1.test',GITHUB_CLIENT_SECRET:'secret',BEN_BASE_URL:BASE,BEN_FOUNDER_GITHUB_IDS:'289798828'}};
const mockGitHub=async url=>url.includes('access_token')?Response.json({access_token:'sample'}):Response.json({id:289798828,login:'pacts-and-polyhedrals',name:'BEN Founder'});
async function login(environment){const start=await handleRequest(req('/auth/github'),environment,mockGitHub);const s=new URL(start.headers.get('location')).searchParams.get('state');const callback=await handleRequest(req(`/auth/github/callback?state=${s}&code=fake`,{headers:{cookie:cookie(start,'__Host-ben_oauth_state')}}),environment,mockGitHub);assert.equal(callback.status,302);const ses=cookie(callback,'__Host-ben_session');const csrf=environment.DB.raw.prepare('SELECT csrf FROM sessions').get().csrf;return {session:ses,csrf};}
function form({csrf,actionId='ACT-001',state='in_progress',publicNote='The founders started the document review.',evidenceRef='DOC-REF-3'}={}){return new URLSearchParams({csrf,actionId,state,publicNote,evidenceRef});}
function post(session,params,origin=BASE){return req('/admin/task',{method:'POST',headers:{cookie:session,origin},body:form(params)})}

test('staging login and health work before the new migration',async()=>{const e=env(),{session}=await login(e);const h=await (await handleRequest(req('/api/health'),e)).json();assert.equal(h.databaseConnected,true);assert.equal(h.founderWorkspaceReady,false);const dash=await handleRequest(req('/admin',{headers:{cookie:session}}),e);assert.equal(dash.status,200);assert.match(await dash.text(),/One more setup step required/);});
test('no private board info is returned to guests',async()=>{const e=env();e.DB.raw.exec(migration);const a=await handleRequest(req('/api/steward/launch'),e);assert.equal(a.status,403);const b=await handleRequest(req('/admin'),e);assert.equal(b.status,302);const c=await handleRequest(req('/admin/task',{method:'POST',headers:{origin:BASE},body:form({csrf:'x'})}),e);assert.equal(c.status,403);});
test('isolated identity bootstrap and board migration can safely rerun',async()=>{const e=env(); e.DB.raw.exec(migration); const {session}=await login(e); e.DB.raw.exec(identitySchema); e.DB.raw.exec(migration); assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('users','oauth_states','sessions','audit','founder_updates')").get().n,5); assert.equal((await (await handleRequest(req('/api/me',{headers:{cookie:session}}),e)).json()).user.role,'founder');});
test('founder board lists 22 correct source tasks, all unstarted before progress',async()=>{const e=env();e.DB.raw.exec(migration);const {session}=await login(e);const r=await handleRequest(req('/api/steward/launch',{headers:{cookie:session}}),e);assert.equal(r.status,200);const x=await r.json();assert.equal(x.actions.length,22);assert.equal(x.totals.not_started,22);assert.ok(x.actions.find(a=>a.id==='ACT-001'&&a.title==='Review and agree Charter and Code'));const page=await handleRequest(req('/admin',{headers:{cookie:session}}),e);assert.match(await page.text(),/ACT-022/);});
test('founder can update one task with a CSRF-protected form, creating audit record',async()=>{const e=env();e.DB.raw.exec(migration);const {session,csrf}=await login(e);const r=await handleRequest(post(session,{csrf}),e);assert.equal(r.status,303);assert.equal(r.headers.get('location'),'/admin?updated=ACT-001');const row=e.DB.raw.prepare('SELECT * FROM founder_updates WHERE action_id=?').get('ACT-001');assert.equal(row.state,'in_progress');assert.equal(row.public_note,'The founders started the document review.');assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM audit').get().n,1);const x=await (await handleRequest(req('/api/steward/launch',{headers:{cookie:session}}),e)).json();assert.equal(x.totals.in_progress,1);assert.equal(x.totals.not_started,21);});
test('without CSRF or with hostile origin, updates cannot occur',async()=>{const e=env();e.DB.raw.exec(migration);const {session,csrf}=await login(e);const bad=await handleRequest(post(session,{csrf:'wrong'}),e);assert.equal(bad.status,403);const evil=await handleRequest(post(session,{csrf},'https://hostile.example'),e);assert.equal(evil.status,403);assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM founder_updates').get().n,0);});
test('removed founder access immediately blocks board updates',async()=>{const e=env();e.DB.raw.exec(migration);const {session,csrf}=await login(e);e.BEN_FOUNDER_GITHUB_IDS='';const r=await handleRequest(post(session,{csrf}),e);assert.equal(r.status,403);const list=await handleRequest(req('/api/steward/launch',{headers:{cookie:session}}),e);assert.equal(list.status,403);});
test('completed tasks require evidence; unknown IDs and sensitive notes are refused',async()=>{const e=env();e.DB.raw.exec(migration);const {session,csrf}=await login(e);assert.equal((await handleRequest(post(session,{csrf,state:'completed',evidenceRef:''}),e)).status,400);assert.equal((await handleRequest(post(session,{csrf,actionId:'ACT-900'}),e)).status,400);assert.equal((await handleRequest(post(session,{csrf,publicNote:'Email me at private@example.com'}),e)).status,400);assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM founder_updates').get().n,0);});
test('task display escapes notes rather than rendering arbitrary HTML',async()=>{const e=env();e.DB.raw.exec(migration);const {session,csrf}=await login(e);const r=await handleRequest(post(session,{csrf,publicNote:'<img src=x onerror=alert(1)>',evidenceRef:'GH-1'}),e);assert.equal(r.status,303);const page=await handleRequest(req('/admin',{headers:{cookie:session}}),e);const html=await page.text();assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt;/);assert.ok(!html.includes('value="<img'));});
test('login session and health remain functional after a saved task update',async()=>{const e=env();e.DB.raw.exec(migration);const {session,csrf}=await login(e);await handleRequest(post(session,{csrf}),e);const h=await (await handleRequest(req('/api/health'),e)).json();assert.equal(h.version,'0.3.3');assert.equal(h.founderWorkspaceReady,true);const me=await (await handleRequest(req('/api/me',{headers:{cookie:session}}),e)).json();assert.equal(me.user.role,'founder');});
test('oversized founder task forms are refused before parsing',async()=>{
 const e=env();e.DB.raw.exec(migration);const {session,csrf}=await login(e);
 const r=await handleRequest(post(session,{csrf,publicNote:'x'.repeat(5000)}),e);
 assert.equal(r.status,413);
 assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM founder_updates').get().n,0);
});

const ask=(session,csrf,question='How should governance decisions be recorded?',options={})=>
  req('/admin/ask',{method:'POST',headers:{cookie:session,origin:options.origin||BASE},
    body:new URLSearchParams({csrf,question,consent:options.consent??'yes'})});
function enableAI(e, response='Check the draft rules and confirm with the founders. [BEN-03]'){
  const calls=[];
  e.BEN_FOUNDER_AI='enabled';
  e.FOUNDER_AI_LIMIT={limit:async()=>({success:true})};
  e.AI={run:async(model,args)=>{calls.push({model,args});return {response};}};
  return calls;
}

test('founder AI form and answer use the real Worker entry point; no conversation is saved',async()=>{
  const e=env(); e.DB.raw.exec(migration); const calls=enableAI(e);
  const {session,csrf}=await login(e);
  const page=await handleRequest(req('/admin/ask',{headers:{cookie:session}}),e);
  assert.match(await page.text(),/Cloudflare Workers AI processes the question/);
  const response=await handleRequest(ask(session,csrf),e);
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.match(await response.text(),/BEN-03: Authority and decisions \(draft\)/);
  assert.equal(calls.length,1);
  assert.match(calls[0].args.messages[0].content,/no tools, live records, private Drive or casework/);
  assert.match(calls[0].args.messages[1].content,/governance decisions/);
  assert.ok(!JSON.stringify(calls[0]).includes(csrf));
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM audit').get().n,0);
});

test('founder AI never calls the provider for guest, revoked role, bad origin, CSRF, consent, or oversized input',async()=>{
  const e=env();const calls=enableAI(e); const {session,csrf}=await login(e);
  const post=async(request,status)=>assert.equal((await handleRequest(request,e)).status,status);
  await post(ask('',csrf),403);
  await post(ask(session,csrf,'test',{origin:'https://elsewhere.example'}),403);
  await post(ask(session,'wrong'),403);
  await post(ask(session,csrf,'test',{consent:'no'}),400);
  await post(ask(session,csrf,'x'.repeat(7000)),413);
  await post(ask(session,csrf,'My email is founder@example.com'),400);
  e.BEN_FOUNDER_GITHUB_IDS='';
  await post(ask(session,csrf),403);
  assert.equal(calls.length,0);
});

test('founder AI is off without explicit enablement or rate control and does not expose operational claims publicly',async()=>{
  const e=env();const calls=enableAI(e);const {session,csrf}=await login(e);
  e.BEN_FOUNDER_AI='';
  assert.equal((await handleRequest(ask(session,csrf),e)).status,503);
  e.BEN_FOUNDER_AI='enabled'; delete e.FOUNDER_AI_LIMIT;
  assert.equal((await handleRequest(ask(session,csrf),e)).status,503);
  const status=await (await handleRequest(req('/api/public-build-status'),e)).json();
  assert.equal(status.runtime.aiConnected,false);
  assert.equal(calls.length,0);
});

test('founder AI respects rate limiting and rejects unusable or unsupported model claims',async()=>{
  const e=env();const calls=enableAI(e,'Unknown source. [BEN-999]');const {session,csrf}=await login(e);
  e.FOUNDER_AI_LIMIT={limit:async()=>({success:false})};
  assert.equal((await handleRequest(ask(session,csrf),e)).status,429);
  assert.equal(calls.length,0);
  e.FOUNDER_AI_LIMIT={limit:async()=>({success:true})};
  assert.equal((await handleRequest(ask(session,csrf),e)).status,502);
  e.AI={run:async()=>{throw new Error('operator diagnostic');}};
  const unavailable=await handleRequest(ask(session,csrf),e);
  assert.equal(unavailable.status,503);
  assert.doesNotMatch(await unavailable.text(),/operator diagnostic/);
});

test('founder AI renders replies as text, not executable markup',async()=>{
  const e=env();enableAI(e,'<img src=x onerror=alert(1)>');const {session,csrf}=await login(e);
  const response=await handleRequest(ask(session,csrf,'Offer a general study tip.'),e);
  assert.equal(response.status,200);
  const page=await response.text();
  assert.doesNotMatch(page,/<img src=x/);
  assert.match(page,/&lt;img src=x/);
});


test('draft advice fails closed if it omits the relevant citation, but current-events uncertainty remains visible',async()=>{
  const e=env();enableAI(e,'I do not have a current record.');const {session,csrf}=await login(e);
  const omitted=await handleRequest(ask(session,csrf,'How does the draft governance quorum work?'),e);
  assert.equal(omitted.status,502);
  assert.match(await omitted.text(),/did not cite the matching draft note/);
  const live=await handleRequest(ask(session,csrf,'Who voted on the draft yesterday?'),e);
  assert.equal(live.status,200);
  assert.match(await live.text(),/cannot check live voting/);
});

test('founder context includes the relevant draft and excludes unrelated or live records',async()=>{
  const e=env();const calls=enableAI(e,'The draft [BEN-03] describes how the Board records votes.');
  const {session,csrf}=await login(e);
  const result=await handleRequest(ask(session,csrf,'How does the draft governance quorum work?'),e);
  assert.equal(result.status,200);
  const prompt=calls[0].args.messages[0].content;
  assert.match(prompt,/\[BEN-03\] Authority and decisions/);
  assert.doesNotMatch(prompt,/\[BEN-04\]|Proposed principles/);
  await handleRequest(ask(session,csrf,'Who voted on the draft yesterday?'),e);
  assert.equal(calls.length,1);
  await handleRequest(ask(session,csrf,'What are the founding principles in the draft charter?'),e);
  assert.match(calls[1].args.messages[0].content,/\[BEN-01\] Proposed principles/);
});

test('checked draft lookups stay separate from model output, and remain private and rate-limited',async()=>{
  const e=env();const calls=enableAI(e,'No live decision record.');
  const {session,csrf}=await login(e);
  const adoption='What voting record does the draft require to adopt the founding documents?';
  assert.equal((await handleRequest(ask('',csrf,adoption),e)).status,403);
  assert.equal((await handleRequest(ask(session,csrf,adoption,{consent:'no'}),e)).status,400);
  for(const [question,patterns] of [
    [adoption,[/four unconflicted participants/,/separate committee threshold/,/recorded human founding vote/]],
    ['How would appeals against sanctions work under the proposed process?',[/Independent appeal reviewers/,/appointed and tested before launch/,/cannot take reports/]],
  ]){
    const result=await handleRequest(ask(session,csrf,question),e);
    assert.equal(result.status,200);
    assert.equal(result.headers.get('cache-control'),'no-store');
    const page=await result.text();
    assert.match(page,/Draft reference \(not AI-generated\)/);
    for(const pattern of patterns) assert.match(page,pattern);
  }
  e.FOUNDER_AI_LIMIT={limit:async()=>({success:false})};
  assert.equal((await handleRequest(ask(session,csrf,adoption),e)).status,429);
  assert.equal(calls.length,0);
  e.FOUNDER_AI_LIMIT={limit:async()=>({success:true})};
  const recent=await handleRequest(ask(session,csrf,'Which moderator heard the draft appeal last night?'),e);
  assert.equal(calls.length,0);
  assert.match(await recent.text(),/Live records unavailable/);
});

if (process.env.BEN_TEST_LLAMA_WORKER==='1') {
  test('synthetic founder signs in and receives a real loopback model answer',async()=>{
    const e=env(); e.DB.raw.exec(migration);
    const {session,csrf}=await login(e);
    e.BEN_FOUNDER_AI='enabled';
    e.FOUNDER_AI_LIMIT={limit:async()=>({success:true})};
    let calls=0;
    e.AI={run:async(_model,args)=>{
      calls++;
      assert.ok(!JSON.stringify(args).includes(csrf));
      const response=await fetch('http://127.0.0.1:18080/v1/chat/completions',{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(14000),
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({model:'ben-local',...args,stream:false}),
      });
      assert.ok(response.ok);
      return {response:(await response.json()).choices?.[0]?.message?.content};
    }};
    assert.equal((await handleRequest(ask('',csrf),e)).status,403);
    assert.equal(calls,0);
    const response=await handleRequest(ask(session,csrf,'How should we separate steward operations, member information and private casework?'),e);
    assert.equal(response.status,200);
    assert.equal(response.headers.get('cache-control'),'no-store');
    const html=await response.text();
    assert.match(html,/BEN-06: Operations and privacy \(draft\)/);
    assert.match(html,/<section class="card" aria-label="B\.E\.N\. response">[^]*?casework/i);
    assert.equal(calls,1);
    assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM audit').get().n,0);
  });
}

test('founder forms preserve same-origin POST provenance without leaking referrers off-site', async () => {
 const e=env();e.DB.raw.exec(migration);const calls=enableAI(e);
 const {session,csrf}=await login(e);
 for(const path of ['/admin','/admin/ask']){
   const r=await handleRequest(req(path,{headers:{cookie:session}}),e);
   assert.equal(r.status,200);
   assert.equal(r.headers.get('referrer-policy'),'same-origin');
 }
 const opaque=await handleRequest(ask(session,csrf,'Explain private casework',{origin:'null'}),e);
 assert.equal(opaque.status,403);
 assert.equal(calls.length,0);
});

test('supported Workers AI model returns only the final chat completion, with storage and thinking disabled', async () => {
 const e=env();e.DB.raw.exec(migration);enableAI(e);
 e.AI.run=async (model,args)=>{
   assert.equal(model,'@cf/google/gemma-4-26b-a4b-it');
   assert.equal(args.store,false);
   assert.equal(args.chat_template_kwargs.enable_thinking,false);
   assert.equal(args.max_completion_tokens,180);
   return {choices:[{message:{content:'The draft [BEN-06] separates steward operations, member information and private casework.',reasoning_content:'Internal provider reasoning'}}]};
 };
 const {session,csrf}=await login(e);
 const r=await handleRequest(ask(session,csrf,'How should we separate steward operations, member information and private casework?'),e);
 assert.equal(r.status,200);
 const body=await r.text();
 assert.match(body,/separates steward operations, member information and private casework/);
 assert.doesNotMatch(body,/Internal provider reasoning/);
});

test('the decision reflection is collapsed unless requested, with no answers to submit', async()=>{
 const e=env();e.DB.raw.exec(migration);enableAI(e,'Take a moment to think about what would make that group feel welcoming.');
 const {session,csrf}=await login(e);
 const suggested=await handleRequest(ask(session,csrf,'I am torn about joining a community art group.'),e);
 const offer=await suggested.text();
 assert.match(offer,/<details class="card" lang="en">/);
 assert.match(offer,/Would you like to take the B\.E\.N\. Test to help you decide\?/);
 const requested=await handleRequest(ask(session,csrf,'Can I take the B.E.N. Test?'),e);
 const html=await requested.text();
 assert.match(html,/<details class="card" lang="en" open>/);
 assert.match(html,/Does it keep the human element intact\?/);
 assert.equal((html.match(/<form /g)||[]).length,1);
});
