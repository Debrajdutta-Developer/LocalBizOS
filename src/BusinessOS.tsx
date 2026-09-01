import { useEffect,useState } from 'react'
import { BusinessWorkspace } from './BusinessWorkspace'
import { LocalBizAI } from './LocalBizAI'
import { SecurityCenter } from './SecurityCenter'
import { StorefrontStudio } from './StorefrontStudio'
import { TenantPortal } from './TenantPortal'
import { PasskeySetup } from './PasskeySetup'
import { PlatformBusinessControls } from './PlatformBusinessControls'

export function BusinessOS(){
 const[ai,setAi]=useState(false),[security,setSecurity]=useState(false),[portals,setPortals]=useState(false),[website,setWebsite]=useState(false)
 useEffect(()=>{const onKey=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setAi(v=>!v)}if(e.key==='Escape'){setAi(false);setSecurity(false)}};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey)},[])
 if(portals)return <div className="portal-light min-h-screen bg-[#fbfbfc] py-6 text-zinc-950"><button onClick={()=>setPortals(false)} className="mx-4 mb-3 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-700 shadow-sm sm:mx-6">← Workspace</button><TenantPortal/><PlatformBusinessControls/><PasskeySetup/></div>
 if(website)return <StorefrontStudio onBack={()=>setWebsite(false)}/>
 return <div className="relative min-h-screen bg-[#fbfbfc] text-zinc-950">
   <BusinessWorkspace openPortals={()=>setPortals(true)} openAI={()=>setAi(true)} openWebsite={()=>setWebsite(true)}/>
   {ai&&<LocalBizAI onClose={()=>setAi(false)}/>} 
   {security&&<SecurityCenter onClose={()=>setSecurity(false)}/>} 
   <PasskeySetup/>
   <button onClick={()=>setSecurity(true)} className="fixed bottom-4 right-4 z-[70] rounded-xl border border-zinc-200 bg-white/95 px-3 py-2 text-[11px] font-semibold text-zinc-600 shadow-[0_10px_35px_rgba(15,23,42,.12)] backdrop-blur-xl">Security</button>
 </div>
}
