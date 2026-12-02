import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';
import {failover} from '../server/engine.js';
import {createWorker} from '../server/worker.js';
import {dispatchRemote} from '../server/remote.js';
test('failover skips rate-limited provider until cooldown expires',async()=>{let now=1000,calls=0;const ledger=new Map(),providers=[{id:'first',run:async()=>{calls++;const e=Error('limited');e.status=429;e.retryAfterMs=500;throw e}},{id:'second',run:async()=> 'success'}];assert.equal(await failover(providers,'x',{ledger,now:()=>now}),'success');assert.equal(await failover(providers,'x',{ledger,now:()=>now}),'success');assert.equal(calls,1);now+=501;await failover(providers,'x',{ledger,now:()=>now});assert.equal(calls,2)});
test('worker authenticates and remote scheduler dispatches and checks capacity',async()=>{const server=createWorker({token:'test-secret',execute:async job=>`done ${job.prompt}`});await new Promise(r=>server.listen(0,'127.0.0.1',r));const dir=await mkdtemp(path.join(os.tmpdir(),'desk-node-')),file=path.join(dir,'nodes.json'),url=`http://127.0.0.1:${server.address().port}`;process.env.TEST_WORKER_TOKEN='test-secret';try{assert.equal((await fetch(`${url}/health`)).status,401);await writeFile(file,JSON.stringify([{url,tokenEnv:'TEST_WORKER_TOKEN',concurrency:1}]));assert.equal(await dispatchRemote({prompt:'hello',tier:'think',ramBytes:0},{file}),'done hello');assert.equal(await dispatchRemote({prompt:'hello',tier:'think',ramBytes:Number.MAX_SAFE_INTEGER},{file}),null)}finally{delete process.env.TEST_WORKER_TOKEN;await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true})}});
