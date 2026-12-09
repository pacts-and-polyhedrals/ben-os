import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
const identity=readFileSync(new URL('../ben-pilot-identity-schema.sql',import.meta.url),'utf8');
const board=readFileSync(new URL('../ben-founder-schema.sql',import.meta.url),'utf8');
function create(){
 const db=new DatabaseSync(':memory:');
 db.exec('PRAGMA foreign_keys=ON');
 db.exec(identity);db.exec(board);
 return db;
}
test('synthetic founder board data restores with integrity but never copies active authentication',()=>{
 const old=create(), fresh=create();
 try {
  old.prepare('INSERT INTO users VALUES (?,?,?,?,?,?,?)').run('synthetic-founder',1001,'test-founder','Test founder',1,2,'active');
  old.prepare('INSERT INTO founder_updates VALUES (?,?,?,?,?,?,?)').run('ACT-001','needs_review','Draft under review','FIXTURE-001','','synthetic-founder',3);
  old.prepare('INSERT INTO audit VALUES (?,?,?,?,?,?)').run('synthetic-audit','synthetic-founder','founder_progress_updated','founder_action','ACT-001',3);
  old.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run('fixture-session','synthetic-founder','fixture-csrf',8000);
  old.prepare('INSERT INTO oauth_states VALUES (?,?)').run('fixture-oauth',8000);
  fresh.exec('BEGIN');
  const [user]=old.prepare('SELECT id,github_id,github_login,display_name,joined_at,last_login,status FROM users').all();
  fresh.prepare('INSERT INTO users VALUES (?,?,?,?,?,?,?)').run(...Object.values(user));
  const [update]=old.prepare('SELECT action_id,state,public_note,evidence_ref,owner_note,updated_by,updated_at FROM founder_updates').all();
  fresh.prepare('INSERT INTO founder_updates VALUES (?,?,?,?,?,?,?)').run(...Object.values(update));
  const [event]=old.prepare('SELECT id,actor_id,action,entity,record_id,created_at FROM audit').all();
  fresh.prepare('INSERT INTO audit VALUES (?,?,?,?,?,?)').run(...Object.values(event));
  fresh.exec('COMMIT');
  for(const t of ['users','founder_updates','audit'])
   assert.deepEqual(fresh.prepare('SELECT * FROM '+t).all(),old.prepare('SELECT * FROM '+t).all());
  for(const t of ['sessions','oauth_states'])
   assert.equal(fresh.prepare('SELECT COUNT(*) as n FROM '+t).get().n,0);
  assert.deepEqual(fresh.prepare('PRAGMA foreign_key_check').all(),[]);
  fresh.exec(identity);fresh.exec(board);
  assert.equal(fresh.prepare('SELECT COUNT(*) AS n FROM audit').get().n,1);
 } finally {old.close();fresh.close()}
});
