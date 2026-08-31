import { useState } from 'react'
import { Bot, Sparkles, WandSparkles } from 'lucide-react'
import { BusinessOSV7 } from './BusinessOSV7'
import { V8AdvancedTools } from './V8AdvancedTools'
import { LocalBizAI } from './LocalBizAI'

export function BusinessOS(){
  const [advanced,setAdvanced]=useState(false)
  const [ai,setAi]=useState(false)
  if(advanced)return <V8AdvancedTools onBack={()=>setAdvanced(false)}/>
  return <div className="luxury-shell min-h-screen">
    <BusinessOSV7/>
    {ai&&<LocalBizAI onClose={()=>setAi(false)}/>} 
    <div className="fixed bottom-5 right-4 z-[80] flex flex-col items-end gap-2 sm:right-6">
      <div className="mb-1 hidden items-center gap-2 rounded-full border border-white/10 bg-black/60 px-3 py-2 text-[11px] font-medium text-slate-300 shadow-2xl backdrop-blur-xl sm:flex"><Bot className="h-3.5 w-3.5 text-amber-300"/><span>Private LocalBiz intelligence</span><span className="h-1.5 w-1.5 rounded-full bg-emerald-400"/></div>
      <button onClick={()=>setAi(true)} className="luxury-fab inline-flex items-center gap-2 rounded-2xl bg-gradient-to-br from-[#efd183] to-[#a87b2c] px-5 py-3 text-sm font-bold text-[#171106] shadow-2xl shadow-amber-900/25"><WandSparkles className="h-4 w-4"/>Ask LocalBiz AI</button>
      <button onClick={()=>setAdvanced(true)} className="luxury-fab inline-flex items-center gap-2 rounded-2xl bg-[#12151b]/90 px-4 py-3 text-sm font-semibold text-white shadow-2xl"><Sparkles className="h-4 w-4 text-amber-300"/>Advanced Tools</button>
    </div>
  </div>
}
