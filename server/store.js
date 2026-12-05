import { promises as fs } from 'node:fs'; import path from 'node:path';
export class Store{constructor(dir){this.dir=dir;this.queues=new Map()} async init(){await fs.mkdir(this.dir,{recursive:true})} file(id){if(!/^[a-f0-9-]{36}$/.test(id))throw Error('Invalid report id');return path.join(this.dir,id+'.json')} async list(){await this.init();const names=await fs.readdir(this.dir);const rows=await Promise.all(names.filter(n=>n.endsWith('.json')).map(async n=>JSON.parse(await fs.readFile(path.join(this.dir,n),'utf8'))));return rows.sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.updatedAt-a.updatedAt)} async get(id){return JSON.parse(await fs.readFile(this.file(id),'utf8'))} async save(report){await this.init();const file=this.file(report.id),tmp=file+'.'+crypto.randomUUID()+'.tmp';await fs.writeFile(tmp,JSON.stringify(report,null,2));await fs.rename(tmp,file);return report}
  async mutate(id, update) {
    const previous = this.queues.get(id) ?? Promise.resolve();
    const operation = previous.catch(() => {}).then(async () => update(await this.get(id)));
    this.queues.set(id, operation);
    try {
      return await operation;
    } finally {
      if (this.queues.get(id) === operation) this.queues.delete(id);
    }
  }

  async remove(id){await fs.unlink(this.file(id))}}
