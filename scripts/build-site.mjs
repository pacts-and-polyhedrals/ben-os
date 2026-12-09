import { mkdir, readFile, writeFile, rm, lstat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dist=path.join(root,'dist');
// Only these reviewed inputs belong on GitHub Pages; do not copy the entire
// staging directory, where a developer may have left a draft or local export.
const siteFiles=['.nojekyll','app.js','index.html','styles.css'];
const dataFiles=['charter.json','launch-actions.json','roles.json','creative-curriculum.json','roadmap-modules.json','module-delivery-status.json'];
async function readRegular(dir,file) {
 const source=path.join(root,dir,file);
 if(!(await lstat(source)).isFile())throw Error('Public build input must be a regular file: '+dir+'/'+file);
 return readFile(source);
}
const siteAssets=await Promise.all(siteFiles.map(async file=>[file,await readRegular('site',file)]));
const datasets=await Promise.all(dataFiles.map(async file=>{
 const data=JSON.parse(await readRegular('config',file));
 if(file==='launch-actions.json'||file==='charter.json')delete data.source;
 return [file,JSON.stringify(data,null,2)+'\n'];
}));
await rm(dist,{recursive:true,force:true});
await mkdir(path.join(dist,'data'),{recursive:true});
await Promise.all(siteAssets.map(([file,content])=>writeFile(path.join(dist,file),content)));
await Promise.all(datasets.map(([file,content])=>writeFile(path.join(dist,'data',file),content)));
console.log('Built static BEN dashboard in dist/ (no private source URLs or casework data).');
