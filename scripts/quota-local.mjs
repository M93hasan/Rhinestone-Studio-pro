// Runs only in an in-memory Miniflare D1 database. No Wrangler credentials.
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { build } from 'esbuild';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const bundled = await build({entryPoints:['worker/index.ts'],bundle:true,write:false,
  format:'esm',platform:'browser',external:['node:*']});
const mf = new Miniflare(convertV4MiniflareOptions({workers:[{name:'local',modules:true,script:bundled.outputFiles[0].text,
  compatibilityDate:'2025-09-01',compatibilityFlags:['nodejs_compat'],d1Databases:['DB']}]}));
try {
  const db=await mf.getD1Database('DB');
  for(const name of readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort()){
    const sql=readFileSync('migrations/'+name,'utf8').replace(/--[^\n]*/g,'').trim();
    const commands=sql.split(/;\s*(?=CREATE |ALTER |DROP )/);
    await db.batch(commands.map(sql=>db.prepare(sql.trim())));
  }
  await db.batch([
    db.prepare("INSERT INTO users VALUES('u','Local','u@example.test','','active','2025','2025')"),
    db.prepare("INSERT INTO licenses VALUES('L','u','local','quota','active',2,0,'2025-01-01',NULL,'','2025','2025')")
  ]);
  const {createUserSession}=await import('data:text/javascript;base64,'+Buffer.from(
    (await build({entryPoints:['worker/googleAuth.ts'],bundle:true,write:false,platform:'node',format:'esm'}))
      .outputFiles[0].contents).toString('base64'));
  const cookie=(await createUserSession(db,'u','password')).split(';')[0];
  const origin='https://studio.test';
  const authorize=async (id,body)=>{
    const response=await mf.dispatchFetch(origin+'/api/export/authorize',{method:'POST',body,
      headers:{Origin:origin,Cookie:cookie,'X-License-Id':'L','Idempotency-Key':id}});
    await response.text();
    return response.status;
  };
  const id=crypto.randomUUID();
  assert.equal(await authorize(crypto.randomUUID(),'{}'),400);
  const repeat=await Promise.all([authorize(id),authorize(id)]);
  assert.deepEqual(repeat,[200,200]);
  const concurrent=await Promise.all(Array.from({length:8},()=>authorize(crypto.randomUUID())));
  assert.equal(concurrent.filter(code=>code===200).length,1);
  assert.equal(concurrent.filter(code=>code===403).length,7);
  assert.equal(await db.prepare('SELECT downloads_used FROM licenses').first('downloads_used'),2);
  console.log('PASS: repeated request charged once, one of eight granted final slot');
} finally { await mf.dispose(); }
