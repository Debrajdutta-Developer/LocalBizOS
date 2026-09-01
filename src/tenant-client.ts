const KEY='localbiz-active-business-id'
let installed=false
export function getActiveBusinessId(){try{return localStorage.getItem(KEY)||''}catch{return''}}
export function setActiveBusinessId(id:string){try{id?localStorage.setItem(KEY,id):localStorage.removeItem(KEY)}catch{}}
export function installTenantFetchContext(){
 if(installed||typeof window==='undefined')return;installed=true
 const native=window.fetch.bind(window)
 window.fetch=async(input:RequestInfo|URL,init:RequestInit={})=>{
  const url=typeof input==='string'?new URL(input,location.origin):input instanceof URL?input:new URL(input.url,location.origin)
  if(url.origin!==location.origin||!url.pathname.startsWith('/api/admin/'))return native(input,init)
  const exempt=url.pathname.startsWith('/api/admin/security/')||url.pathname==='/api/admin/login'||url.pathname.startsWith('/api/admin/sensitive/')
  const businessId=getActiveBusinessId()
  if(exempt||!businessId)return native(input,init)
  const headers=new Headers(init.headers||(input instanceof Request?input.headers:undefined))
  headers.set('x-localbiz-business-id',businessId)
  return native(input,{...init,headers})
 }
}
