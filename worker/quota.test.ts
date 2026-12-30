import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { it, expect } from 'vitest';
import { consumeLicenseDownload } from './licenseService';

it('atomically charges one receipt, enforces the last slot and rechecks suspension', async () => {
  const raw = new DatabaseSync(':memory:');
  for (const name of ['0001_licenses','0006_export_receipts'])
    raw.exec(readFileSync('migrations/'+name+'.sql','utf8'));
  raw.exec(`INSERT INTO users VALUES ('u','User','u@test.test','','active','2025','2025');
    INSERT INTO licenses VALUES ('L','u','key','quota','active',2,0,'2025-01-01',NULL,'','2025','2025');`);
  const db = {
    prepare: (sql:string) => ({bind: (...args:string[]) => ({
      run: () => raw.prepare(sql).run(...args),
      first: () => raw.prepare(sql).get(...args),
    })}),
    batch: (commands: {run:()=>unknown}[]) => {
      raw.exec('BEGIN');
      try { commands.forEach(c=>c.run()); raw.exec('COMMIT'); }
      catch (e) { raw.exec('ROLLBACK'); throw e; }
    },
  } as unknown as D1Database;
  const charge = (id:string) => consumeLicenseDownload(db,'L',id,new Date('2026-01-01'));
  const replies = await Promise.all(['a','a','b','c'].map(charge));
  expect(replies.map(r=>r.allowed)).toEqual([true,true,true,false]);
  expect(raw.prepare('SELECT downloads_used FROM licenses').get()).toMatchObject({downloads_used:2});
  raw.exec("UPDATE users SET status='suspended'");
  expect((await charge('a')).allowed).toBe(false);
  raw.close();
});
