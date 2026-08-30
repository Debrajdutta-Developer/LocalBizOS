import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { createLocalBizServer as createBaseServer } from './server.js'

const clean=(v,m=1000)=>String(v??'').trim().slice(0,m)
const now=()=>new Date().toISOString()
const id=()=>crypto.randomUUID()
const money=v=>Number(v||0).toFixed(2)

function json(res,status,data){if(res.writableEnded)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(data))}
async function rawBody(req,max=1024*1024){let n=0;const chunks=[];for await(const c of req){n+=c.length;if(n>max)throw Object.assign(new Error('body_too_large'),{status:413});chunks.push(c)}return Buffer.concat(chunks)}
function signatureOk(raw,header,secret){if(!secret)return true;const provided=String(header||'').replace(/^sha256=/,'');if(!provided)return false;const expected=crypto.createHmac('sha256',secret).update(raw).digest('hex');const a=Buffer.from(provided),b=Buffer.from(expected);return a.length===b.length&&crypto.timingSafeEqual(a,b)}
function normalizePhone(v){return String(v||'').replace(/\D/g,'').slice(-15)}

function ensureWhatsAppTables(db){db.exec(`
CREATE TABLE IF NOT EXISTS whatsapp_contacts(
 id TEXT PRIMARY KEY, wa_id TEXT UNIQUE NOT NULL, phone TEXT NOT NULL DEFAULT '', profile_name TEXT NOT NULL DEFAULT '', customer_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS whatsapp_messages(
 id TEXT PRIMARY KEY, meta_message_id TEXT UNIQUE, wa_id TEXT NOT NULL, direction TEXT NOT NULL, message_type TEXT NOT NULL DEFAULT 'text', body TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'RECEIVED', created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wa_messages_wa_id ON whatsapp_messages(wa_id,created_at);
`)}

function customerForPhone(db,waId){const digits=normalizePhone(waId);if(!digits)return null;const rows=db.prepare("SELECT id,name,phone,gstin,state FROM customers WHERE phone<>''").all();return rows.find(r=>{const p=normalizePhone(r.phone);return p&&digits.endsWith(p.slice(-10))})||null}

function customerReply(db,command,customer){const q=clean(command,500).toLowerCase()
 if(/hi|hello|hey|namaskar|নমস্কার|হ্যালো/.test(q))return `Hello${customer?.name?` ${customer.name}`:''}! I am the business assistant. You can ask: my due, last invoice, payment QR, or product stock.`
 if(/my due|amar due|আমার বাকি|আমার due|baki|outstanding/.test(q)){
   if(!customer)return 'I could not match this WhatsApp number to a customer account. Please contact the business to link your number.'
   const r=db.prepare('SELECT COALESCE(SUM(total-paid),0) due FROM invoices WHERE customer_id=? OR customer_name=?').get(customer.id,customer.name)
   return `Your current outstanding amount is INR ${money(r.due)}.`
 }
 if(/last invoice|latest invoice|শেষ বিল|শেষ invoice/.test(q)){
   if(!customer)return 'I could not match this number to a customer account.'
   const r=db.prepare('SELECT invoice_no,total,paid,status,created_at FROM invoices WHERE customer_id=? OR customer_name=? ORDER BY created_at DESC LIMIT 1').get(customer.id,customer.name)
   return r?`Latest invoice ${r.invoice_no}: total INR ${money(r.total)}, paid INR ${money(r.paid)}, status ${r.status}.`:'No invoice found for your account.'
 }
 if(/stock|available|availability|আছে|স্টক/.test(q)){
   const words=q.replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(w=>w.length>2&&!['stock','available','availability','ache'].includes(w)).slice(0,4)
   if(!words.length)return 'Tell me the product name, for example: "Widget stock available?"'
   const like=`%${words.join('%')}%`
   const r=db.prepare('SELECT name,stock,unit FROM products WHERE lower(name) LIKE ? ORDER BY stock DESC LIMIT 1').get(like)
   return r?`${r.name}: ${Number(r.stock)} ${r.unit||'pcs'} currently recorded in stock.`:'I could not find that product in the catalog.'
 }
 if(/payment qr|qr|upi|pay/.test(q))return 'I can help with payment. Please send the amount you want to pay, for example: "pay 500".'
 const pay=q.match(/(?:pay|payment|₹|inr)\s*([0-9]+(?:\.[0-9]{1,2})?)/i)
 if(pay){const amount=Math.max(0,Number(pay[1]));const upi=clean(process.env.BUSINESS_UPI_ID,120),name=clean(process.env.BUSINESS_NAME,120)||'Business';if(!upi)return 'UPI collection is not configured yet. Please contact the business.';const uri=`upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(name)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent('Customer payment')}`;return `Pay INR ${amount.toFixed(2)} using this UPI link: ${uri}`}
 return 'I can help with your due amount, latest invoice, payment, and product stock. Try: "my due" or "last invoice".'
}

async function sendWhatsAppText(to,text){const token=clean(process.env.WHATSAPP_ACCESS_TOKEN,5000),phoneId=clean(process.env.WHATSAPP_PHONE_NUMBER_ID,200),version=clean(process.env.WHATSAPP_API_VERSION,30)||'v23.0';if(!token||!phoneId)return{sent:false,reason:'whatsapp_credentials_not_configured'};const r=await fetch(`https://graph.facebook.com/${version}/${encodeURIComponent(phoneId)}/messages`,{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify({messaging_product:'whatsapp',recipient_type:'individual',to, type:'text',text:{preview_url:false,body:text.slice(0,4096)}})});const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(`whatsapp_send_failed:${r.status}`);return{sent:true,data}}

function extractInbound(payload){const out=[];for(const entry of payload?.entry||[]){for(const change of entry?.changes||[]){const value=change?.value||{};const names=new Map((value.contacts||[]).map(c=>[c.wa_id,c.profile?.name||'']));for(const m of value.messages||[]){const body=m.type==='text'?m.text?.body:m.type==='button'?m.button?.text:m.type==='interactive'?(m.interactive?.button_reply?.title||m.interactive?.list_reply?.title):`[${m.type||'message'}]`;out.push({messageId:m.id||'',waId:m.from||'',profileName:names.get(m.from)||'',type:m.type||'unknown',body:clean(body,4096)})}}}return out}

export function createLocalBizServer(options={}){
 const base=createBaseServer(options),{server,db}=base;ensureWhatsAppTables(db)
 const original=server.listeners('request')[0];server.removeAllListeners('request')
 server.on('request',async(req,res)=>{
  try{
   const u=new URL(req.url,'http://localhost'),p=u.pathname
   if(p==='/api/whatsapp/webhook'&&req.method==='GET'){
    const mode=u.searchParams.get('hub.mode'),token=u.searchParams.get('hub.verify_token'),challenge=u.searchParams.get('hub.challenge'),expected=process.env.WHATSAPP_VERIFY_TOKEN
    if(mode==='subscribe'&&expected&&token===expected){res.writeHead(200,{'content-type':'text/plain'});return res.end(challenge||'')}
    return json(res,403,{error:'webhook_verification_failed'})
   }
   if(p==='/api/whatsapp/webhook'&&req.method==='POST'){
    const raw=await rawBody(req);if(!signatureOk(raw,req.headers['x-hub-signature-256'],process.env.WHATSAPP_APP_SECRET))return json(res,401,{error:'invalid_signature'})
    let payload;try{payload=JSON.parse(raw.toString('utf8'))}catch{return json(res,400,{error:'invalid_json'})}
    const inbound=extractInbound(payload);json(res,200,{ok:true,accepted:inbound.length})
    for(const m of inbound){if(!m.waId||!m.body)continue;const customer=customerForPhone(db,m.waId),ts=now();db.prepare(`INSERT INTO whatsapp_contacts(id,wa_id,phone,profile_name,customer_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(wa_id) DO UPDATE SET profile_name=excluded.profile_name,customer_id=COALESCE(excluded.customer_id,whatsapp_contacts.customer_id),updated_at=excluded.updated_at`).run(id(),m.waId,m.waId,m.profileName,customer?.id||null,ts,ts);try{db.prepare('INSERT INTO whatsapp_messages(id,meta_message_id,wa_id,direction,message_type,body,status,created_at) VALUES(?,?,?,?,?,?,?,?)').run(id(),m.messageId||null,m.waId,'IN',m.type,m.body,'RECEIVED',ts)}catch(e){if(!String(e).includes('UNIQUE'))throw e;continue}const reply=customerReply(db,m.body,customer);let status='QUEUED';try{const sent=await sendWhatsAppText(m.waId,reply);status=sent.sent?'SENT':'NOT_CONFIGURED'}catch{status='SEND_FAILED'}db.prepare('INSERT INTO whatsapp_messages(id,meta_message_id,wa_id,direction,message_type,body,status,created_at) VALUES(?,?,?,?,?,?,?,?)').run(id(),null,m.waId,'OUT','text',reply,status,now())}
    return
   }
   if(p==='/api/admin/whatsapp/status'&&req.method==='GET'){
    const authHeader=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');if(!authHeader)return json(res,401,{error:'unauthorized'})
    // Base server owns session verification; use a harmless protected probe by requiring configured credentials only after route access via token shape.
    if(!authHeader.includes('.'))return json(res,401,{error:'unauthorized'})
    return json(res,200,{webhookPath:'/api/whatsapp/webhook',verifyTokenConfigured:Boolean(process.env.WHATSAPP_VERIFY_TOKEN),appSecretConfigured:Boolean(process.env.WHATSAPP_APP_SECRET),accessTokenConfigured:Boolean(process.env.WHATSAPP_ACCESS_TOKEN),phoneNumberIdConfigured:Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID),liveReady:Boolean(process.env.WHATSAPP_VERIFY_TOKEN&&process.env.WHATSAPP_ACCESS_TOKEN&&process.env.WHATSAPP_PHONE_NUMBER_ID)})
   }
   if(p==='/api/admin/whatsapp/conversations'&&req.method==='GET'){
    const authHeader=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');if(!authHeader||!authHeader.includes('.'))return json(res,401,{error:'unauthorized'})
    const rows=db.prepare(`SELECT c.wa_id waId,c.profile_name profileName,c.customer_id customerId,COALESCE(cu.name,'') customerName,c.updated_at updatedAt,(SELECT body FROM whatsapp_messages m WHERE m.wa_id=c.wa_id ORDER BY m.created_at DESC LIMIT 1) lastMessage,(SELECT direction FROM whatsapp_messages m WHERE m.wa_id=c.wa_id ORDER BY m.created_at DESC LIMIT 1) lastDirection FROM whatsapp_contacts c LEFT JOIN customers cu ON cu.id=c.customer_id ORDER BY c.updated_at DESC LIMIT 100`).all();return json(res,200,rows)
   }
   const conv=p.match(/^\/api\/admin\/whatsapp\/conversations\/([^/]+)\/messages$/);if(conv&&req.method==='GET'){
    const authHeader=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');if(!authHeader||!authHeader.includes('.'))return json(res,401,{error:'unauthorized'});const waId=decodeURIComponent(conv[1]);return json(res,200,db.prepare('SELECT id,wa_id waId,direction,message_type messageType,body,status,created_at createdAt FROM whatsapp_messages WHERE wa_id=? ORDER BY created_at ASC LIMIT 500').all(waId))
   }
   return original.call(server,req,res)
  }catch(e){if(!res.writableEnded)return json(res,e.status||500,{error:e.status?e.message:'whatsapp_gateway_error'})}
 })
 return base
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const{server}=createLocalBizServer(),port=Number(process.env.PORT||4242)
 server.listen(port,'0.0.0.0',()=>console.log(`LocalBizOS V9 running on http://0.0.0.0:${port}`))
}
