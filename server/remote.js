import {readFile} from 'node:fs/promises';

export async function dispatchRemote(job, {file=process.env.NODES_CONFIG, fetcher=fetch}={}) {
 if(!file) return null;
 const nodes=JSON.parse(await readFile(file,'utf8'));
 if(!Array.isArray(nodes)) throw Error('Node configuration must be an array');
 for(const node of nodes){
  const token=process.env[node.tokenEnv];
  if(!node.url || !token) continue;
  const base=new URL(node.url);
  if(base.protocol!=='https:' && !(base.protocol==='http:' && ['localhost','127.0.0.1','::1','[::1]'].includes(base.hostname))) throw Error('Remote nodes require HTTPS');
  const headers={authorization:`Bearer ${token}`};
  let health;
  try {const response=await fetcher(new URL('/health',base),{headers,signal:AbortSignal.timeout(5000)});if(!response.ok)continue;health=await response.json();} catch {continue;}
  if(!health.healthy || !Number.isFinite(health.freeBytes) || !Number.isInteger(health.running) || !Number.isInteger(health.maxConcurrency) || health.freeBytes<(job.ramBytes||0) || health.running>=Math.min(node.concurrency||1,health.maxConcurrency)) continue;
  // Once dispatched, do not repeat a potentially running job on another node.
  const response=await fetcher(new URL('/run',base),{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify(job),signal:AbortSignal.timeout(180000)});
  if(!response.ok) throw Error(`Remote worker returned HTTP ${response.status}`);
  const data=await response.json();if(typeof data.result!=='string'||!data.result.trim())throw Error('Remote worker returned an empty result');return data.result;
 }
 return null;
}
