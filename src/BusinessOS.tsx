import { useEffect,useState } from 'react'
import { BusinessWorkspace } from './BusinessWorkspace'
import { LocalBizAI } from './LocalBizAI'
import { SecurityCenter } from './SecurityCenter'
import { StorefrontStudio } from './StorefrontStudio'
import { TenantPortal } from './TenantPortal'

export function BusinessOS(){
 const[ai,setAi]=useState(false),[security,setSecurity]=useState(false),[portals,setPortals]=useState(false),[website,setWebsite]=useState(false)
 useEffect(()=>{const onKey=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setAi(v=>!v)}if(e.key==='Escape'){setAi(false);setSecurity(false)}};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey)},[])
 if(portals)return <div className="min-h-screen bg-[#07090d] py-6"><button onClick={()=>setPortals(false)} className="mx-4 mb-3 rounded-xl border border-white/10 px-4 py-2 text-xs text-white sm:mx-6">← Workspace</button><TenantPortal/></div>
 if(website)return <StorefrontStudio onBack={()=>setWebsite(false)}/>
 return <div className="relative min-h-screen bg-[#07090d]">
   <BusinessWorkspace openPortals={()=>setPortals(true)} openAI={()=>setAi(true)} openWebsite={()=>setWebsite(true)}/>
   {ai&&<LocalBizAI onClose={()=>setAi(false)}/>} 
   {security&&<SecurityCenter onClose={()=>setSecurity(false)}/>} 
   <button onClick={()=>setSecurity(true)} className="fixed bottom-4 right-4 z-[70] rounded-xl border border-white/10 bg-[#0d1118]/95 px-3 py-2 text-[11px] text-slate-400 shadow-xl backdrop-blur-xl">Security</button>
 </div>
}
