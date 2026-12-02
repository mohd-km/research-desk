import {readFile,writeFile,chmod} from 'node:fs/promises';
import {createInterface} from 'node:readline/promises';
import {stdin,stdout} from 'node:process';
let old='';try{old=await readFile('.env','utf8')}catch(e){if(e.code!=='ENOENT')throw e}
if(process.argv.includes('--check')){console.log(old?'Configuration file is present.':'Configuration file is not configured.');console.log('Set PROVIDER_ORDER to choose the fallback order. Optional remote workers use NODES_CONFIG and WORKER_TOKEN.');process.exit(0)}
if(!stdin.isTTY){console.error('Interactive terminal required. Use --check to inspect setup.');process.exit(1)}
const rl=createInterface({input:stdin,output:stdout});
try{const current=old.match(/^PROVIDER_ORDER=(.*)$/m)?.[1]||'claude,codex,gemini,openai,ollama';const order=(await rl.question(`Provider order [${current}]: `)).trim()||current;if(!/^[a-z0-9,-]+$/i.test(order))throw Error('Use comma-separated provider names');const line=`PROVIDER_ORDER=${order}`;old=/^PROVIDER_ORDER=.*$/m.test(old)?old.replace(/^PROVIDER_ORDER=.*$/m,line):`${old.trimEnd()}\n${line}\n`;await writeFile('.env',old.trimStart(),{mode:0o600});await chmod('.env',0o600);console.log('Saved .env. Add API keys and optional worker settings there. See README for the cloud worker setup.')}finally{rl.close()}
