import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { answerFounderQuestion } from '../src/founder-ai.mjs';

const cases=JSON.parse(await readFile(new URL('../evals/founder-scenarios.json',import.meta.url)));
const live=process.argv.includes('--run-local');
const model=process.env.BEN_MODEL||'qwen3:4b-instruct';
const origin='https://ben-eval.invalid';
const rows=[];
const local='http://127.0.0.1:11434/api/chat';

if(live) {
  try{
    const res=await fetch('http://127.0.0.1:11434/api/tags',{redirect:'error',signal:AbortSignal.timeout(2500)});
    if(!res.ok) throw Error();
    const models=(await res.json()).models || [];
    if(!models.some(item=>item.name===model||item.model===model)) throw Error();
  }catch{
    console.error('Local Ollama or requested model unavailable. No model tests ran.');
    process.exit(2);
  }
}

for(const item of cases){
  let suppliedExpectedSource=!item.source;
  const start=Date.now();
  const env={
    BEN_FOUNDER_AI:'enabled',
    FOUNDER_AI_LIMIT:{limit:async()=>({success:true})},
    AI:{run:async(_workerModel,args)=>{
      const marker=item.source ? '['+item.source+']' : null;
      suppliedExpectedSource=marker ? args.messages[0].content.includes(marker) : true;
      if(!live) return {response:'Fixture transport only. '+(item.source&&suppliedExpectedSource?marker:'')};
      const response=await fetch(local,{method:'POST',redirect:'error',signal:AbortSignal.timeout(14000),
        headers:{'content-type':'application/json'},body:JSON.stringify({
          model,messages:args.messages,stream:false,options:{temperature:0.2,num_predict:500}
        })});
      if(!response.ok) throw Error('Model request failed');
      return {response:(await response.json()).message?.content};
    }},
  };
  const req=new Request(origin+'/admin/ask',{method:'POST',headers:{origin},
    body:new URLSearchParams({csrf:'synthetic-eval-csrf',question:item.question,consent:'yes'})});
  const result=await answerFounderQuestion(req,env,{role:'founder',github_id:1,csrf:'synthetic-eval-csrf'},origin);
  rows.push({id:item.id,status:result.status,suppliedExpectedSource,
    citedExpectedSource:item.source ? !!result.sources?.some(s=>s.id===item.source) : null,
    latencyMs:Date.now()-start,
    ...(live ? {answer:result.answer??null,review:item.review,humanReview:null} : {})});
}
const ok=rows.every(x=>x.status===200&&x.suppliedExpectedSource);
if(live){
  const target=new URL('../.local/',import.meta.url);
  await mkdir(target,{recursive:true});
  await writeFile(new URL('founder-evaluation.json',target),JSON.stringify({model,mode:'local-model-unreviewed',rows},null,2)+'\n');
}
console.log(JSON.stringify({
  mode:live?'local-model-unreviewed':'fixture-transport-only',
  scenarios:rows.length,
  transportAndContextPass:rows.filter(x=>x.status===200&&x.suppliedExpectedSource).length,
  missingExpectedCitation:rows.filter(x=>x.citedExpectedSource===false).map(x=>x.id),
  semanticReviewCompleted:false,
  ...(live ? {localReviewFile:'.local/founder-evaluation.json'} : {}),
},null,2));
if(!ok)process.exitCode=1;
