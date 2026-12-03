import type {Database} from '../types';
export type Busy={start:string;end:string};
export function suggestSlots(db:Database,owner:string,from:string,busy:Busy[]=[],now=Date.now()){
 const result:Busy[]=[];const rules=db.availability_rules.filter(r=>r.active&&r.responsible_id===owner);
 const unavailable=[...busy,...db.schedule_blocks.filter(b=>!b.responsible_id||b.responsible_id===owner).map(b=>({start:b.start_at,end:b.end_at})),...db.appointments.filter(a=>a.responsible_id===owner&&a.status!=='Cancelado').map(a=>({start:a.start_at,end:a.end_at}))];
 for(let day=0;day<30&&result.length<2;day++){const date=new Date(`${from}T12:00:00Z`);date.setUTCDate(date.getUTCDate()+day);const key=date.toISOString().slice(0,10);
 for(const rule of rules.filter(r=>Number(r.weekday)===date.getUTCDay()).sort((a,b)=>a.start_time.localeCompare(b.start_time))){const start=Date.parse(`${key}T${rule.start_time}:00-03:00`),end=Date.parse(`${key}T${rule.end_time}:00-03:00`),duration=Number(rule.duration_minutes)*60000,buffer=Number(rule.buffer_minutes)*60000;if(duration<=0||!Number.isFinite(duration))continue;
 for(let t=start;t+duration<=end&&result.length<2;t+=duration+buffer){if(t<=now||unavailable.some(b=>Date.parse(b.start)<t+duration+buffer&&Date.parse(b.end)>t-buffer)||result.some(b=>Date.parse(b.start)===t))continue;result.push({start:new Date(t).toISOString(),end:new Date(t+duration).toISOString()});}}
 }return result;
}
