import { fileURLToPath } from 'node:url'
import { createLocalBizServer as createAIServer } from './server-ai.js'
import { installSensitiveVaultGateway } from './server-sensitive-vault.js'
import { installSecurityGateway } from './server-security.js'
import { installPasskeyGateway } from './server-passkeys.js'
import { installAuthorizationGateway } from './server-authorization.js'

export function createLocalBizServer(options={}){
 const base=createAIServer(options)
 const sessionSecret=options.sessionSecret||process.env.SESSION_SECRET
 // Install the vault closest to the base handler so every vault request still
 // passes through the outer security, passkey and authorization gateways.
 installSensitiveVaultGateway(base.server,{db:base.db})
 installSecurityGateway(base.server,{sessionSecret})
 installPasskeyGateway(base.server,{db:base.db,sessionSecret})
 installAuthorizationGateway(base.server,{db:base.db,sessionSecret})
 return base
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const{server}=createLocalBizServer(),port=Number(process.env.PORT||4242)
 server.listen(port,'0.0.0.0',()=>console.log(`LocalBizOS hardened security + passkeys + RBAC + encrypted vault running on http://0.0.0.0:${port}`))
}
