import { fileURLToPath } from 'node:url'
import { createLocalBizServer as createAIServer } from './server-ai.js'
import { installSensitiveVaultGateway } from './server-sensitive-vault.js'
import { installGoogleAuthGateway } from './server-google-auth.js'
import { installSecurityGateway } from './server-security.js'
import { installPasskeyGateway } from './server-passkeys.js'
import { installPasskeyPolicyGateway } from './server-passkey-policy.js'
import { installAuthorizationGateway } from './server-authorization.js'
import { installTenancyGateway } from './server-tenancy.js'
import { installBusinessOnboardingGateway } from './server-onboarding.js'
import { installOnboardingResubmitGateway } from './server-onboarding-resubmit.js'
import { installOnboardingGuard } from './server-onboarding-guard.js'
import { installVerificationEvidenceGateway } from './server-verification-evidence.js'
import { installVerifiedRegistrationGateway } from './server-verified-registration.js'
import { installPlatformControlGateway } from './server-platform-control.js'
import { installTenantDataGateway } from './server-tenant-data.js'
import { installStorefrontGateway } from './server-storefront.js'
import { installStoreOpsGateway } from './server-store-ops.js'

export function createLocalBizServer(options={}){
 const base=createAIServer(options)
 const sessionSecret=options.sessionSecret||process.env.SESSION_SECRET
 installSensitiveVaultGateway(base.server,{db:base.db})
 installGoogleAuthGateway(base.server,{db:base.db,sessionSecret})
 installTenancyGateway(base.server,{db:base.db,sessionSecret})
 installBusinessOnboardingGateway(base.server,{db:base.db,sessionSecret})
 installOnboardingResubmitGateway(base.server,{db:base.db,sessionSecret})
 installOnboardingGuard(base.server)
 installVerificationEvidenceGateway(base.server,{db:base.db,sessionSecret})
 installVerifiedRegistrationGateway(base.server,{db:base.db,sessionSecret})
 installTenantDataGateway(base.server,{db:base.db,sessionSecret})
 installStorefrontGateway(base.server,{db:base.db,sessionSecret})
 installStoreOpsGateway(base.server,{db:base.db,sessionSecret})
 installSecurityGateway(base.server,{db:base.db,sessionSecret})
 installPasskeyGateway(base.server,{db:base.db,sessionSecret})
 installAuthorizationGateway(base.server,{db:base.db,sessionSecret})
 installPasskeyPolicyGateway(base.server,{db:base.db,sessionSecret})
 installPlatformControlGateway(base.server,{db:base.db,sessionSecret})
 return base
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const{server}=createLocalBizServer(),port=Number(process.env.PORT||4242)
 server.listen(port,'0.0.0.0',()=>console.log(`LocalBizOS tenant-isolated commerce SaaS running on http://0.0.0.0:${port}`))
}
