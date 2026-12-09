/** Test an already packaged dashboard Worker without touching the checkout or Cloudflare. */
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [bundlePath, expectedHash, sourceCommit] = process.argv.slice(2);
if (process.argv.length !== 5 || !bundlePath || !/^[a-f\d]{64}$/i.test(expectedHash || '') || !/^[a-f\d]{40}$/i.test(sourceCommit || '')) {
  console.error('Usage: node scripts/test-founder-dashboard-bundle.mjs BUNDLE_FILE BUNDLE_SHA256 SOURCE_COMMIT');
  process.exit(2);
}
const bundle = readFileSync(resolve(bundlePath));
const calculated = createHash('sha256').update(bundle).digest('hex');
if (calculated !== expectedHash.toLowerCase()) {
  console.error('Bundle SHA-256 does not match the reviewed transfer.');
  process.exit(1);
}
const fixtureRoot = mkdtempSync(join(tmpdir(), 'ben-dashboard-fixture-'));
const git = (...args) => execFileSync('git', args, { stdio: ['ignore','pipe','pipe'], maxBuffer: 8*1024*1024 });
const fixtures = ['tests/cloudflare-auth.test.mjs', 'tests/cloudflare-founder.test.mjs'];
try {
  const resolved = git('rev-parse','--verify',sourceCommit+'^{commit}').toString().trim();
  if (resolved !== sourceCommit.toLowerCase()) throw new Error('Expected the exact candidate source commit.');
  mkdirSync(join(fixtureRoot,'tests'));
  writeFileSync(join(fixtureRoot,'candidate.mjs'),bundle);
  for (const path of ['ben-pilot-identity-schema.sql','ben-founder-schema.sql']) {
    writeFileSync(join(fixtureRoot,path),git('show',resolved+':'+path));
  }
  for (const path of fixtures) {
    const original = git('show',resolved+':'+path).toString('utf8');
    const source = "'../cloudflare-worker.mjs'";
    if (original.split(source).length !== 2) throw new Error('Integration fixture import changed: '+path);
    writeFileSync(join(fixtureRoot,path),original.replace(source,"'../candidate.mjs'"));
  }
  console.log('Local fixtures only. No hosted provider, real account or actual database is used.');
  const run = spawnSync(process.execPath,['--test',...fixtures],{cwd:fixtureRoot,stdio:'inherit'});
  if (run.error) throw run.error;
  process.exitCode = run.status ?? 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  rmSync(fixtureRoot,{recursive:true,force:true});
}
