import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('Pages build includes only reviewed public inputs and strips draft source fields', t=>{
 const root=mkdtempSync(join(tmpdir(),'ben-public-build-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 for(const folder of ['scripts','config','site','dist'])mkdirSync(join(root,folder));
 const site=['.nojekyll','app.js','index.html','styles.css'];
 const config=['charter.json','creative-curriculum.json','launch-actions.json',
   'module-delivery-status.json','roadmap-modules.json','roles.json'];
 cpSync(new URL('../scripts/build-site.mjs',import.meta.url),join(root,'scripts','build-site.mjs'));
 for(const file of site)cpSync(new URL('../site/'+file,import.meta.url),join(root,'site',file));
 for(const file of config)cpSync(new URL('../config/'+file,import.meta.url),join(root,'config',file));
 for(const [folder,file] of [['site','rough-draft.txt'],['site','.local-note'],['config','internal.json'],['dist','stale-export.txt']])
   writeFileSync(join(root,folder,file),'SYNTHETIC FILE. NOT FOR PAGES.');
 execFileSync(process.execPath,[join(root,'scripts','build-site.mjs')]);
 assert.deepEqual(readdirSync(join(root,'dist')).sort(),[...site,'data'].sort());
 assert.deepEqual(readdirSync(join(root,'dist','data')).sort(),config);
 for(const file of ['charter.json','launch-actions.json'])
   assert.ok(!('source' in JSON.parse(readFileSync(join(root,'dist','data',file),'utf8'))));
});
