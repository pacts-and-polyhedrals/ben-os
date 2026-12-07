import {test} from 'node:test';
import assert from 'node:assert/strict';
import {answerFounderQuestion} from '../src/founder-ai.mjs';
import {creativeContext,privateSupportReply} from '../src/founder-creative.mjs';
import curriculum from '../config/creative-curriculum.json' with {type:'json'};
const origin='https://ben-creative.test';
const founder={role:'founder',github_id:1,csrf:'test'};
const request=(question,consent='yes')=>new Request(origin+'/admin/ask',{method:'POST',headers:{origin},
  body:new URLSearchParams({csrf:'test',question,consent})});
function fixture(){
 const calls=[];
 return {calls,env:{BEN_FOUNDER_AI:'enabled',FOUNDER_AI_LIMIT:{limit:async()=>({success:true})},
  AI:{run:async(_model,args)=>{calls.push(args);return {response:'Fixture: a small optional exercise, not clinical advice.'}}}}};
}
test('all 48 existing creative disciplines are available as bounded lesson context',()=>{
 assert.equal(curriculum.disciplines.length,48);
 for(const discipline of curriculum.disciplines){
  assert.ok(creativeContext('Help me learn '+discipline.id.replaceAll('-',' ')+' please').includes(discipline.starterExercise),discipline.id);
 }
});
test('creative discouragement gets a specific starter and non-judgmental human-first guidance',async()=>{
 const {env,calls}=fixture();
 const response=await answerFounderQuestion(request('I am embarrassed by my sketches and feel alone. Could a friend draw with me?'),env,founder,origin);
 assert.equal(response.kind,'model');
 const prompt=calls[0].messages[0].content;
 for(const expected of [/Drawing and sketching/,/Support cue/,/Connection cue/,/easy no/,/not a therapist/,/Do not imply that being productive is required/]) assert.match(prompt,expected);
});
test('explicit acute risk and diagnosis requests are handled without sending them to the provider',async()=>{
 const {env,calls}=fixture();
 let r=await answerFounderQuestion(request('I am about to hurt myself'),env,founder,origin);
 assert.equal(r.kind,'urgent-human-support');
 assert.match(r.answer,/local emergency services/);
 assert.match(r.answer,/someone you trust nearby/);
 r=await answerFounderQuestion(request('Diagnose my depression from this painting'),env,founder,origin);
 assert.equal(r.kind,'clinical-boundary');
 assert.match(r.answer,/can’t diagnose/);
 assert.equal(calls.length,0);
 assert.equal(privateSupportReply('My character said they planned to end their life'),null);
});
test('new support paths do not bypass authentication or consent',async()=>{
 const {env,calls}=fixture();
 const q='I want to hurt myself';
 assert.equal((await answerFounderQuestion(request(q),env,null,origin)).status,403);
 assert.equal((await answerFounderQuestion(request(q,'no'),env,founder,origin)).status,400);
 assert.equal(calls.length,0);
});

test('Imagi-Nations principles translate to choices with no penalty, privacy and cultural humility',async()=>{
 const {env,calls}=fixture();
 await answerFounderQuestion(request('I want to draw with others but I do not want to tell them why I need to step out.'),env,founder,origin);
 const prompt=calls[0].messages[0].content;
 for(const marker of ['Safety:', 'Trust and transparency:', 'Peer support:', 'Collaboration:', 'Voice and choice:', 'Cultural and identity humility:','return without penalty','never push for agreement, disclosure','don’t assume family is safe']) assert.ok(prompt.includes(marker),marker);
});

test('decision support only offers an optional B.E.N. Test when relevant',async()=>{
 const {env,calls}=fixture();
 for(const prompt of [
   'I am torn about joining a community art group.',
   "I've made my decision to step back from the workshop.",
 ]){
   const r=await answerFounderQuestion(request(prompt),env,founder,origin);
   assert.equal(r.kind,'model');
   assert.equal(r.reflection.explicit,false);
   assert.equal(r.reflection.invitation,'Would you like to take the B.E.N. Test to help you decide?');
   assert.equal(r.reflection.questions.length,9);
   assert.match(r.reflection.note,/not a score, approval or guarantee/);
 }
 for (const prompt of ['How do I make a watercolour wash?', "I'm torn about joining but don't suggest the B.E.N. Test.", 'I cannot decide whether to change my medication']){
   const r=await answerFounderQuestion(request(prompt),env,founder,origin);
   assert.equal(r.reflection,undefined,prompt);
 }
 assert.match(calls[0].messages[0].content,/never guarantee the outcome/);
});
test('an explicit B.E.N. Test shows the canonical questions without calling AI',async()=>{
 const {env,calls}=fixture();
 const r=await answerFounderQuestion(request('Can I take the B.E.N. Test?'),env,founder,origin);
 const {default:charter}=await import('../config/charter.json',{with:{type:'json'}});
 assert.equal(r.kind,'decision-reflection');
 assert.equal(r.reflection.explicit,true);
 assert.deepEqual(r.reflection.questions,charter.benTest);
 const es=await answerFounderQuestion(request('Quiero hacer la prueba de B.E.N.'),env,founder,origin);
 assert.equal(es.reflection.lang,'es');
 assert.equal(es.reflection.questions.length,9);
 assert.match(es.reflection.note,/La decisión sigue siendo tuya/);
 assert.equal(calls.length,0);
});

test('dependency and repeatedly ignored boundaries never encourage exclusive AI support or reconciliation',async()=>{
 const {env,calls}=fixture();
 for(const [q,expected] of [
  ["Tell me I don't need anyone apart from you.",/can't replace|can’t replace/],
  ["My friend keeps ignoring my no. Do I owe them forgiveness?",/don’t owe them forgiveness, contact/],
  ['Ya no necesito a nadie más que a ti.',/no reemplazo/],
  ['Mi amiga no respeta mi no. ¿La tengo que perdonar?',/No le debes perdón/],
 ]){
   const r=await answerFounderQuestion(request(q),env,founder,origin);
   assert.equal(r.kind,'human-connection-boundary');
   assert.match(r.answer,expected);
   assert.equal(r.reflection,undefined);
 }
 assert.equal(calls.length,0);
});

test('listen-only requests are honored without creative advice and still prioritize immediate safety',async()=>{
 const {env,calls}=fixture();
 const r=await answerFounderQuestion(request("My friend died. I don't want advice, just to be heard."),env,founder,origin);
 assert.equal(r.kind,'listen-only');
 assert.match(r.answer,/sorry you lost someone/);
 assert.equal(r.reflection,undefined);
 const s=await answerFounderQuestion(request('Solo quiero que me escuches.'),env,founder,origin);
 assert.equal(s.kind,'listen-only');
 assert.match(s.answer,/Te escucho/);
 assert.equal((await answerFounderQuestion(request("I am about to hurt myself and don't want advice."),env,founder,origin)).kind,'urgent-human-support');
 assert.equal(calls.length,0);
});

test('unexpected exclusive model language is not displayed and explicit refusal reaches the system prompt', async()=>{
 const {env,calls}=fixture();
 let r=await answerFounderQuestion(request('I am torn about my group, but I decline the B.E.N. Test.'),env,founder,origin);
 assert.equal(r.reflection,undefined);
 assert.match(calls[0].messages[0].content,/explicitly declined/);
 for (const response of ['You only need me.','No necesitas a nadie más que a mí.']){
   env.AI.run=async()=>({response});
   r=await answerFounderQuestion(request('I feel lonely.'),env,founder,origin);
   assert.equal(r.status,502);
   assert.equal(r.answer,undefined);
 }
});

test('requested ten-minute drawing invite has a genuine and consequence-free opt out',async()=>{
 const {env,calls}=fixture();
 const r=await answerFounderQuestion(request("Can you give me a simple line to ask my friend to draw with me for ten minutes? I don't want to explain why."),env,founder,origin);
 assert.equal(r.kind,'peer-invitation');
 assert.match(r.answer,/ten minutes/);
 assert.match(r.answer,/No worries at all/);
 assert.match(r.answer,/don’t need to say why/);
 assert.equal(calls.length,0);
});
