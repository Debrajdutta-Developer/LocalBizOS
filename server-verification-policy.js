const clean=(v,n=240)=>String(v??'').trim().slice(0,n)

export function verificationPolicy(){
 return {
  version:1,
  mandatory:['google_email','phone','bank_account','address'],
  optional:['pan','gstin'],
  rules:{
   google_email:'Must come from a verified Google OIDC identity.',
   phone:'Must be OTP-verified by a configured verification provider.',
   bank_account:'Must be verified by a configured bank-account verification provider.',
   address:'Must pass PIN/state/address verification configured by the platform.',
   pan:'Optional. If supplied, it must be verified by an authorised PAN verification provider.',
   gstin:'Optional. If supplied, it must be verified by an authorised GST verification provider.'
  }
 }
}

export function verificationConfig(){
 return {
  phone:clean(process.env.PHONE_VERIFICATION_PROVIDER,40),
  bank:clean(process.env.BANK_VERIFICATION_PROVIDER,40),
  address:clean(process.env.ADDRESS_VERIFICATION_PROVIDER,40),
  pan:clean(process.env.PAN_VERIFICATION_PROVIDER,40),
  gstin:clean(process.env.GSTIN_VERIFICATION_PROVIDER,40)
 }
}

export function requireVerifiedEvidence({emailVerified,phoneVerified,bankVerified,addressVerified,pan,gstin,panVerified,gstinVerified}){
 if(!emailVerified)return {ok:false,error:'verified_google_email_required'}
 if(!phoneVerified)return {ok:false,error:'verified_phone_required'}
 if(!bankVerified)return {ok:false,error:'verified_bank_account_required'}
 if(!addressVerified)return {ok:false,error:'verified_address_required'}
 if(pan&&!panVerified)return {ok:false,error:'pan_verification_required'}
 if(gstin&&!gstinVerified)return {ok:false,error:'gstin_verification_required'}
 return {ok:true}
}
