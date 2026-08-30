import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { BusinessOSV7 } from './BusinessOSV7'
import { V8AdvancedTools } from './V8AdvancedTools'

export function BusinessOS(){
  const [advanced,setAdvanced]=useState(false)
  if(advanced)return <V8AdvancedTools onBack={()=>setAdvanced(false)}/>
  return <div className="relative"><BusinessOSV7/><button onClick={()=>setAdvanced(true)} className="fixed bottom-5 right-5 z-[80] inline-flex items-center gap-2 rounded-2xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-2xl shadow-blue-500/30"><Sparkles className="h-4 w-4"/>V8 Advanced Tools</button></div>
}
