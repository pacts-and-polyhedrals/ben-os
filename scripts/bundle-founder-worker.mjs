import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const root=new URL('../',import.meta.url);
const read=path=>readFile(new URL(path,root),'utf8');
const [worker,ai,charter,knowledge,creative,curriculum]=await Promise.all([
  read('cloudflare-worker.mjs'),read('src/founder-ai.mjs'),read('config/charter.json'),read('config/knowledge.json'),
  read('src/founder-creative.mjs'),read('config/creative-curriculum.json'),
]);

function inlineJSON(source,name,path,data) {
  const line=`import ${name} from '../config/${path}.json' with {type:'json'};`;
  if(source.split(line).length!==2) throw Error(`Expected exactly one ${name} import; refusing incomplete bundle.`);
  return source.replace(line,()=>`const ${name} = ${JSON.stringify(data)};`);
}

const link="import { answerFounderQuestion, founderAIReady } from './src/founder-ai.mjs';";
if(worker.split(link).length!==2) throw Error('Expected exactly one founder module import.');
const {principles:rawPrinciples,benTest}=JSON.parse(charter);
const principles=rawPrinciples.map(({id,title,text})=>({id,title,text}));
const entries=JSON.parse(knowledge).entries.map(({sourceId,title,terms,body})=>({sourceId,title,terms,body}));
let inline=inlineJSON(ai,'charter','charter',{principles,benTest});
inline=inlineJSON(inline,'knowledge','knowledge',{entries});
const creativeImports=[...inline.matchAll(/^import\s*\{([\w,\s]+)\}\s*from '\.\/founder-creative\.mjs';$/gm)];
if(creativeImports.length!==1)throw Error('Expected exactly one founder creative import.');
const [creativeLink, rawSymbols]=creativeImports[0];
const creativeExports=new Set([...creative.matchAll(/^export (?:function|const) (\w+)\b/gm)].map(([,name])=>name));
if(rawSymbols.split(',').map(name=>name.trim()).filter(Boolean).some(name=>!creativeExports.has(name)))
  throw Error('The creative import names do not match the ESM exports.');
const disciplines=JSON.parse(curriculum).disciplines.map(({id,name,techniques,starterExercise,feedbackQuestions})=>({id,name,techniques,starterExercise,feedbackQuestions}));
const creativeInline=inlineJSON(creative,'curriculum','creative-curriculum',{disciplines});
inline=inline.replace(creativeLink,()=>creativeInline);
const bundled=worker.replace(link,()=>inline);
if(/^\s*import\s/m.test(bundled)) throw Error('Unexpected import remains; use the normal Wrangler bundler.');
const dir=new URL('.local/',root);
await mkdir(dir,{recursive:true});
const target=new URL('ben-founder-worker.bundle.mjs',dir);
await writeFile(target,bundled);
console.log(JSON.stringify({file:'.local/ben-founder-worker.bundle.mjs',bytes:Buffer.byteLength(bundled),sha256:createHash('sha256').update(bundled).digest('hex')}));
