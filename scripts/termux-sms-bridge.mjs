import { execFileSync } from 'node:child_process'

const BASE=(process.env.LOCALBIZ_URL||'https://localbizos.onrender.com').replace(/\/$/,'')
const TOKEN=process.env.SMS_BRIDGE_TOKEN||''
const POLL_MS=Math.max(5000,Number(process.env.SMS_BRIDGE_POLL_MS||10000))
if(!TOKEN){console.error('Missing SMS_BRIDGE_TOKEN');process.exit(1)}
const seen=new Set()
async function post(path,data){const r=await fetch(BASE+path,{method:'POST',headers:{'content-type':'application/json','x-sms-bridge-token':TOKEN},body:JSON.stringify(data)});if(!r.ok)throw new Error(`${path} ${r.status}`);return r.json()}
async function get(path){const r=await fetch(BASE+path,{headers:{'x-sms-bridge-token':TOKEN}});if(!r.ok)throw new Error(`${path} ${r.status}`);return r.json()}
function inbox(){const raw=execFileSync('termux-sms-list',['-l','20','-t','inbox'],{encoding:'utf8'});const rows=JSON.parse(raw);return rows.filter(x=>x&&x.number&&x.body).reverse()}
function keyOf(m){return String(m._id??`${m.number}:${m.received}:${m.body}`)}
function send(number,text){execFileSync('termux-sms-send',['-n',String(number),String(text)],{stdio:'inherit'})}
function remember(k){seen.add(k);if(seen.size>500){const first=seen.values().next().value;seen.delete(first)}}
for(const m of inbox())remember(keyOf(m))
console.log(`LocalBizOS Termux SMS bridge -> ${BASE}`)
console.log('Existing inbox messages were ignored. Waiting for new SMS...')
async function cycle(){for(const m of inbox()){const key=keyOf(m);if(seen.has(key))continue;remember(key);await post('/api/sms/bridge/inbound',{id:`termux-${key}`,from:m.number,message:m.body})}const out=await get('/api/sms/bridge/outbox');for(const m of out){let status='SENT';try{send(m.phone,m.body)}catch(e){status='FAILED';console.error('SMS send failed:',e.message)}await post('/api/sms/bridge/ack',{id:m.id,status})}}
for(;;){try{await cycle()}catch(e){console.error(new Date().toISOString(),e.message)}await new Promise(r=>setTimeout(r,POLL_MS))}
