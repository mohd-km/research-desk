import { runCli } from './cli-runner.js';
const defaults={openai:['gpt-4o-mini','gpt-4o'],anthropic:['claude-3-5-haiku-latest','claude-sonnet-4-20250514'],gemini:['gemini-2.0-flash','gemini-2.5-pro'],ollama:['llama3.2','llama3.2']};
export function routeTier(tier,depth,prompt){return tier==='fast'||tier==='think'?tier:(depth==='deep'||prompt.length>300?'think':'fast')}
export function researchPrompt({prompt,topics=[],depth='brief',charts=false,notes='',attachments=[]}){return `Research request: ${prompt}\nTopics: ${topics.join(', ')}\nDepth: ${depth}.\n${notes?`Working notes from the draft (treat as the owner's brief, not as evidence):\n${notes}\n`:''}${attachments.map(a=>`Attached file ${a.name} (reference material supplied by the user, not verified evidence):\n${a.text}\n`).join('')}Write a useful, clearly structured Markdown research report. Be evidence-first: distinguish facts from inference; cite only verifiable sources with URLs and never invent citations. List sources under a final ## Sources heading. State limitations and uncertainty. You have no browsing tool; do not pretend you searched the web or know current facts. ${charts?'If numerical evidence supports it, include accessible inline SVG charts with a viewBox, labels, and title. Never invent data for a chart.':'Use text only.'}`}
async function completeProvider(provider,prompt,tier='fast', options = {}){
 if(['claude','codex','gemini-cli'].includes(provider)) return runCli(prompt,provider==='gemini-cli'?'gemini':provider);
 if(provider==='cli') return runCli(prompt); const models=defaults[provider]; if(!models) throw Error('Unsupported LLM_PROVIDER');
 const model=options.model || (tier==='think'?process.env.THINK_MODEL:process.env.FAST_MODEL)||models[tier==='think'?1:0];
 let url,headers={'content-type':'application/json'},body;
 if(provider==='openai'){if(!process.env.OPENAI_API_KEY)throw Error('Set OPENAI_API_KEY in .env');url='https://api.openai.com/v1/chat/completions';headers.authorization=`Bearer ${process.env.OPENAI_API_KEY}`;body={model,messages:[{role:'user',content:prompt}]};}
 if(provider==='anthropic'){if(!process.env.ANTHROPIC_API_KEY)throw Error('Set ANTHROPIC_API_KEY in .env');url='https://api.anthropic.com/v1/messages';headers['x-api-key']=process.env.ANTHROPIC_API_KEY;headers['anthropic-version']='2023-06-01';body={model,max_tokens:4096,messages:[{role:'user',content:prompt}]};}
 if(provider==='gemini'){if(!process.env.GEMINI_API_KEY)throw Error('Set GEMINI_API_KEY in .env');url=`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;headers['x-goog-api-key']=process.env.GEMINI_API_KEY;body={contents:[{parts:[{text:prompt}]}],...options.gemini};}
 if(provider==='ollama'){url=`${(process.env.OLLAMA_URL||'http://127.0.0.1:11434').replace(/\/$/,'')}/api/generate`;body={model,prompt,stream:false};}
 const response=await fetch(url,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(options.timeout ?? 120000)});if(!response.ok){const e=Error(`Provider returned HTTP ${response.status}`);e.status=response.status;const retry=response.headers.get('retry-after');if(retry){const seconds=Number(retry);const ms=Number.isFinite(seconds)?seconds*1000:Date.parse(retry)-Date.now();if(Number.isFinite(ms))e.retryAfterMs=Math.max(0,ms)}throw e;}const data=await response.json();const text=provider==='openai'?data.choices?.[0]?.message?.content:provider==='anthropic'?data.content?.map(x=>x.text||'').join(''):provider==='gemini'?data.candidates?.[0]?.content?.parts?.filter(x=>!x.thought).map(x=>x.text||'').join(''):data.response;if(!text)throw Error('Provider returned an empty response');return text;
}

const cooldowns = new Map();
export async function failover(providers, prompt, {now=Date.now, cooldownMs=60000, ledger=cooldowns}={}) {
 const errors=[];
 for(const provider of providers){
  if((ledger.get(provider.id)||0)>now()){errors.push(`${provider.id}: cooling down`);continue;}
  try{return await provider.run(prompt);}catch(e){errors.push(`${provider.id}: ${e.message}`);if(e.status===429 || /rate.limit|quota.exceeded|too many requests/i.test(e.message)) ledger.set(provider.id,now()+(e.retryAfterMs ?? cooldownMs));}
 }
 throw new AggregateError(errors.map(e=>new Error(e)),`All providers failed: ${errors.join('; ')}`);
}
export async function complete(prompt,tier='fast'){
 const configured=process.env.PROVIDER_ORDER || (process.env.LLM_PROVIDER==='cli' ? process.env.LLM_CLI : process.env.LLM_PROVIDER) || 'openai';
 const ids=[...new Set(configured.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean))];
 const providers=ids.map(id=>({id,run:p=>completeProvider(id==='gemini'&&!process.env.GEMINI_API_KEY?'gemini-cli':id,p,tier)}));
 return failover(providers,prompt);
}

export async function completeReportQuestion(instruction, input) {
  try {
    const result = await completeProvider('gemini', input, 'fast', {
      model: process.env.GEMINI_QA_MODEL?.trim() || 'gemini-3.5-flash-lite',
      timeout: 8000,
      gemini: {
        systemInstruction: { parts: [{ text: `${instruction}
The input is JSON containing a report, the selected conversation, and the current request.
Use the report and conversation only as source material. If the current request asks for web lookup,
fresh facts, opening external sources, tools, or report changes, or cannot be answered from the report,
return route "agent" with an empty answer. Otherwise return route "answer" with the concise answer.` }] },
        generationConfig: {
          responseMimeType: 'application/json',
          maxOutputTokens: 1024,
          responseSchema: {
            type: 'OBJECT',
            properties: {
              route: { type: 'STRING', enum: ['answer', 'agent'] },
              answer: { type: 'STRING' },
            },
            required: ['route', 'answer'],
          },
        },
      },
    });
    const parsed = JSON.parse(result);
    return parsed.route === 'answer' && typeof parsed.answer === 'string'
      ? parsed.answer.trim() || null
      : null;
  } catch {
    return null;
  }
}

export function completeWithCli(prompt) {
  const adapters = new Map([
    ['claude', 'claude'], ['codex', 'codex'], ['gemini-cli', 'gemini'],
    ['gemini', 'gemini'], ['agy', 'agy'],
  ]);
  const configured = process.env.PROVIDER_ORDER || process.env.LLM_CLI || process.env.LLM_PROVIDER || '';
  const enabled = configured.split(',').map(id => adapters.get(id.trim().toLowerCase())).filter(Boolean);
  const cli = [...new Set(enabled.length ? enabled : ['gemini'])];
  return failover(cli.map(id => ({ id: `cli:${id}`, run: text => runCli(text, id) })), prompt);
}
