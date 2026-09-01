const clean=(v,n=500)=>String(v??'').trim().slice(0,n)

export function emailConfigured(){return Boolean(clean(process.env.RESEND_API_KEY,500)&&clean(process.env.EMAIL_FROM,320))}

export async function sendOwnerActivationEmail({to,ownerName,businessName,username,activationUrl}){
 const apiKey=clean(process.env.RESEND_API_KEY,500),from=clean(process.env.EMAIL_FROM,320)
 if(!apiKey||!from)return {sent:false,error:'email_provider_not_configured'}
 const subject=`Your LocalBizOS business is approved — ${businessName}`
 const safeName=clean(ownerName,120)||'Business owner'
 const safeBusiness=clean(businessName,180)||'your business'
 const safeUser=clean(username,120)
 const safeUrl=clean(activationUrl,1000)
 const text=[
  `Hello ${safeName},`,
  '',
  `${safeBusiness} has been approved on LocalBizOS.`,
  `Login username: ${safeUser}`,
  '',
  'For security, LocalBizOS does not email a reusable password.',
  'Use this one-time setup link to activate the owner account:',
  safeUrl,
  '',
  'After activation, open Security / Passkeys and create a passkey for future sign-ins.',
  'The activation link expires automatically and can only be used by the verified owner identity.'
 ].join('\n')
 const html=`<div style="font-family:Inter,Arial,sans-serif;max-width:620px;margin:auto;color:#111827"><h2 style="margin-bottom:8px">Business approved</h2><p>Hello ${escapeHtml(safeName)},</p><p><strong>${escapeHtml(safeBusiness)}</strong> has been approved on LocalBizOS.</p><p style="background:#f5f3ff;border:1px solid #ddd6fe;border-radius:12px;padding:14px"><small>Login username</small><br><strong>${escapeHtml(safeUser)}</strong></p><p>For security, no reusable password is sent by email. Use the one-time setup link below:</p><p><a href="${escapeAttr(safeUrl)}" style="display:inline-block;background:#111827;color:#fff;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:700">Activate owner account</a></p><p style="font-size:13px;color:#6b7280">After activation, create a passkey from your owner portal. This link expires automatically and only works for the verified owner identity.</p></div>`
 const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{authorization:`Bearer ${apiKey}`,'content-type':'application/json'},body:JSON.stringify({from,to:[clean(to,320)],subject,text,html})})
 const data=await r.json().catch(()=>({}))
 if(!r.ok)return {sent:false,error:'email_delivery_failed',providerStatus:r.status,providerMessage:clean(data?.message||data?.error,240)}
 return {sent:true,id:clean(data?.id,160)}
}

function escapeHtml(v){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]))}
function escapeAttr(v){return escapeHtml(v)}
