import { readFile } from 'node:fs/promises';
const cfg = async (name) => JSON.parse(await readFile(new URL('../config/'+name+'.json',import.meta.url)));
const [{modules:roadmap},{issues},{modules:delivery}]=await Promise.all([
  cfg('roadmap-modules'),cfg('roadmap-issues'),cfg('module-delivery-status')
]);
function index(items, key, label) {
  const rows=new Map();
  for (const item of items) {
    if(!item[key] || rows.has(item[key])) throw Error('Missing or duplicate '+label+': '+item[key]);
    rows.set(item[key],item);
  }
  return rows;
}
const modules=index(roadmap,'id','roadmap module');
const status=index(delivery,'id','implementation status');
index(issues,'id','engineering story');
for(const id of status.keys()) if(!modules.has(id)) throw Error('Status for unknown module: '+id);
for(const issue of issues) if(!modules.has(issue.moduleId)) throw Error('Unknown issue owner: '+issue.id);
function dependencyOrder(){
  const order=[], visited=new Set(), visiting=new Set();
  function walk(id){
    if(visiting.has(id)) throw Error('Dependency cycle at '+id);
    if(visited.has(id))return;
    if(!modules.has(id))throw Error('Missing module '+id);
    visiting.add(id);
    for(const dependency of modules.get(id).depends)walk(dependency);
    visiting.delete(id); visited.add(id); order.push(id);
  }
  for(const id of modules.keys())walk(id);
  return order;
}
const results=dependencyOrder().map(id=>{
  const m=modules.get(id), d=status.get(id);
  if(!d) throw Error('No implementation status for '+id);
  if(!Array.isArray(m.acceptance)||!m.acceptance.length)throw Error('No acceptance criteria for '+id);
  const rows=issues.filter(s=>s.moduleId===id);
  if(rows.length!==m.stories.length)throw Error('Story mapping incomplete for '+id);
  const byId=new Map(rows.map(s=>[s.id,s]));
  const stories=m.stories.map((title,i)=>{
    const storyId=id+'-'+String(i+1).padStart(2,'0');
    const story=byId.get(storyId);
    if(!story || story.title!==title) throw Error('Story mapping differs from source for '+storyId);
    if(!Array.isArray(story.acceptance) || !story.acceptance.length) throw Error('No story acceptance criteria for '+storyId);
    return {id:storyId,title,acceptanceCriteria:story.acceptance};
  });
  return {
    id, name:m.name, targetRelease:m.release, priority:m.priority, dependsOn:m.depends,
    baselineStage:d.stage, baselineRecorded:d.whatExists, baselineEvidence:d.evidence||[],
    baselineEvidenceReview:d.lastEvidenceReview||null, baselineRemainingGates:d.remainingGates||[],
    acceptanceCriteria:m.acceptance, stories,
    independentReview:'not_performed_by_inventory',
  };
});
const report={
  kind:'roadmap evidence inventory, not independent validation',
  counts:{modules:results.length,stories:issues.length,
    prototypePartial:results.filter(x=>x.baselineStage==='prototype_partial').length,
    planned:results.filter(x=>x.baselineStage==='planned').length,
    claimedProductionComplete:results.filter(x=>x.baselineStage==='verified_complete').length,
    withRecordedEvidence:results.filter(x=>x.baselineEvidence.length).length},
  modules:results,
};
if(process.argv.includes('--json')) console.log(JSON.stringify(report,null,2));
else {
  console.log('# B.E.N. Roadmap Evidence Inventory');
  console.log('\n'+JSON.stringify(report.counts)+'\n');
  console.log('Dependency order. Existing evidence is listed as recorded, not independently confirmed. Human adoption, acceptance and legal authority are separate from completed software.\n');
  for(const m of results){
    console.log('## '+m.id+' · '+m.name);
    console.log('\nBaseline: '+m.baselineStage+' · '+m.targetRelease+' · '+m.priority+
      ' · Depends on: '+(m.dependsOn.join(', ')||'none')+'\n');
    console.log(m.baselineRecorded+'\n');
    for(const link of m.baselineEvidence)console.log('- Recorded evidence: '+link);
    for(const gate of m.baselineRemainingGates)console.log('- Recorded remaining gate: '+gate);
    for(const criteria of m.acceptanceCriteria)console.log('- Verify: '+criteria);
    console.log('\nStories: '+m.stories.map(s=>s.id).join(', ')+'\n');
  }
}
