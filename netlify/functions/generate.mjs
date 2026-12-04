import {createHash} from 'node:crypto';
import {getStore} from '@netlify/blobs';
import {json,verifyTurnstile,clientIp} from './_shared.mjs';
import {validate,aiAdvice,createDocument} from './_builder.mjs';
const ipLimit=Math.max(1,Math.min(30,Number(process.env.DAILY_PER_IP_LIMIT)||3)),globalLimit=Math.max(1,Math.min(10000,Number(process.env.DAILY_GLOBAL_LIMIT)||200));
export default async request=>{
 if(request.method!=='POST')return json({error:'Method not allowed'},405);
 try{
 const reader=request.body?.getReader();if(!reader)return json({error:'Enter valid form data.'},400);let size=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>48000){await reader.cancel();return json({error:'Form is too large. Shorten your notes.'},413);}chunks.push(value);}let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return json({error:'Enter valid form data.'},400);}let input;try{input=validate(body);}catch(e){return json({error:e.message},400);}
 if(!await verifyTurnstile(body.turnstileToken,request))return json({error:'Please complete the security check and try again.'},403);
 const store=getStore('exit-roadmap-generation-limits'),today=new Date().toISOString().slice(0,10),hash=createHash('sha256').update(clientIp(request)).digest('hex'),keys=[`ip-${today}-${hash}`,`global-${today}`];const counts=await Promise.all(keys.map(k=>store.get(k,{type:'json'})));if((counts[0]?.count||0)>=ipLimit||(counts[1]?.count||0)>=globalLimit)return json({error:'Daily generation limit reached. Try again tomorrow.'},429);
 await Promise.all(keys.map((k,i)=>store.setJSON(k,{count:(counts[i]?.count||0)+1})));
 const file=createDocument(input,await aiAdvice(input)),safe=input.company.replace(/[^a-z0-9-_ ]/gi,'').trim().replace(/\s+/g,'-').slice(0,45)||'Business';return new Response(new Uint8Array(file),{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','Content-Disposition':`attachment; filename="Cash-Out-Exit-Roadmap-${safe}.docx"`,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 }catch(e){console.error('Roadmap generation failed:',e.name);return json({error:'Unable to generate your roadmap. Please try again or contact support.'},502);}
};
