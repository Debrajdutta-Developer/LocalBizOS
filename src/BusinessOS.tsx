import { useEffect, useState } from 'react'
import { Bot, Building2, Command, ShieldCheck, Sparkles, WandSparkles } from 'lucide-react'
import { BusinessOSV7 } from './BusinessOSV7'
import { V8AdvancedTools } from './V8AdvancedTools'
import { LocalBizAI } from './LocalBizAI'
import { Luxury3DScene } from './Luxury3DScene'
import { SecurityCenter } from './SecurityCenter'
import { TenantPortal } from './TenantPortal'

export function BusinessOS(){
  const [advanced,setAdvanced]=useState(false)
  const [ai,setAi]=useState(false)
  const [security,setSecurity]=useState(false)
  const [portals,setPortals]=useState(false)
  useEffect(()=>{const onKey=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setAi(v=>!v)}if(e.key==='Escape'){setAi(false);setSecurity(false);setPortals(false)}};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey)},[])
  if(advanced)return <V8AdvancedTools onBack={()=>setAdvanced(false)}/>
  if(portals)return <div className="min-h-screen bg-[#050608] py-8"><button onClick={()=>setPortals(false)} className="mx-4 mb-3 rounded-xl border border-white/10 px-4 py-2 text-xs text-white sm:mx-6">← Business OS</button><TenantPortal/></div>
  return <div className="luxury-shell relative min-h-screen overflow-x-hidden">
    <Luxury3DScene/>
    <div className="relative z-10"><BusinessOSV7/></div>
    {ai&&<LocalBizAI onClose={()=>setAi(false)}/>} 
    {security&&<SecurityCenter onClose={()=>setSecurity(false)}/>} 
    <div className="fixed bottom-5 right-4 z-[80] flex flex-col items-end gap-2 sm:right-6">
      <div className="mb-1 hidden items-center gap-2 rounded-full border border-white/10 bg-black/60 px-3 py-2 text-[11px] font-medium text-slate-300 shadow-2xl backdrop-blur-xl sm:flex"><Bot className="h-3.5 w-3.5 text-amber-300"/><span>Private LocalBiz intelligence</span><span className="h-1.5 w-1.5 rounded-full bg-emerald-400"/><span className="ml-1 flex items-center gap-1 rounded-md bg-white/[.06] px-1.5 py-0.5 text-[9px] text-slate-500"><Command className="h-2.5 w-2.5"/>K</span></div>
      <button onClick={()=>setPortals(true)} className="luxury-fab hidden items-center gap-2 rounded-2xl border border-amber-300/20 bg-[#17140d]/90 px-4 py-3 text-sm font-semibold text-amber-100 shadow-2xl sm:inline-flex"><Building2 className="h-4 w-4 text-amber-300"/>Business Portals</button>
      <button onClick={()=>setSecurity(true)} className="luxury-fab hidden items-center gap-2 rounded-2xl border border-emerald-300/20 bg-[#0d1714]/90 px-4 py-3 text-sm font-semibold text-emerald-100 shadow-2xl sm:inline-flex"><ShieldCheck className="h-4 w-4 text-emerald-300"/>Security Center</button>
      <button onClick={()=>setAi(true)} className="luxury-fab inline-flex items-center gap-2 rounded-2xl bg-gradient-to-br from-[#efd183] to-[#a87b2c] px-5 py-3 text-sm font-bold text-[#171106] shadow-2xl shadow-amber-900/25"><WandSparkles className="h-4 w-4"/>Ask LocalBiz AI</button>
      <button onClick={()=>setAdvanced(true)} className="luxury-fab hidden items-center gap-2 rounded-2xl bg-[#12151b]/90 px-4 py-3 text-sm font-semibold text-white shadow-2xl sm:inline-flex"><Sparkles className="h-4 w-4 text-amber-300"/>Advanced Tools</button>
    </div>
    <div className="fixed bottom-4 left-1/2 z-[79] flex -translate-x-1/2 items-center gap-1 rounded-[22px] border border-white/10 bg-[#0b0d11]/90 p-1.5 shadow-[0_18px_55px_rgba(0,0,0,.5)] backdrop-blur-2xl sm:hidden"><button onClick={()=>setAi(true)} className="flex min-w-[92px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-br from-[#ead080] to-[#b88937] px-3 py-3 text-xs font-bold text-[#171106]"><WandSparkles className="h-4 w-4"/>AI</button><button onClick={()=>setPortals(true)} className="grid h-10 w-10 place-items-center rounded-2xl text-amber-300"><Building2 className="h-4 w-4"/></button><button onClick={()=>setSecurity(true)} className="grid h-10 w-10 place-items-center rounded-2xl text-emerald-300"><ShieldCheck className="h-4 w-4"/></button><button onClick={()=>setAdvanced(true)} className="grid h-10 w-10 place-items-center rounded-2xl text-slate-300"><Sparkles className="h-4 w-4"/></button></div>
  </div>
}
