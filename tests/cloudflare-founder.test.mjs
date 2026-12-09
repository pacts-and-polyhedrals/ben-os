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
async function signIn(environment, identity=mockGitHub){const start=await handleRequest(req('/auth/github'),environment,mockGitHub);const s=new URL(start.headers.get('location')).searchParams.get('state');const callback=await handleRequest(req(`/auth/github/callback?state=${s}&code=fake`,{headers:{cookie:cookie(start,'__Host-ben_oauth_state')}}),environment,identity);assert.equal(callback.status,302);return callback;}
async function login(environment,identity=mockGitHub){const callback=await signIn(environment,identity);const session=cookie(callback,'__Host-ben_session');assert.ok(session);const csrf=environment.DB.raw.prepare('SELECT csrf FROM sessions').get().csrf;return {session,csrf,location:callback.headers.get('location')};}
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

test('first visit to Ask explains sign-in without granting access',async()=>{
 const e=env(); const calls=enableAI(e);
 assert.equal((await handleRequest(req('/pilot/ask'),e)).status,404);
 e.BEN_COHORT_ACCESS='enabled'; e.BEN_COHORT_GITHUB_IDS='100002';
 for(const path of ['/admin/ask','/pilot/ask']){
  const r=await handleRequest(req(path),e);
  assert.equal(r.status,302);
  assert.equal(r.headers.get('location'),'/?auth=sign-in-required');
 }
 const start=await handleRequest(req('/?auth=sign-in-required'),e);
 const body=await start.text();
 assert.match(body,/Sign in with an approved GitHub account/);
 assert.match(body,/href="\/auth\/github"/);
 assert.doesNotMatch(body,/only available to explicitly authorised accounts|<textarea/);
 const denied=await handleRequest(req('/?auth=not-authorized'),e);
 assert.match(await denied.text(),/only available to explicitly authorised accounts/);
 assert.equal(calls.length,0);
});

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

test('the native founder question and consent controls share the privacy notice',async()=>{
  const e=env(); enableAI(e); const {session}=await login(e);
  const html=await (await handleRequest(req('/admin/ask',{headers:{cookie:session}}),e)).text();
  assert.match(html,/textarea:focus-visible\{outline:3px solid/);
  assert.match(html,/<label for="question">/);
  assert.match(html,/<textarea id="question"[^>]+aria-describedby="question-privacy"[^>]+required/);
  assert.match(html,/<label><input [^>]+aria-describedby="question-privacy"[^>]+name="consent"[^>]+required> This is a non-sensitive question/);
  assert.equal((html.match(/id="question-privacy"/g)||[]).length,1);
});

test('founder form and reflection pages stay lightweight without external page assets',async()=>{
  const e=env();
  enableAI(e,'If you want, sketch one leaf for five minutes. You can stop any time.');
  const {session,csrf}=await login(e);
  const requests=[
    req('/admin/ask',{headers:{cookie:session}}),
    ask(session,csrf,'I want something to draw with a pencil.'),
    ask(session,csrf,'I am torn about inviting a friend to draw with me.'),
    ask(session,csrf,'Can I take the B.E.N. Test? Please reply in Spanish.'),
  ];
  const pages=[];
  for(const request of requests){
    const response=await handleRequest(request,e);
    assert.equal(response.status,200);
    assert.match(response.headers.get('content-security-policy'),/default-src 'none'/);
    const body=await response.text();
    assert.doesNotMatch(body,/<(?:script|link|img|iframe)\b/i);
    assert.ok(Buffer.byteLength(body)<=8192,'8 KiB first-party HTML budget');
    pages.push(body);
  }
  // Assert the measured cases actually exercised their expected UI.
  assert.match(pages[0],/<textarea id="question"/);
  assert.match(pages[1],/sketch one leaf/);
  assert.match(pages[2],/<details class="card" lang="en">/);
  assert.match(pages[3],/<details class="card" lang="es" open>/);
});

test('Spanish answer content declares its language without mislabelling the English interface',async()=>{
  const e=env();
  const calls=enableAI(e,'Puedes hacer un dibujo con un lápiz por cinco minutos.');
  const {session,csrf}=await login(e);
  const modelPage=await (await handleRequest(ask(session,csrf,'Quiero practicar con un lápiz, ¿qué dibujo puedo hacer?'),e)).text();
  assert.match(modelPage,/<html lang="en">/);
  assert.match(modelPage,/<p lang="es"[^>]*>Puedes hacer un dibujo/);
  const safetyPage=await (await handleRequest(ask(session,csrf,'Me voy a hacer daño ahora.'),e)).text();
  assert.match(safetyPage,/<p lang="es"[^>]*>Gracias por decirlo/);
  const englishPage=await (await handleRequest(ask(session,csrf,'I am about to hurt myself.'),e)).text();
  assert.match(englishPage,/<p style="white-space:pre-wrap;overflow-wrap:anywhere">I’m glad/);
  assert.equal(calls.length,1);
});

test('the Spanish first-use form explains consent before typing and stays Spanish for the answer and errors',async()=>{
  const e=env(), calls=enableAI(e,'Puedes probar un degradado de acuarela en un papel para practicar. No tienes que mostrarlo.');
  const {session,csrf}=await login(e);
  const headers={cookie:session};
  const home=await (await handleRequest(req('/admin/ask',{headers}),e)).text();
  assert.match(home,/<a href="\/admin\/ask\?lang=es" lang="es">Español<\/a>/);
  assert.equal(calls.length,0);
  const get=await handleRequest(req('/admin/ask?lang=es',{headers}),e);
  const html=await get.text();
  assert.equal(get.status,200);
  assert.match(html,/<html lang="es">/);
  assert.match(html,/<form class="task" method="post" action="\/admin\/ask\?lang=es">/);
  assert.match(html,/id="question-privacy">Cloudflare Workers AI procesa tu pregunta/);
  assert.match(html,/name="consent" value="yes" required> Confirmo que mi pregunta no contiene información sensible/);
  assert.match(html,/>Preguntar a B.E.N.<\/button>/);
  const submit=(consent)=>handleRequest(req('/admin/ask?lang=es',{method:'POST',headers:{...headers,origin:BASE},
    body:new URLSearchParams({csrf,consent,question:'Quiero probar la acuarela, pero prefiero no mostrarle mi trabajo a nadie. ¿Por dónde empiezo?'})}),e);
  const no=await submit('no');
  assert.equal(no.status,400);
  assert.match(await no.text(),/role="alert">Revisa la pregunta y confirma/);
  assert.equal(calls.length,0);
  const answer=await submit('yes');
  const result=await answer.text();
  assert.equal(answer.status,200);
  assert.match(result,/<html lang="es">/);
  assert.match(result,/Respuesta para revisión humana/);
  assert.match(result,/Puedes probar un degradado/);
  assert.doesNotMatch(result,/<details class="card"/);
  assert.equal(calls.length,1);
  assert.ok(Buffer.byteLength(result)<=8192);
  const signedOut=await handleRequest(req('/admin/ask?lang=es'),e);
  assert.equal(signedOut.status,302);
  assert.equal(calls.length,1);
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

const testerGitHub=async url=>url.includes('access_token')?Response.json({access_token:'sample'}):Response.json({id:424242,login:'synthetic-tester'});
const testerAsk=(session,csrf,question='Can you suggest a five-minute charcoal exercise?',origin=BASE)=>
  req('/pilot/ask',{method:'POST',headers:{cookie:session,origin},
    body:new URLSearchParams({csrf,question,consent:'yes'})});
function cohortEnv(){
  const e=env(); e.DB.raw.exec(migration);
  e.BEN_COHORT_ACCESS='enabled'; e.BEN_COHORT_GITHUB_IDS='424242';
  return e;
}
test('cohort requires both explicit toggle and an individual allowlist',async()=>{
  for (const [toggle,ids] of [['','424242'],['enabled',''],['enabled','34']]) {
    const e=cohortEnv(); e.BEN_COHORT_ACCESS=toggle; e.BEN_COHORT_GITHUB_IDS=ids;
    const callback=await signIn(e,testerGitHub);
    assert.equal(callback.headers.get('location'),'/?auth=not-authorized');
    assert.equal(cookie(callback,'__Host-ben_session'),'');
    for (const t of ['users','sessions']) assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM '+t).get().n,0);
  }
});
test('tester can ask on the creative-only route with no workspace access or policy retrieval',async()=>{
  const e=cohortEnv(), calls=enableAI(e,'Try shading three different textures with the side of your charcoal.');
  const {session,csrf,location}=await login(e,testerGitHub), headers={cookie:session};
  assert.equal(location,'/pilot/ask');
  const page=await handleRequest(req('/pilot/ask',{headers}),e);
  assert.equal(page.status,200);
  assert.match(await page.text(),/action="\/pilot\/ask"/);
  for(const url of ['/admin','/admin/ask','/api/steward/launch'])
    assert.equal((await handleRequest(req(url,{headers}),e)).status,403,url);
  assert.equal((await handleRequest(post(session,{csrf}),e)).status,403);
  assert.equal((await handleRequest(ask(session,csrf),e)).status,403);
  assert.equal((await handleRequest(testerAsk(session,csrf,'Test','https://example.org'),e)).status,403);
  assert.equal((await handleRequest(testerAsk(session,'invalid'),e)).status,403);
  assert.equal((await handleRequest(testerAsk(session,csrf,'Help with appeal quorum and the draft charter.'),e)).status,200);
  assert.equal(calls.length,1);
  assert.match(calls[0].args.messages[0].content,/creative-only tester pilot/);
  assert.doesNotMatch(calls[0].args.messages[0].content,/Draft source notes|\[BEN-0[13]\]/);
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM audit').get().n,0);
});
test('Spanish cohort shell does not expand role access or store an accepted creative prompt',async()=>{
  const e=cohortEnv(), calls=enableAI(e,'Puedes usar un lápiz para probar tres sombras sobre el papel.');
  const {session,csrf}=await login(e,testerGitHub), headers={cookie:session};
  const home=await handleRequest(req('/pilot/ask?lang=es',{headers}),e);
  assert.equal(home.status,200);
  const html=await home.text();
  assert.match(html,/<html lang="es">/);
  assert.match(html,/>Cerrar sesión<\/button>/);
  assert.match(html,/action="\/pilot\/ask\?lang=es"/);
  assert.doesNotMatch(html,/founder workspace|espacio de fundadores/i);
  assert.equal((await handleRequest(req('/admin/ask?lang=es',{headers}),e)).status,403);
  const before=e.DB.raw.prepare('SELECT total_changes() AS n').get().n;
  const body=new URLSearchParams({csrf,consent:'yes',question:'Quiero hacer un dibujo con un lápiz, ¿por dónde empiezo?'});
  const response=await handleRequest(req('/pilot/ask?lang=es',{method:'POST',headers:{...headers,origin:BASE},body}),e);
  assert.equal(response.status,200);
  assert.match(await response.text(),/tres sombras/);
  assert.equal(e.DB.raw.prepare('SELECT total_changes() AS n').get().n,before);
  assert.equal(calls.length,1);
  assert.equal(calls[0].args.store,false);
  assert.doesNotMatch(JSON.stringify(calls[0]),/synthetic-tester/);
});

test('removing a tester or using the kill switch revokes a still-unexpired session before inference',async()=>{
  for (const switchOff of [false,true]) {
    const e=cohortEnv(), calls=enableAI(e);
    e.BEN_COHORT_GITHUB_IDS='424242,424243';
    const {session,csrf}=await login(e,testerGitHub), headers={cookie:session};
    assert.ok(e.DB.raw.prepare('SELECT expires_at FROM sessions').get().expires_at>Date.now());
    if(switchOff) e.BEN_COHORT_ACCESS=''; else e.BEN_COHORT_GITHUB_IDS='424243';
    assert.equal((await (await handleRequest(req('/api/me',{headers}),e)).json()).user,null);
    assert.equal((await handleRequest(req('/pilot/ask',{headers}),e)).status,switchOff?404:403);
    assert.equal((await handleRequest(testerAsk(session,csrf),e)).status,switchOff?404:403);
    assert.equal(calls.length,0);
  }
});
test('operator role is unchanged when also listed and cannot enter the separate cohort route',async()=>{
  const e=cohortEnv(); e.BEN_COHORT_GITHUB_IDS='424242,289798828';
  const {session,location,csrf}=await login(e), headers={cookie:session};
  assert.equal(location,'/admin');
  assert.equal((await handleRequest(req('/api/steward/launch',{headers}),e)).status,200);
  assert.equal((await handleRequest(req('/pilot/ask',{headers}),e)).status,403);
  assert.equal((await handleRequest(testerAsk(session,csrf),e)).status,403);
});
test('tester sign-out clears the session and blocks further questions',async()=>{
  const e=cohortEnv(), calls=enableAI(e);
  const {session,csrf}=await login(e,testerGitHub);
  const logout=await handleRequest(req('/auth/logout',{method:'POST',headers:{cookie:session,origin:BASE},body:new URLSearchParams({csrf})}),e);
  assert.equal(logout.status,302);
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM sessions').get().n,0);
  assert.equal((await handleRequest(testerAsk(session,csrf),e)).status,403);
  assert.equal(calls.length,0);
});
test('a failed model call leaves optional reflection usable without implying model success',async()=>{
 const e=env();enableAI(e);
 const {session,csrf}=await login(e);
 e.AI.run=async()=>{throw Error('fixture provider outage');};
 const meaningful='I am torn about inviting a friend to draw with me or waiting a bit.';
 const outage=await handleRequest(ask(session,csrf,meaningful),e);
 const body=await outage.text();
 assert.equal(outage.status,503);
 assert.match(body,/role="alert">The model is unavailable. No answer was generated/);
 assert.match(body,/<details class="card" lang="en">/);
 assert.match(body,/<li>Does it put people before ego/);
 assert.doesNotMatch(body,/aria-label="B.E.N. response"/);
 const declined=await handleRequest(ask(session,csrf,meaningful+' Skip the B.E.N. Test.'),e);
 assert.equal(declined.status,503);
 assert.doesNotMatch(await declined.text(),/<details class="card"/);
 e.FOUNDER_AI_LIMIT.limit=async()=>{throw Error('fixture quota outage');};
 const quota=await handleRequest(ask(session,csrf,meaningful),e);
 assert.equal(quota.status,503);
 assert.doesNotMatch(await quota.text(),/<details class="card"/);
});
test('cohort allowlisting accepts only exact decimal GitHub IDs, not number coercions',async()=>{
 const e=cohortEnv();
 for(const supplied of ['4.24242e5','+424242','0424242','0x67932','424242.0','9007199254740993']){
  e.BEN_COHORT_GITHUB_IDS=supplied;
  const response=await signIn(e,testerGitHub);
  assert.equal(response.headers.get('location'),'/?auth=not-authorized',supplied);
 }
 assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM users').get().n,0);
 e.BEN_COHORT_GITHUB_IDS=' 424242 ,424243 ';
 assert.equal((await login(e,testerGitHub)).location,'/pilot/ask');
});
test('pilot form discloses processing and no emergency monitoring before consent',async()=>{
 const e=env();enableAI(e);
 const {session}=await login(e);
 const page=await (await handleRequest(req('/admin/ask',{headers:{cookie:session}}),e)).text();
 assert.match(page,/<textarea[^>]+aria-describedby="question-privacy"/);
 assert.match(page,/<p id="question-privacy">Cloudflare Workers AI processes the question/);
 assert.match(page,/without calling the model/);
 assert.match(page,/does not save questions or replies in its database/);
 assert.match(page,/This form is not monitored for urgent help/);
 assert.match(page,/<input[^>]+name="consent"[^>]+required/);
});

test('provider outages preserve voluntary reflection and privacy in both roles and languages', async () => {
  for (const { route, identity, settings } of [
    { route: '/admin/ask', identity: mockGitHub, settings: env },
    { route: '/pilot/ask', identity: testerGitHub, settings: cohortEnv },
  ]) {
    const e = settings();
    enableAI(e);
    let providerCalls = 0;
    e.AI.run = async () => { providerCalls++; throw Error('synthetic outage'); };
    const { session, csrf } = await login(e, identity);
    const before = e.DB.raw.prepare('SELECT total_changes() AS n').get().n;
    const submit = (locale, question) => handleRequest(req(route + '?lang=' + locale, {
      method: 'POST', headers: { cookie: session, origin: BASE },
      body: new URLSearchParams({ question, csrf, consent: 'yes' }),
    }), e);
    for (const [locale, decision, refusal, direct, outageNotice] of [
      ['en', 'I am torn about joining a drawing group.', ' Skip the B.E.N. Test.',
        'Can I take the B.E.N. Test?', /The model is unavailable/],
      ['es', 'No sé si unirme a un grupo de dibujo. ¿Me ayudas a decidir?',
        ' Mejor sin el test de B.E.N.', '¿Puedo hacer el test de B.E.N.?', /modelo no está disponible/],
    ]) {
      const start = providerCalls;
      const optional = await submit(locale, decision);
      assert.equal(optional.status, 503, route + ' ' + locale);
      assert.match(optional.headers.get('cache-control'), /no-store/);
      const offer = await optional.text();
      assert.match(offer, outageNotice);
      assert.ok(offer.includes('<details class="card" lang="' + locale + '">'));
      assert.doesNotMatch(offer, /aria-label="(?:B\.E\.N\. response|Respuesta de B\.E\.N\.)"/);
      assert.equal(providerCalls, start + 1);
      const refused = await submit(locale, decision + refusal);
      assert.equal(refused.status, 503);
      assert.doesNotMatch(await refused.text(), /<details class="card"/);
      assert.equal(providerCalls, start + 2);
      const reflection = await submit(locale, direct);
      assert.equal(reflection.status, 200);
      const html = await reflection.text();
      assert.ok(html.includes('<details class="card" lang="' + locale + '" open>'));
      assert.equal(html.match(/<li>/g)?.length, 9);
      assert.equal(providerCalls, start + 2, 'direct reflection is not sent for inference');
    }
    assert.equal(e.DB.raw.prepare('SELECT total_changes() AS n').get().n, before);
  }
});

test('private painting practice in Spanish does not end in a request to share', async () => {
  const e=env();
  const calls=enableAI(e,'Puedes probar dos capas de acuarela sobre el mismo papel. ¿Quieres compartirlo conmigo?');
  const {session,csrf}=await login(e);
  const response=await handleRequest(req('/admin/ask?lang=es',{
    method:'POST',headers:{cookie:session,origin:BASE},
    body:new URLSearchParams({csrf,consent:'yes',question:'Quiero practicar acuarela pero prefiero no mostrarlo a nadie. ¿Qué puedo intentar?'}),
  }),e);
  assert.equal(response.status,200);
  const html=await response.text();
  assert.match(html,/Puedes probar dos capas de acuarela sobre el mismo papel\.<\/p>/);
  assert.doesNotMatch(html,/¿Quieres compartirlo conmigo\?/);
  assert.equal(calls.length,1);
  assert.match(calls[0].args.messages[0].content,/explicitly prefers to keep the work private/);
});
