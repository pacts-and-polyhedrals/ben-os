/** Validate a source-only transfer against two trusted local Git objects.
 * No network or writes; the local commit and baseline must already exist. */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, lstatSync } from 'node:fs';
import { resolve, join } from 'node:path';

const [base, candidate, directory] = process.argv.slice(2);
if (!base || !candidate || !directory || process.argv.length !== 5) {
  console.error('Usage: node scripts/verify-founder-source-transfer.mjs BASE_SHA CANDIDATE_SHA SOURCE_FOLDER');
  process.exit(2);
}
const git = (...args) => execFileSync('git', args, {maxBuffer: 32 * 1024 * 1024, stdio:['ignore','pipe','pipe']});
const sha = ref => {
  if (!/^[0-9a-f]{7,40}$/i.test(ref)) throw new Error('Expected a local reviewed commit SHA.');
  return git('rev-parse', '--verify', ref+'^{commit}').toString().trim();
};
try {
  const from=sha(base), to=sha(candidate), root=resolve(directory);
  if (!lstatSync(root).isDirectory() || lstatSync(root).isSymbolicLink()) throw new Error('Source must be a regular directory.');
  const patch=git('diff','--no-renames','--name-status','-z',from,to).toString('utf8').split('\0').filter(Boolean);
  if (!patch.length || patch.length%2) throw new Error('Empty or malformed source delta.');
  const expected=new Map();
  for(let i=0;i<patch.length;i+=2){
    const [status,file]=[patch[i],patch[i+1]];
    if(!['A','M'].includes(status)) throw new Error('Upload-only transfer cannot represent '+status+' '+file);
    const entry=git('ls-tree',to,'--',file).toString();
    if(!/^100(?:644|755) blob [0-9a-f]+\t/.test(entry)) throw new Error('Only regular files may be uploaded: '+file);
    expected.set(file,false);
  }
  function inspect(dir,prefix=''){
    for(const entry of readdirSync(dir,{withFileTypes:true})){
      const relative=prefix+entry.name, path=join(dir,entry.name);
      if(entry.isDirectory() && !entry.isSymbolicLink()){inspect(path,relative+'/');continue;}
      if(!entry.isFile() || !expected.has(relative)) throw new Error('Unexpected transfer item: '+relative);
      if(!readFileSync(path).equals(git('show',to+':'+relative))) throw new Error('Byte mismatch: '+relative);
      expected.set(relative,true);
    }
  }
  inspect(root);
  const missing=[...expected].filter(([,seen])=>!seen).map(([file])=>file);
  if(missing.length) throw new Error('Missing files: '+missing.join(', '));
  console.log(JSON.stringify({baseline:from,candidate:to,tree:git('rev-parse',to+'^{tree}').toString().trim(),verifiedFiles:expected.size},null,2));
} catch(e) {
  console.error(e.message);
  process.exitCode=1;
}
