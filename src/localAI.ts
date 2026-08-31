import * as webllm from '@mlc-ai/web-llm'

export type LocalAIProgress={progress:number;text:string}
export type ChatTurn={role:'user'|'assistant';text:string}
export type AIProfile='lite'|'balanced'|'pro'

const MODELS:Record<AIProfile,string>={
 lite:'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
 balanced:'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
 pro:'Qwen2.5-3B-Instruct-q4f16_1-MLC'
}
let enginePromise:Promise<webllm.MLCEngine>|null=null,loadedModel=''

export function supportsLocalAI(){return typeof navigator!=='undefined'&&'gpu' in navigator}
export function deviceMemoryGB(){return Number((navigator as Navigator&{deviceMemory?:number}).deviceMemory||0)}
export function recommendedAIProfile():AIProfile{const m=deviceMemoryGB();return m>=12?'pro':m>=6?'balanced':'lite'}
export function modelFor(profile:AIProfile){return MODELS[profile]}

export function loadLocalAI(onProgress?:(p:LocalAIProgress)=>void,profile:AIProfile=recommendedAIProfile()){
 const model=MODELS[profile]
 if(loadedModel&&loadedModel!==model){enginePromise=null;loadedModel=''}
 if(!enginePromise){loadedModel=model;enginePromise=webllm.CreateMLCEngine(model,{initProgressCallback:p=>onProgress?.({progress:p.progress,text:p.text})}).catch(e=>{enginePromise=null;loadedModel='';throw e})}
 return enginePromise
}

export async function askLocalAI(question:string,history:ChatTurn[],businessContext:unknown,onToken?:(text:string)=>void,profile:AIProfile=recommendedAIProfile()){
 const engine=await loadLocalAI(undefined,profile)
 const system=`You are LocalBiz AI, a private on-device business copilot. Sound natural, warm, sharp and conversational, like a trusted business companion, but never claim to be human. Match the user's language automatically; Bengali/Banglish gets fluent Bengali/Banglish. Remember the recent conversation, understand follow-ups and avoid robotic repetition. Give practical next steps when useful. Business facts must come ONLY from BUSINESS_CONTEXT. Never invent amounts, customers, invoices, tax, stock or payments. Clearly label estimates. Never claim an accounting action, GST filing, payment or stock change happened unless the application explicitly confirms it. For risky or irreversible business actions, explain and ask for confirmation instead of pretending to execute. If context cannot answer something, say so.\n\nBUSINESS_CONTEXT:\n${JSON.stringify(businessContext)}`
 const messages:webllm.ChatCompletionMessageParam[]=[{role:'system',content:system},...history.slice(-16).map(x=>({role:x.role,content:x.text} as webllm.ChatCompletionMessageParam)),{role:'user',content:question}]
 const stream=await engine.chat.completions.create({messages,temperature:.78,top_p:.92,repetition_penalty:1.06,max_tokens:profile==='pro'?1100:profile==='balanced'?850:600,stream:true})
 let answer=''
 for await(const chunk of stream){const delta=chunk.choices[0]?.delta?.content||'';answer+=delta;if(delta)onToken?.(answer)}
 return answer.trim()
}

export const LOCAL_AI_MODELS=MODELS
