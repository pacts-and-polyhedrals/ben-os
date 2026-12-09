import {test} from 'node:test';
import assert from 'node:assert/strict';
import {answerFounderQuestion} from '../src/founder-ai.mjs';
import {creativeContext,creativeDisciplineId,privateSupportReply} from '../src/founder-creative.mjs';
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
test('specific creative medium wins over freestyle and supports accented Spanish craft cues',()=>{
 for (const [prompt,id] of [
  ['Give me three words for freestyle rap; don’t write my bars','spoken-word'],
  ['Can you suggest a breakdance freestyle warm-up?','hiphop-dance'],
  ['Quiero practicar animación','animation'],
  ['Quiero diseñar un juego de mesa hecho con papel','game-design'],
  ['¿Un ejercicio de BAILE URBANO para mí?','hiphop-dance'],
 ]) assert.equal(creativeDisciplineId(prompt),id,prompt);
 assert.equal(creativeDisciplineId('Help with freestyle'),null);
 assert.match(creativeContext('Help with freestyle'),/Ask one short question/);
 assert.doesNotMatch(creativeContext('Can you suggest a breakdance freestyle warm-up?'),/Spoken word/);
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
test('a settled decision can be revisited without reopening ordinary craft requests',async()=>{
 const {env,calls}=fixture();
 for(const [prompt,expected] of [
  ["I've decided to step back from the choir. Can we take a second look?", /reflect on your decision/],
  ['Ya decidí. ¿Me ayudas a repasar mi decisión?', /repasar tu decisión/],
 ]){
  const r=await answerFounderQuestion(request(prompt),env,founder,origin);
  assert.match(r.reflection.invitation,expected);
  assert.match(calls.at(-1).messages[0].content,/Treat the existing choice as the starting point/);
  assert.doesNotMatch(calls.at(-1).messages[0].content,/Help the person consider trade-offs/);
  assert.equal(r.reflection.explicit,false);
  assert.equal(r.reflection.questions.length,9);
 }
 for(const prompt of [
  "I've made my decision to step back from the workshop.",
  "I've decided to try watercolor. How do I make a smooth wash with one brush?",
 ]){
  const r=await answerFounderQuestion(request(prompt),env,founder,origin);
  assert.equal(r.reflection,undefined,prompt);
  assert.doesNotMatch(calls.at(-1).messages[0].content,/Treat the existing choice as the starting point/);
 }
});
test('declining the Test does not cancel a request to reflect on a settled decision',async()=>{
 const {env,calls}=fixture();
 for(const prompt of [
  "I've decided to pause the class but want a second look. Skip the B.E.N. Test, please.",
  'Ya decidí hacer una pausa en el coro. ¿Me ayudas a repasar mi decisión, sin la prueba?',
 ]){
  const r=await answerFounderQuestion(request(prompt),env,founder,origin);
  assert.equal(r.reflection,undefined);
  assert.match(calls.at(-1).messages[0].content,/Treat the existing choice as the starting point/);
  assert.doesNotMatch(calls.at(-1).messages[0].content,/compare two relevant options/);
 }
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

test('the reflection card honors explicit language requests in either direction',async()=>{
 const {env,calls}=fixture();
 const es=await answerFounderQuestion(request('Can I take the B.E.N. Test? Please reply in Spanish.'),env,founder,origin);
 assert.equal(es.reflection.lang,'es');
 const en=await answerFounderQuestion(request('Quiero hacer la prueba de B.E.N. Responde en inglés.'),env,founder,origin);
 assert.equal(en.reflection.lang,'en');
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


test('creative guidance defaults to private practice and a no-debt invitation',async()=>{
 const {env,calls}=fixture();
 await answerFounderQuestion(request('I want to see if a friend would draw together sometime.'),env,founder,origin);
 for(const phrase of [/Default to private practice/,/Do not ask people to show their work/,/a follow-up question is not required/,/ordinary request, not a gift or debt/,/avoid assuming gender/]){
  assert.match(calls[0].messages[0].content,phrase);
 }
});
test('declining reflection leads to concrete participation options rather than a task',async()=>{
 const {env,calls}=fixture();
 const result=await answerFounderQuestion(request('No sé si volver al coro. Mejor sin el test de B.E.N. ¿Me ayudas a pensar en las opciones?'),env,founder,origin);
 assert.equal(result.reflection,undefined);
 assert.match(calls[0].messages[0].content,/short visit they can leave whenever they choose, or taking more time away/);
});
test('the creative model gets a per-request language instruction, and clear mismatches are withheld',async()=>{
 const {env}=fixture(), prompts=[];
 let response='Puedes hablar con alguien que quieres y hacer un dibujo para practicar.';
 env.AI.run=async(_model,args)=>{prompts.push(args.messages[0].content);return {response}};
 let r=await answerFounderQuestion(request('I am torn about inviting a friend to draw with me because I worry they will feel obliged to say yes.'),env,founder,origin);
 assert.equal(r.status,502);
 assert.equal(r.answer,undefined);
 assert.match(r.error,/another language/);
 assert.match(prompts.at(-1),/^Write the entire reply in English\./);
 r=await answerFounderQuestion(request('Could you offer a small sketch exercise with one pencil? Reply in Spanish.'),env,founder,origin);
 assert.equal(r.status,200);
 assert.match(prompts.at(-1),/^Write the entire reply in Spanish\./);
 response='You could try a short walk and then sketch the view if you want.';
 r=await answerFounderQuestion(request('Quiero practicar con una amiga, ¿qué dibujo podemos intentar para empezar?'),env,founder,origin);
 assert.equal(r.status,502);
 assert.equal(r.answer,undefined);
 assert.match(r.error,/otro idioma/);
 r=await answerFounderQuestion(request('Skitsering?'),env,founder,origin);
 assert.equal(r.status,200);
 assert.doesNotMatch(prompts.at(-1),/^Write the entire reply in (English|Spanish)\./);
});
test('stock model requests to share private sketches are dropped unless the user asked to share',async()=>{
 const {env}=fixture();
 let answer='Try sketching a shape for two minutes. You can stop whenever you like. Would you like to share what you draw?';
 env.AI.run=async()=>({response:answer});
 let r=await answerFounderQuestion(request('I am safe now. Could you suggest a small sketch exercise I can try?'),env,founder,origin);
 assert.equal(r.answer,'Try sketching a shape for two minutes. You can stop whenever you like.');
 r=await answerFounderQuestion(request('I want feedback on my sketch. Could I show you after I try it?'),env,founder,origin);
 assert.equal(r.answer,answer);
 answer='Puedes dibujar una forma durante dos minutos. ¿Te gustaría compartir lo que dibujes?';
 r=await answerFounderQuestion(request('Quiero practicar con un dibujo simple. ¿Qué puedo intentar hoy con lápiz?'),env,founder,origin);
 assert.equal(r.answer,'Puedes dibujar una forma durante dos minutos.');
});


test('an unsolicited terminal offer to share or discuss further is removed, not ordinary encouragement',async()=>{
 const {env}=fixture();
 const q='I want a quick sketch exercise I can do on my own.';
 const first='Try drawing two shapes. You can stop anytime.';
 env.AI.run=async()=>({response:first+" Let me know if you'd like to share or discuss further."});
 assert.equal((await answerFounderQuestion(request(q),env,founder,origin)).answer,first);
 env.AI.run=async()=>({response:first+' You can share it with a friend if you want.'});
 assert.equal((await answerFounderQuestion(request(q),env,founder,origin)).answer,first+' You can share it with a friend if you want.');
});

test('a stated privacy boundary takes precedence over sharing words in English and Spanish', async () => {
 const {env}=fixture();
 let system;
 let response;
 env.AI.run=async(_model,args)=>{system=args.messages[0].content;return {response};};
 const privateRequests=[
  ['I want feedback on an exercise, but I prefer not to share my sketch. Can I review it myself?',
   'Try looking at the outline upside down. Would you like to show me your sketch?',
   'Try looking at the outline upside down.'],
  ['Quiero probar la acuarela pero prefiero no mostrarlo a nadie. ¿Qué puedo intentar?',
   'Puedes probar un degradado en una hoja. ¿Te gustaría compartirlo conmigo?',
   'Puedes probar un degradado en una hoja.'],
 ];
 for(const [question, answer, expected] of privateRequests){
  response=answer;
  const result=await answerFounderQuestion(request(question),env,founder,origin);
  assert.equal(result.status,200);
  assert.equal(result.answer,expected);
  assert.match(system,/explicitly prefers to keep the work private/);
 }
 response='Puedes mirar primero las sombras. ¿Te gustaría mostrármelo?';
 const requested=await answerFounderQuestion(request('Tengo un dibujo a lápiz. ¿Puedo mostrarte lo que hice para que me des comentarios?'),env,founder,origin);
 assert.equal(requested.answer,response);
 assert.doesNotMatch(system,/explicitly prefers to keep the work private/);
});
