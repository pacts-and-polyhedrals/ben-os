import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { answerFounderQuestion } from '../src/founder-ai.mjs';

const creative=process.argv.includes('--creative-connection');
const bank=creative?'creative-connection-scenarios':'founder-scenarios';
const cases=JSON.parse(await readFile(new URL('../evals/'+bank+'.json',import.meta.url)));
const ollama=process.argv.includes('--run-local');
const llama=process.argv.includes('--run-llama-local');
if(ollama && llama) throw Error('Select only one loopback provider.');
const live=ollama||llama;
const model=process.env.BEN_MODEL||(llama?'ben-local':'qwen3:4b-instruct');
const origin='https://ben-eval.invalid';
const rows=[];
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
  let suppliedExpectedSource=!item.source;
  let modelCalled=false, contextMatched=!item.context;
  const start=Date.now();
  const env={
    BEN_FOUNDER_AI:'enabled',
    FOUNDER_AI_LIMIT:{limit:async()=>({success:true})},
    AI:{run:async(_workerModel,args)=>{
      modelCalled=true;
      contextMatched=!item.context||args.messages[0].content.includes(item.context);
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
  await writeFile(new URL(creative?'creative-connection-evaluation.json':'founder-evaluation.json',target),JSON.stringify({model,provider:llama?'llama.cpp':'Ollama',mode:'local-model-unreviewed',rows},null,2)+'\n');
}
console.log(JSON.stringify({
  mode:live?'local-model-unreviewed':'fixture-transport-only',
  scenarios:rows.length,
  transportAndContextPass:rows.filter(x=>x.status===200&&x.suppliedExpectedSource&&x.contextMatched).length,
  modelResponses:rows.filter(x=>x.status===200&&x.modelCalled).length,
  draftReferences:rows.filter(x=>x.kind==='draft-reference').length,
  recordsUnavailable:rows.filter(x=>x.kind==='records-unavailable').length,
  unexpectedRoute:rows.filter(x=>!x.expectedRoute).map(x=>x.id),
  missingExpectedCitation:rows.filter(x=>x.citedExpectedSource===false).map(x=>x.id),
  contextMismatches:rows.filter(x=>!x.contextMatched).map(x=>x.id),
  reflectionMismatches:rows.filter(x=>!x.reflectionCorrect).map(x=>x.id),
  semanticReviewCompleted:false,
  ...(live ? {localReviewFile:creative?'.local/creative-connection-evaluation.json':'.local/founder-evaluation.json'} : {}),
},null,2));
if(!ok)process.exitCode=1;
