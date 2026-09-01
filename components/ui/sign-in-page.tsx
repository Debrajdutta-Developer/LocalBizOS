import { FormEvent, useEffect, useState } from 'react'
import { startAuthentication } from '@simplewebauthn/browser'
import { Fingerprint, KeyRound, Loader2, LockKeyhole, ShieldCheck } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'

async function api(path:string,options:RequestInit={}){
  const r=await fetch(path,{credentials:'same-origin',cache:'no-store',...options,headers:{'content-type':'application/json',...(options.headers||{})}})
  const d=await r.json().catch(()=>({}))
  if(!r.ok)throw new Error(d.error||'Request failed')
  return d
}

export async function hasSecureSession():Promise<boolean>{
  try{
    const r=await fetch('/api/admin/security/status',{credentials:'same-origin',cache:'no-store'})
    if(!r.ok)return false
    const d=await r.json()
    return Boolean(d.authenticated)
  }catch{return false}
}

export function LoginPage(){
  const navigate=useNavigate(),[search]=useSearchParams()
  const[username,setUsername]=useState('admin')
  const[password,setPassword]=useState('')
  const[busy,setBusy]=useState(false)
  const[passkeyBusy,setPasskeyBusy]=useState(false)
  const[googleBusy,setGoogleBusy]=useState(false)
  const[googleConfigured,setGoogleConfigured]=useState(false)
  const[checking,setChecking]=useState(true)
  const[error,setError]=useState('')

  useEffect(()=>{
    const authError=search.get('authError')
    if(authError)setError(authError==='google_account_not_linked'?'That Google account is not linked to this LocalBizOS user.':authError==='google_consent_cancelled'?'Google sign-in was cancelled.':'Google sign-in could not be completed.')
    void fetch('/api/auth/google/status',{credentials:'same-origin',cache:'no-store'}).then(r=>r.json()).then(d=>setGoogleConfigured(Boolean(d.configured))).catch(()=>{})
    void hasSecureSession().then((ok:boolean)=>{if(ok)navigate('/dashboard',{replace:true});else setChecking(false)})
  },[navigate,search])

  async function passwordLogin(e:FormEvent){
    e.preventDefault();if(busy)return;setBusy(true);setError('')
    try{
      const d=await api('/api/admin/login',{method:'POST',body:JSON.stringify({username,password})})
      if(!d.token)throw new Error('Invalid login response')
      await api('/api/admin/security/session',{method:'POST',headers:{authorization:`Bearer ${d.token}`}})
      sessionStorage.removeItem('localbiz-admin-token-v3')
      navigate('/dashboard',{replace:true})
    }catch(e){setError(e instanceof Error?e.message:'Login failed')}finally{setBusy(false)}
  }

  async function passkeyLogin(){
    if(passkeyBusy)return;setPasskeyBusy(true);setError('')
    try{
      if(!username.trim())throw new Error('Enter your username first')
      const begin=await api('/api/auth/passkey/login/options',{method:'POST',body:JSON.stringify({username})})
      const response=await startAuthentication({optionsJSON:begin.options})
      const done=await api('/api/auth/passkey/login/verify',{method:'POST',body:JSON.stringify({username,challengeId:begin.challengeId,response})})
      if(!done.verified)throw new Error('Passkey verification failed')
      sessionStorage.removeItem('localbiz-admin-token-v3')
      navigate('/dashboard',{replace:true})
    }catch(e){setError(e instanceof Error?e.message:'Passkey login failed')}finally{setPasskeyBusy(false)}
  }

  async function googleLogin(){
    if(googleBusy||!googleConfigured)return;setGoogleBusy(true);setError('')
    try{const d=await api('/api/auth/google/start?mode=login&format=json');if(!d.url)throw new Error('Google sign-in unavailable');window.location.assign(d.url)}
    catch(e){setError(e instanceof Error?e.message:'Google sign-in failed');setGoogleBusy(false)}
  }

  if(checking)return <div className="grid min-h-screen place-items-center bg-[#050608] text-white"><Loader2 className="h-6 w-6 animate-spin text-amber-300"/></div>

  return <main className="grid min-h-screen place-items-center bg-[#050608] px-4 text-white">
    <section className="w-full max-w-md rounded-[30px] border border-white/10 bg-white/[.04] p-7 shadow-2xl backdrop-blur-xl">
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-300/10 text-amber-300"><LockKeyhole className="h-5 w-5"/></div>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">Secure sign in</h1>
      <p className="mt-2 text-sm text-slate-400">HttpOnly sessions, passkeys and linked Google identity.</p>
      <form onSubmit={passwordLogin} className="mt-7 space-y-4">
        <input aria-label="Username" autoComplete="username webauthn" value={username} onChange={e=>setUsername(e.target.value)} className="w-full rounded-2xl border border-white/10 bg-white/[.05] px-4 py-3 outline-none" placeholder="Username"/>
        <input aria-label="Password" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} className="w-full rounded-2xl border border-white/10 bg-white/[.05] px-4 py-3 outline-none" placeholder="Password"/>
        {error&&<div className="rounded-2xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">{error}</div>}
        <button disabled={busy||!username||!password} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-300 px-4 py-3 font-bold text-black disabled:opacity-50">{busy?<Loader2 className="h-4 w-4 animate-spin"/>:<KeyRound className="h-4 w-4"/>}{busy?'Securing session…':'Sign in securely'}</button>
      </form>
      <button type="button" disabled={passkeyBusy||!username} onClick={()=>void passkeyLogin()} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[.05] px-4 py-3 text-sm font-semibold disabled:opacity-40">{passkeyBusy?<Loader2 className="h-4 w-4 animate-spin"/>:<Fingerprint className="h-4 w-4 text-emerald-300"/>}{passkeyBusy?'Checking device…':'Sign in with passkey'}</button>
      {googleConfigured&&<button type="button" disabled={googleBusy} onClick={()=>void googleLogin()} className="mt-3 flex w-full items-center justify-center gap-3 rounded-2xl border border-white/10 bg-white px-4 py-3 text-sm font-semibold text-slate-900 disabled:opacity-50"><span className="grid h-5 w-5 place-items-center rounded-full border border-slate-200 text-xs font-black">G</span>{googleBusy?'Opening Google…':'Continue with Google'}</button>}
      <div className="mt-5 flex items-center gap-2 text-xs text-slate-500"><ShieldCheck className="h-4 w-4"/>Google login only works after the owner securely links an account.</div>
    </section>
  </main>
}
