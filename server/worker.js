import http from 'node:http';
import os from 'node:os';
import {timingSafeEqual} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {complete} from './engine.js';
export function createWorker({token=process.env.WORKER_TOKEN,maxConcurrency=Number(process.env.WORKER_CONCURRENCY||1),execute=job=>complete(job.prompt,job.tier)}={}) {
 if(!token) throw Error('WORKER_TOKEN is required');
 if(!Number.isInteger(maxConcurrency)||maxConcurrency<1)throw Error('Invalid worker concurrency');
 let running=0;
 return http.createServer(async(req,res)=>{
  const send=(status,body)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(body));};
  const a=Buffer.from(req.headers.authorization||''),b=Buffer.from(`Bearer ${token}`);
  if(a.length!==b.length||!timingSafeEqual(a,b))return send(401,{error:'Unauthorized'});
  if(req.method==='GET'&&req.url==='/health')return send(200,{healthy:true,freeBytes:os.freemem(),running,maxConcurrency});
  if(req.method!=='POST'||req.url!=='/run')return send(404,{error:'Not found'});
  if(running>=maxConcurrency)return send(503,{error:'Worker is at capacity'});
  running++;
  try {let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>1024*1024)return send(413,{error:'Request too large'});}let job;try{job=JSON.parse(body)}catch{return send(400,{error:'Invalid JSON'})}if(typeof job.prompt!=='string'||!job.prompt.trim()||!['fast','think'].includes(job.tier))return send(400,{error:'Invalid job'});return send(200,{result:await execute(job)});}catch(e){return send(500,{error:e.message})}finally{running--;}
 });
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){try{process.loadEnvFile('.env')}catch(e){if(e.code!=='ENOENT')throw e}const server=createWorker();server.listen(Number(process.env.WORKER_PORT||8787),process.env.WORKER_HOST||'127.0.0.1',()=>console.log('Worker listening'));}
