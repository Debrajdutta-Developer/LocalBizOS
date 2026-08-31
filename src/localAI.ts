import * as webllm from '@mlc-ai/web-llm'

export type LocalAIProgress={progress:number;text:string}
export type ChatTurn={role:'user'|'assistant';text:string}

const MODEL='Qwen2.5-0.5B-Instruct-q4f16_1-MLC'
let enginePromise:Promise<webllm.MLCEngine>|null=null

export function supportsLocalAI(){return typeof navigator!=='undefined'&&'gpu' in navigator}

export function loadLocalAI(onProgress?:(p:LocalAIProgress)=>void){
 if(!enginePromise){
  enginePromise=webllm.CreateMLCEngine(MODEL,{initProgressCallback:(p)=>onProgress?.({progress:p.progress,text:p.text})}).catch(e=>{enginePromise=null;throw e})
 }
 return enginePromise
}

export async function askLocalAI(question:string,history:ChatTurn[],businessContext:unknown,onToken?:(text:string)=>void){
 const engine=await loadLocalAI()
 const system=`You are LocalBiz AI, the private on-device business copilot inside LocalBizOS. Speak naturally and warmly, like a smart trusted helper, but never claim to be human. Match the user's language; Bengali/Banglish input should get natural Bengali/Banglish replies. Be concise and practical. Business facts must come ONLY from BUSINESS_CONTEXT below. Never invent amounts, customers, invoices, tax, stock or payments. Clearly label estimates. Never say an accounting action, GST filing, payment or stock change happened unless the application explicitly confirms it. If the context cannot answer something, say so.\n\nBUSINESS_CONTEXT:\n${JSON.stringify(businessContext)}`
 const messages:webllm.ChatCompletionMessageParam[]=[{role:'system',content:system},...history.slice(-10).map(x=>({role:x.role,content:x.text} as webllm.ChatCompletionMessageParam)),{role:'user',content:question}]
 const stream=await engine.chat.completions.create({messages,temperature:.72,top_p:.9,max_tokens:650,stream:true})
 let answer=''
 for await(const chunk of stream){const delta=chunk.choices[0]?.delta?.content||'';answer+=delta;if(delta)onToken?.(answer)}
 return answer.trim()
}

export const LOCAL_AI_MODEL=MODEL
