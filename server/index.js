import 'dotenv/config';import {dispatchRemote} from './remote.js';import express from 'express';import path from 'node:path';import {randomUUID} from 'node:crypto';import {Store} from './store.js';import {complete,routeTier,researchPrompt} from './engine.js';import {samples} from './samples.js';
import {answerThread, replyContext, threadEntries} from './thread.js';
const app=express(),demo=process.argv.includes('--demo'),store=new Store(path.resolve('data',demo?'demo':'reports'));app.disable('x-powered-by');app.use(express.json({limit:'128kb'}));
// Bind to loopback: this is a single-user local service without authentication.
app.use('/api',(req,res,next)=>{const origin=req.get('origin');if(origin){try{if(new URL(origin).host!==req.get('host'))return res.status(403).json({error:'Cross-origin requests are not allowed'});}catch{return res.status(403).json({error:'Invalid origin'})}}next()});
if(demo){await store.init();if(!(await store.list()).length)for(const s of samples)await store.save({id:randomUUID(),...s,status:'ready',pinned:false,createdAt:Date.now(),updatedAt:Date.now(),thread:[]})}
const wrap=fn=>async(req,res)=>{try{await fn(req,res)}catch(e){console.error(e.message);res.status(e.code==='ENOENT'?404:400).json({error:e.message})}};
app.get('/api/health',(req,res)=>res.json({ok:true,mode:demo?'demo':'local'}));app.get('/api/reports',wrap(async(req,res)=>res.json(await store.list())));
app.post('/api/reports',wrap(async(req,res)=>{const {prompt,topics,depth,charts,tier}=req.body;if(typeof prompt!=='string'||!prompt.trim()||prompt.length>10000)throw Error('Enter a prompt under 10,000 characters');if(!Array.isArray(topics)||topics.some(t=>typeof t!=='string'))throw Error('Invalid topics');const now=Date.now(),report={id:randomUUID(),title:prompt.trim().slice(0,90),body:'',status:'researching',pinned:false,createdAt:now,updatedAt:now,thread:[]};await store.save(report);res.status(202).json(report);try{report.body=demo?`# ${report.title}\n\nThis is a simulated demo response. Configure a provider for a real draft.\n\n## Next steps\n- Identify reliable primary sources.\n- Compare evidence and record uncertainties.`:await (async()=>{const request=researchPrompt({prompt,topics,depth,charts}),modelTier=routeTier(tier,depth,prompt);return (depth==='deep' ? await dispatchRemote({prompt:request,tier:modelTier,ramBytes:Number(process.env.REMOTE_MIN_FREE_BYTES||0)}) : null) ?? await complete(request,modelTier)})();report.status='ready'}catch(e){report.status='error';report.body=`Research could not complete: ${e.message}`}await store.mutate(report.id, current => store.save({ ...current, body: report.body, status: report.status, updatedAt: Date.now() })).catch(error => { if (error.code !== 'ENOENT') console.error(error.message); })}));
app.patch('/api/reports/:id', wrap(async (req, res) => {
  if (typeof req.body.pinned !== 'boolean') throw Error('Expected pinned boolean');
  res.json(await store.mutate(req.params.id, async report => {
    report.pinned = req.body.pinned;
    report.updatedAt = Date.now();
    return store.save(report);
  }));
}));

app.delete('/api/reports/:id', wrap(async (req, res) => {
  await store.mutate(req.params.id, report => store.remove(report.id));
  res.status(204).end();
}));

app.post('/api/reports/:id/thread', wrap(async (req, res) => {
  const { message, mode, replyTo } = req.body;
  if (typeof message !== 'string' || !message.trim() || message.length > 10000 ||
      !['ask', 'research', 'modify'].includes(mode) ||
      (replyTo != null && typeof replyTo !== 'string')) throw Error('Invalid message, mode, or reply');

  res.json(await store.mutate(req.params.id, async report => {
    if (report.status !== 'ready') throw Error('Report is not ready');
    const entries = threadEntries(report);
    const context = replyContext(entries, replyTo);
    const answer = await answerThread({ mode, message: message.trim(), context, report: report.body, demo });
    report.thread = [...entries, {
      id: randomUUID(), mode, message: message.trim(), replyTo: replyTo ?? null,
      answer: mode === 'modify' ? 'Report updated.' : answer,
    }];
    if (mode === 'modify') report.body = answer;
    report.updatedAt = Date.now();
    return store.save(report);
  }));
}));

app.delete('/api/reports/:id/thread', wrap(async (req, res) => {
  res.json(await store.mutate(req.params.id, report => {
    report.thread = [];
    return store.save(report);
  }));
}));

app.use(express.static(path.resolve('dist')));app.listen(Number(process.env.PORT)||3000,'127.0.0.1',()=>console.log(`Deep Research Desk listening on http://127.0.0.1:${Number(process.env.PORT)||3000} (${demo?'demo':'local'})`));
