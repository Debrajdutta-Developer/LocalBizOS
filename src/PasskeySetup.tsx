import { useEffect,useState } from 'react'
import { startRegistration } from '@simplewebauthn/browser'
import { Fingerprint,Loader2,ShieldCheck,X } from 'lucide-react'

async function api(path:string,options:RequestInit={}){const r=await fetch(path,{credentials:'same-origin',cache:'no-store',...options,headers:{'content-type':'application/json',...(options.headers||{})}});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Request failed');return d}

export function PasskeySetup(){
 const[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[registered,setRegistered]=useState(0),[configured,setConfigured]=useState(false),[message,setMessage]=useState('')
 async function refresh(){try{const s=await api('/api/auth/passkey/status');setConfigured(Boolean(s.configured));setRegistered(Number(s.registered||0))}catch{setConfigured(false)}}
 useEffect(()=>{void refresh()},[])
 async function createPasskey(){setBusy(true);setMessage('');try{
  const d=await api('/api/auth/passkey/register/options',{method:'POST',body:'{}'})
  const response=await startRegistration({optionsJSON:d.options})
  const verified=await api('/api/auth/passkey/register/verify',{method:'POST',body:JSON.stringify({challengeId:d.challengeId,response})})
  if(!verified.verified)throw new Error('passkey_verification_failed')
  setMessage('Passkey created successfully ✓ You can use it for future sign-ins.');await refresh()
 }catch(e:any){const m=String(e?.message||'Passkey setup failed');setMessage(m==='passkey_enrollment_requires_active_approved_owner'?'Activate an approved owner account before creating a passkey.':m==='passkeys_not_configured'?'Passkeys are not configured for this domain yet.':m)}finally{setBusy(false)}}
 if(!configured)return null
 return <><button onClick={()=>setOpen(true)} className="fixed bottom-4 right-[94px] z-[70] inline-flex items-center gap-2 rounded-xl border border-violet-200 bg-white/95 px-3 py-2 text-[11px] font-semibold text-violet-700 shadow-[0_10px_35px_rgba(15,23,42,.10)] backdrop-blur-xl"><Fingerprint className="h-3.5 w-3.5"/>{registered?`${registered} Passkey${registered>1?'s':''}`:'Create passkey'}</button>{open&&<div className="fixed inset-0 z-[90] grid place-items-center bg-zinc-950/20 p-4 backdrop-blur-sm"><div className="w-full max-w-md rounded-[28px] border border-zinc-200 bg-white p-6 text-zinc-950 shadow-[0_30px_100px_rgba(15,23,42,.18)]"><div className="flex items-start gap-3"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-violet-50 text-violet-700"><Fingerprint className="h-5 w-5"/></span><div className="min-w-0 flex-1"><p className="text-xs font-bold uppercase tracking-[.15em] text-violet-600">Passwordless security</p><h2 className="mt-1 text-xl font-semibold tracking-tight">Create a passkey</h2></div><button onClick={()=>setOpen(false)} className="rounded-xl border border-zinc-200 p-2 text-zinc-500"><X className="h-4 w-4"/></button></div><p className="mt-4 text-sm leading-6 text-zinc-500">Use your phone screen lock, fingerprint, face unlock, or supported password manager. LocalBizOS stores the public credential only — not your biometric data.</p><div className="mt-4 rounded-2xl bg-zinc-50 p-4"><div className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-emerald-600"/>Registered passkeys: {registered}</div></div>{message&&<div className="mt-4 rounded-2xl border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-700">{message}</div>}<button disabled={busy} onClick={()=>void createPasskey()} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-950 px-4 py-3.5 text-sm font-bold text-white disabled:opacity-50">{busy?<Loader2 className="h-4 w-4 animate-spin"/>:<Fingerprint className="h-4 w-4"/>}Create passkey on this device</button></div></div>}</>
}
