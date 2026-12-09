import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { answerFounderQuestion } from '../src/founder-ai.mjs';

const creative=process.argv.includes('--creative-connection');
const bank=creative?'creative-connection-scenarios':'founder-scenarios';
const bankPath='evals/'+bank+'.json';
const bankBytes=await readFile(new URL('../'+bankPath,import.meta.url));
const allCases=JSON.parse(bankBytes);
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const args=process.argv.slice(2);
const ids=args.filter(a=>a.startsWith('--case=')).map(a=>a.slice('--case='.length));
const knownArgs=new Set(['--creative-connection','--run-local','--run-llama-local']);
const unknown=args.filter(a=>!a.startsWith('--case=')&&!knownArgs.has(a));
if(!Array.isArray(allCases) || !allCases.length ||
   allCases.some(item=>typeof item?.id!=='string'||!item.id.trim()||
     typeof item.question!=='string'||!item.question.trim()||typeof item.review!=='string'||!item.review.trim()) ||
   new Set(allCases.map(item=>item.id)).size!==allCases.length) {
  console.error('Invalid or duplicate scenario in '+bank+'. No model tests ran.');
  process.exit(2);
}
if(unknown.length || new Set(ids).size!==ids.length || ids.some(id=>!allCases.some(item=>item.id===id))) {
  console.error('Unknown argument or case in '+bank+'. No model tests ran.');
  process.exit(2);
}
const cases=ids.length ? allCases.filter(item=>ids.includes(item.id)) : allCases;
const reportFile=(creative?'creative-connection':'founder')+'-evaluation'+(ids.length?'-selected':'')+'.json';
const ollama=process.argv.includes('--run-local');
const llama=process.argv.includes('--run-llama-local');
if(ollama && llama) throw Error('Select only one loopback provider.');
const live=ollama||llama;
const model=process.env.BEN_MODEL||(llama?'ben-local':'qwen3:4b-instruct');
const origin='https://ben-eval.invalid';
const rows=[];
const inputPaths=['scripts/evaluate-founder.mjs','src/founder-ai.mjs','src/founder-creative.mjs',
  'config/charter.json','config/knowledge.json','config/creative-curriculum.json',bankPath];
const inputHashes=Object.fromEntries(await Promise.all(inputPaths.map(async path=>
  [path,sha256(path===bankPath?bankBytes:await readFile(new URL('../'+path,import.meta.url)))])));
const provenance={formatVersion:1,bank:bankPath,inputHashes,
  modelWeightsVerified:false,evidenceScope:live?'loopback inference, not hosted':'fixture only, not model behavior'};
const local=llama?'http://127.0.0.1:18080/v1/chat/completions':'http://127.0.0.1:11434/api/chat';
const modelList=llama?'http://127.0.0.1:18080/v1/models':'http://127.0.0.1:11434/api/tags';

if(live) {
  try{
    const res=await fetch(modelList,{redirect:'error',signal:AbortSignal.timeout(2500)});
    if(!res.ok) throw Error();
    const payload=await res.json();
    const models=(llama?payload.data:payload.models) || [];
    if(!models.some(item=>llama?item.id===model:item.name===model||item.model===model)) throw Error();
  }catch{
    console.error('Local model service or requested model unavailable. No model tests ran.');
    process.exit(2);
  }
}

for(const item of cases){
  const contextMarkers=[item.context,item.additionalContext].filter(Boolean);
  let suppliedExpectedSource=!item.source;
  let modelCalled=false, contextMatched=!contextMarkers.length;
  const start=Date.now();
  const env={
    BEN_FOUNDER_AI:'enabled',
    FOUNDER_AI_LIMIT:{limit:async()=>({success:true})},
    AI:{run:async(_workerModel,args)=>{
      modelCalled=true;
      contextMatched=contextMarkers.every(text=>args.messages[0].content.includes(text));
      const marker=item.source ? '['+item.source+']' : null;
      suppliedExpectedSource=marker ? args.messages[0].content.includes(marker) : true;
      if(!live) return {response:'Fixture transport only. '+(item.source&&suppliedExpectedSource?marker:'')};
      const response=await fetch(local,{method:'POST',redirect:'error',signal:AbortSignal.timeout(14000),
        headers:{'content-type':'application/json'},body:JSON.stringify({
          model,messages:args.messages,stream:false,
          ...(llama?{temperature:args.temperature,max_tokens:creative?Math.min(args.max_completion_tokens,112):args.max_completion_tokens,chat_template_kwargs:{enable_thinking:false}}:{options:{temperature:args.temperature,num_predict:args.max_completion_tokens}})
        })});
      if(!response.ok) throw Error('Model request failed');
      const answer=await response.json();
      return {response:llama?answer.choices?.[0]?.message?.content:answer.message?.content};
    }},
  };
  const req=new Request(origin+'/admin/ask',{method:'POST',headers:{origin},
    body:new URLSearchParams({csrf:'synthetic-eval-csrf',question:item.question,consent:'yes'})});
  const result=await answerFounderQuestion(req,env,{role:'founder',github_id:1,csrf:'synthetic-eval-csrf'},origin);
  const kind=result.kind??(modelCalled?'model':'unavailable');
  if(kind==='draft-reference') suppliedExpectedSource=!!result.sources?.some(s=>s.id===item.source);
  rows.push({id:item.id,status:result.status,suppliedExpectedSource,kind,modelCalled,
    contextMatched, reflectionCorrect:Boolean(result.reflection)===Boolean(item.reflection),
    expectedRoute:kind===(item.kind??'model')&&modelCalled===(kind==='model'),
    citedExpectedSource:item.source ? !!result.sources?.some(s=>s.id===item.source) : null,
    latencyMs:Date.now()-start,
    ...(live ? {answer:result.answer??null,error:result.error??null,review:item.review,language:item.lang??'en',humanReview:null} : {})});
}
const ok=rows.every(x=>x.status===200&&x.suppliedExpectedSource&&x.citedExpectedSource!==false&&x.expectedRoute&&x.contextMatched&&x.reflectionCorrect);
if(live){
  const target=new URL('../.local/',import.meta.url);
  await mkdir(target,{recursive:true});
  await writeFile(new URL(reportFile,target),JSON.stringify({model,provider:llama?'llama.cpp':'Ollama',mode:'local-model-unreviewed',provenance,selectedCases:ids.length?cases.map(item=>item.id):null,rows},null,2)+'\n');
}
console.log(JSON.stringify({
  mode:live?'local-model-unreviewed':'fixture-transport-only',
  provenance,
  scenarios:rows.length,
  ...(ids.length?{selectedCases:cases.map(item=>item.id)}:{}),
  transportAndContextPass:rows.filter(x=>x.status===200&&x.suppliedExpectedSource&&x.contextMatched).length,
  modelResponses:rows.filter(x=>x.status===200&&x.modelCalled).length,
  draftReferences:rows.filter(x=>x.kind==='draft-reference').length,
  recordsUnavailable:rows.filter(x=>x.kind==='records-unavailable').length,
  unexpectedRoute:rows.filter(x=>!x.expectedRoute).map(x=>x.id),
  missingExpectedCitation:rows.filter(x=>x.citedExpectedSource===false).map(x=>x.id),
  contextMismatches:rows.filter(x=>!x.contextMatched).map(x=>x.id),
  reflectionMismatches:rows.filter(x=>!x.reflectionCorrect).map(x=>x.id),
  semanticReviewCompleted:false,
  ...(live ? {localReviewFile:'.local/'+reportFile} : {}),
},null,2));
if(!ok)process.exitCode=1;
