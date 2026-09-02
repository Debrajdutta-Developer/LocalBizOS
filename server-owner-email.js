const clean=(v,n=500)=>String(v??'').trim().slice(0,n)

function gmailConfigured(){return Boolean(clean(process.env.GMAIL_CLIENT_ID,1000)&&clean(process.env.GMAIL_CLIENT_SECRET,2000)&&clean(process.env.GMAIL_REFRESH_TOKEN,3000))}
function resendConfigured(){return Boolean(clean(process.env.RESEND_API_KEY,500)&&clean(process.env.EMAIL_FROM,320))}
export function emailConfigured(){return gmailConfigured()||resendConfigured()}

function buildMail({to,ownerName,businessName,username,activationUrl}){
 const safeName=clean(ownerName,120)||'Business owner',safeBusiness=clean(businessName,180)||'your business',safeUser=clean(username,120),safeUrl=clean(activationUrl,1000)
 const subject=`Your LocalBizOS business is approved — ${safeBusiness}`
 const text=[`Hello ${safeName},`,'',`${safeBusiness} has been approved on LocalBizOS.`,`Login username: ${safeUser}`,'','For security, LocalBizOS does not email a reusable password.','Use this one-time setup link to activate the owner account:',safeUrl,'','After activation, open Security / Passkeys and create a passkey for future sign-ins.','The activation link expires automatically and can only be used by the verified owner identity.'].join('\n')
 const html=`<div style="font-family:Inter,Arial,sans-serif;max-width:620px;margin:auto;color:#111827"><h2>Business approved</h2><p>Hello ${escapeHtml(safeName)},</p><p><strong>${escapeHtml(safeBusiness)}</strong> has been approved on LocalBizOS.</p><p style="background:#f5f3ff;border:1px solid #ddd6fe;border-radius:12px;padding:14px"><small>Login username</small><br><strong>${escapeHtml(safeUser)}</strong></p><p>For security, no reusable password is sent by email. Use the one-time setup link below:</p><p><a href="${escapeAttr(safeUrl)}" style="display:inline-block;background:#111827;color:#fff;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:700">Activate owner account</a></p><p style="font-size:13px;color:#6b7280">After activation, create a passkey from your owner portal. This link expires automatically and only works for the verified owner identity.</p></div>`
 return {to:clean(to,320),subject,text,html}
}

async function gmailAccessToken(){
 const body=new URLSearchParams({client_id:clean(process.env.GMAIL_CLIENT_ID,1000),client_secret:clean(process.env.GMAIL_CLIENT_SECRET,2000),refresh_token:clean(process.env.GMAIL_REFRESH_TOKEN,3000),grant_type:'refresh_token'})
 const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body})
 const data=await r.json().catch(()=>({}))
 if(!r.ok||!data.access_token)throw new Error(`gmail_token_failed:${clean(data.error,100)}`)
 return data.access_token
}
function b64url(v){return Buffer.from(v,'utf8').toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
async function sendViaGmail(mail){
 const token=await gmailAccessToken(),from=clean(process.env.GMAIL_FROM,320)
 const headers=[`To: ${mail.to}`,from?`From: ${from}`:'',`Subject: ${mail.subject}`,'MIME-Version: 1.0','Content-Type: text/html; charset=UTF-8'].filter(Boolean)
 const raw=b64url(`${headers.join('\r\n')}\r\n\r\n${mail.html}`)
 const r=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify({raw})})
 const data=await r.json().catch(()=>({}))
 if(!r.ok)return {sent:false,error:'gmail_delivery_failed',providerStatus:r.status,providerMessage:clean(data?.error?.message||data?.error,240)}
 return {sent:true,provider:'gmail',id:clean(data.id,160)}
}
async function sendViaResend(mail){
 const apiKey=clean(process.env.RESEND_API_KEY,500),from=clean(process.env.EMAIL_FROM,320)
 const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{authorization:`Bearer ${apiKey}`,'content-type':'application/json'},body:JSON.stringify({from,to:[mail.to],subject:mail.subject,text:mail.text,html:mail.html})})
 const data=await r.json().catch(()=>({}))
 if(!r.ok)return {sent:false,error:'email_delivery_failed',providerStatus:r.status,providerMessage:clean(data?.message||data?.error,240)}
 return {sent:true,provider:'resend',id:clean(data?.id,160)}
}
export async function sendOwnerActivationEmail(input){
 const mail=buildMail(input)
 if(gmailConfigured()){
  try{const result=await sendViaGmail(mail);if(result.sent||!resendConfigured())return result}catch(error){if(!resendConfigured())return {sent:false,error:'gmail_delivery_failed',providerMessage:clean(error?.message,240)}}
 }
 if(resendConfigured())return sendViaResend(mail)
 return {sent:false,error:'email_provider_not_configured'}
}
function escapeHtml(v){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]))}
function escapeAttr(v){return escapeHtml(v)}
