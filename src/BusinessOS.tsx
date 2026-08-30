import { useState } from 'react'
import { MessageCircle, Sparkles } from 'lucide-react'
import { BusinessOSV7 } from './BusinessOSV7'
import { V8AdvancedTools } from './V8AdvancedTools'
import { WhatsAppInbox } from './WhatsAppInbox'

export function BusinessOS(){
  const [advanced,setAdvanced]=useState(false)
  const [whatsapp,setWhatsapp]=useState(false)
  if(whatsapp)return <WhatsAppInbox onClose={()=>setWhatsapp(false)}/>
  if(advanced)return <V8AdvancedTools onBack={()=>setAdvanced(false)}/>
  return <div className="relative"><BusinessOSV7/><div className="fixed bottom-5 right-5 z-[80] flex flex-col items-end gap-2"><button onClick={()=>setWhatsapp(true)} className="inline-flex items-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-white shadow-2xl shadow-emerald-500/25"><MessageCircle className="h-4 w-4"/>WhatsApp Inbox</button><button onClick={()=>setAdvanced(true)} className="inline-flex items-center gap-2 rounded-2xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-2xl shadow-blue-500/30"><Sparkles className="h-4 w-4"/>V8 Advanced Tools</button></div></div>
}
