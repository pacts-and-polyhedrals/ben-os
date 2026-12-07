import charter from '../config/charter.json' with {type:'json'};
import knowledge from '../config/knowledge.json' with {type:'json'};

const MODEL = '@cf/meta/llama-3.1-8b-instruct';
const MAX_FORM_BYTES = 6500;
const MAX_QUESTION = 1200;
const MAX_REPLY = 6000;
const words = text => new Set(String(text).toLowerCase().match(/[a-z0-9][a-z0-9-]{2,}/g) || []);
const stop = new Set('the and are for what which where when how can could would should does with from have has any this that will ben tell please about'.split(' '));
const retrievalAliases={
  'BEN-04':['dissent','disagree','disagreement','kindness','ranking','score','scoring','social-credit','appeal','appeals','moderation','sanctions'],
  'BEN-06':['casework','permission','permissions','access','steward operations'],
};
const privatePattern = /(?:[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:bearer\s+|api[_ ]?key\s*[=:]\s*|password\s*[=:]\s*)\S+|https?:\/\/|-----BEGIN |\+?\d[\d ().-]{10,}\d)/i;

export const founderAIReady = env => env.BEN_FOUNDER_AI === 'enabled' &&
  typeof env.AI?.run === 'function' && typeof env.FOUNDER_AI_LIMIT?.limit === 'function';

function selectSources(question) {
  const query = [...words(question)].filter(word => !stop.has(word));
  return knowledge.entries.map(entry => {
    const keywords = words([entry.title,entry.sourceId,...entry.terms,...(retrievalAliases[entry.sourceId]||[])].join(' '));
    const body = words(entry.body);
    const score = query.reduce((sum, word) => sum + (keywords.has(word) ? 4 : body.has(word) ? 1 : 0), 0);
    return {entry,score};
  }).filter(x => x.score >= 2).sort((a,b)=>b.score-a.score || a.entry.sourceId.localeCompare(b.entry.sourceId))
    .filter((item, index, ranked) => index===0 || (index===1 && item.score>=4 && item.score>=ranked[0].score*0.75))
    .map(x=>x.entry);
}

// Keep these two authority-sensitive lookups editorially checked and separate
// from generation. Both summaries are anchored to config/knowledge.json.
function draftReference(question) {
  if (!/\b(?:draft|propos(?:ed|al)|under consideration)\b/i.test(question) ||
      !/^\s*(?:what|how|which|could you explain|can you explain)\b/i.test(question)) return null;
  const appeal=/\bappeals?\b/i.test(question) && /\b(?:moderat\w*|review\w*|sanction\w*|safety)\b/i.test(question);
  const governance=/\b(?:quorum|vot\w*)\b/i.test(question) && /\b(?:record\w*|minutes|adopt\w*)\b/i.test(question);
  if (appeal===governance) return null;
  const source=knowledge.entries.find(entry=>entry.sourceId===(appeal?'BEN-04':'BEN-03'));
  if(!source) return null;
  const answer=appeal ?
    'The draft [BEN-04] calls for impartial review by someone without a conflict, written reasons, relevant evidence, proportionate sanctions, and a right to appeal. Independent appeal reviewers and backups still need to be appointed and tested before launch. This pilot cannot take reports or confirm an appeal contact.' :
    'Under draft [BEN-03], Board quorum is four unconflicted participants. Ordinary Board decisions need three yes votes; reserved decisions need four yes votes out of six seats. The separate committee threshold is two of three for authorised matters. Adoption requires a recorded human founding vote and an effective date; this pilot cannot verify that either exists.';
  return {status:200,answer,sources:[{id:source.sourceId,title:source.title}],kind:'draft-reference'};
}

async function readForm(req) {
  if (!/^application\/x-www-form-urlencoded(?:\s*;|$)/i.test(req.headers.get('content-type') || '') || !req.body)
    return {status:415,error:'Use the founder question form.'};
  const reader=req.body.getReader(), chunks=[];
  let size=0;
  try {
    for (;;) {
      const {value,done} = await reader.read();
      if (done) break;
      size+=value.byteLength;
      if (size>MAX_FORM_BYTES) {
        void reader.cancel().catch(()=>{});
        return {status:413,error:'The question form is too large.'};
      }
      chunks.push(value);
    }
    const bytes=new Uint8Array(size);
    let offset=0;
    for (const chunk of chunks) {bytes.set(chunk,offset);offset+=chunk.byteLength;}
    const form = new URLSearchParams(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    for (const key of ['csrf','question','consent']) if(form.getAll(key).length!==1)
      return {status:400,error:'The form was incomplete. Reload it and try again.'};
    return {form};
  } catch { return {status:400,error:'The question form could not be read.'}; }
}

export async function answerFounderQuestion(req, env, user, origin) {
  if (!user || !['founder','steward'].includes(user.role) || req.headers.get('origin')!==origin)
    return {status:403,error:'Founder or steward authorisation required.'};
  if (!founderAIReady(env)) return {status:503,error:'The founder AI pilot is not enabled.'};
  const body=await readForm(req);
  if (!body.form) return body;
  const {form}=body;
  if (form.get('csrf')!==user.csrf || !user.csrf) return {status:403,error:'Invalid form session. Reload the form.'};
  if (form.get('consent')!=='yes') return {status:400,error:'Confirm that your question is non-sensitive and can be sent to Cloudflare.'};
  const question=form.get('question').trim();
  if (!question || question.length>MAX_QUESTION) return {status:400,error:'Enter a question of 1 to 1,200 characters.'};
  if (privatePattern.test(question)) return {status:400,error:'Remove contact details, links, secrets and identifiers before submitting.'};

  const currentEvent=/\b(?:yesterday|today|right now|last night|last meeting|recently|this week)\b/i.test(question);
  const liveRecord=currentEvent && /\b(?:vot\w*|appeal\w*|approv\w*|appoint\w*|sanction\w*|minutes|decision\w*)\b/i.test(question);
  const entries=currentEvent ? [] : selectSources(question);
  const available=new Map(entries.map(x=>[x.sourceId,{id:x.sourceId,title:x.title}]));
  const matchedPrinciples=!currentEvent && /\b(?:charter|principles?|founding values|ethos)\b/i.test(question);
  const rules=matchedPrinciples ? charter.principles.map(p=>p.id+'. '+p.title+': '+p.text).join('\n') : '';
  if(rules) available.set('BEN-01',{id:'BEN-01',title:'Founding principles'});
  const evidence=entries.map(x=>'['+x.sourceId+'] '+x.title+'\n'+x.body).join('\n\n');
  const draftQuestion=!currentEvent && /\b(?:draft|proposed|policy|quorum|moderation appeal|dissent|private casework|ranked by kindness|lose membership access)\b/i.test(question);
  const requiredSource=draftQuestion ? entries[0]?.sourceId ?? (rules ? 'BEN-01' : null) : null;
  const system=[
    'You are B.E.N., a read-only founder pilot. Answer directly in at most 60 words.',
    'B.E.N. sources are historical draft proposals, not adopted policy. Never imply a live vote, approval, appointment or report contact.',
    'You have no tools, live records, private Drive or casework. You cannot act, spend, vote, approve, punish or rank people.',
    'Use only supplied draft notes for B.E.N. claims. Preserve which role can do what and under which conditions. Do not infer missing steps.',
    requiredSource ? 'Begin with "The draft ['+requiredSource+'] says" and give only the supported takeaway. Use any other citation only if that note supports the claim.' :
      'For general advice, cite a B.E.N. source only if you use it. For questions about current events or actual votes, say the live records are not available.',
    evidence ? 'Draft source notes:\n'+evidence : 'No topic-specific draft note matched.',
    rules && '[BEN-01] Proposed principles, not adopted:\n'+rules,
  ].filter(Boolean).join('\n\n');
  let timer;
  try{
    const quota=await env.FOUNDER_AI_LIMIT.limit({key:'founder-ai:'+String(user.github_id)});
    if (!quota?.success) return {status:429,error:'Too many questions. Wait a minute and try again.'};
    if(liveRecord) return {status:200,answer:'I cannot check live voting, decisions or appeal records. Use the authorised human record for that decision; draft notes do not tell us what happened.',sources:[],kind:'records-unavailable'};
    const reference=currentEvent ? null : draftReference(question);
    if(reference) return reference;
    const result=await Promise.race([
      env.AI.run(MODEL,{messages:[{role:'system',content:system},{role:'user',content:question}],max_tokens:120,temperature:0.1}),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('timeout')),15000);}),
    ]);
    const answer=typeof result?.response==='string'?result.response.trim():'';
    if (!answer || answer.length>MAX_REPLY || privatePattern.test(answer))
      return {status:502,error:'The model did not return a usable answer. No changes were made.'};
    const cites=[...new Set([...answer.matchAll(/\[(BEN-[A-Z0-9]+)\]/g)].map(x=>x[1]))];
    if(cites.some(id=>!available.has(id))) return {status:502,error:'The model cited a source this pilot did not supply. Try rephrasing the question.'};
    if(requiredSource&&!cites.includes(requiredSource))
      return {status:502,error:'The model did not cite the matching draft note. No answer was shown; try a more specific question.'};
    return {status:200,answer,sources:cites.map(id=>available.get(id)),kind:'model'};
  } catch {
    return {status:503,error:'Model or request limit unavailable. Nothing was changed; try again later.'};
  } finally { clearTimeout(timer); }
}
