// Browser-only client for the opt-in Local AI web connector. No storage or cloud fallback.
export const LOCAL_AI_ORIGIN="http://127.0.0.1:4178";
const PREFIX=LOCAL_AI_ORIGIN+"/api/web/v1";
const HEX=/^[a-f0-9]{64}$/, ID=/^[a-f0-9]{32}$/;
const validScope=s=>typeof s==="string"&&(s==="status"||s==="inference"||/^module\.launch:[a-z0-9][a-z0-9._-]{0,100}$/.test(s));
export function safeLocalModuleUrl(value,id){
 if(typeof id!=="string"||!/^[a-z0-9][a-z0-9._-]{0,100}$/.test(id)||typeof value!=="string")return null;
 const prefix=LOCAL_AI_ORIGIN+"/modules/"+id+"/";
 return value.startsWith(prefix)&&/^(?:[A-Za-z0-9_-][A-Za-z0-9._-]*\/)*[A-Za-z0-9_-][A-Za-z0-9._-]*\.html$/.test(value.slice(prefix.length))?value:null;
}
export function createBrowserConnector({transport=(url,options)=>fetch(url,options),now=Date.now}={}){
 let pending=null,session=null,revision=0;
 const clear=()=>{revision++;pending=null;session=null;};
 const alive=()=>session&&session.expiresAt>now();
 async function call(path,body,token,timeout=15000){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
  const headers={...(body===undefined?{}:{"Content-Type":"application/json"}),...(token?{Authorization:"Bearer "+token}:{})};
  try{
   const r=await transport(PREFIX+path,{method:body===undefined?"GET":"POST",headers,body:body===undefined?undefined:JSON.stringify(body),credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",mode:"cors",targetAddressSpace:"loopback",signal:controller.signal});
   const data=await r.json().catch(()=>null);
   if(!r.ok||!data)throw Error(typeof data?.error==="string"&&/^WEB_[A-Z_]+$/.test(data.error)?data.error:"WEB_RESPONSE_INVALID");
   return data;
  }finally{clearTimeout(timer);}
 }
 function requireSession(){if(!alive()){clear();throw Error("WEB_SESSION_REQUIRED");}return session.token;}
 async function scoped(path,body,timeout){
  const token=requireSession(),epoch=revision;
  try{
   const result=await call(path,body,token,timeout);
   if(epoch!==revision||!alive())throw Error("WEB_SESSION_REQUIRED");
   return result;
  }catch(e){if(epoch===revision&&e.message==="WEB_SESSION_REQUIRED")clear();throw e;}
 }
 return Object.freeze({
  async health(){const x=await call("/health");if(x.protocol!=="local-ai-web-v1")throw Error("WEB_RESPONSE_INVALID");return x;},
  async pair(scopes){
   if(pending||alive())throw Error("WEB_PAIR_ALREADY_STARTED");
   if(!Array.isArray(scopes)||scopes.length<1||scopes.length>8||!scopes.every(validScope)||new Set(scopes).size!==scopes.length)throw Error("WEB_INVALID_SCOPES");
   const epoch=++revision;const x=await call("/pair",{scopes});
   if(epoch!==revision)throw Error("WEB_SESSION_REQUIRED");
   if(!ID.test(x.id||"")||!HEX.test(x.secret||"")||!/^\d{6}$/.test(x.code||"")||!Number.isFinite(x.expiresAt)||x.expiresAt<=now())throw Error("WEB_RESPONSE_INVALID");
   pending={id:x.id,secret:x.secret,expiresAt:x.expiresAt,scopes:[...scopes]};
   return {code:x.code,expiresAt:x.expiresAt};
  },
  async claim(){
   if(!pending||pending.expiresAt<=now()){clear();throw Error("WEB_PAIR_INVALID");}
   const p=pending,epoch=revision;
   const x=await call("/pair/claim",{id:p.id,secret:p.secret});
   if(epoch!==revision){if(x.status==="connected"&&HEX.test(x.token||""))await call("/disconnect",{},x.token).catch(()=>{});throw Error("WEB_SESSION_REQUIRED");}
   if(x.status==="pending")return {status:"pending"};
   if(x.status!=="connected"||!HEX.test(x.token||"")||!Number.isFinite(x.expiresAt)||x.expiresAt<=now()||!Array.isArray(x.scopes)||!x.scopes.length||!x.scopes.every(s=>p.scopes.includes(s)))throw Error("WEB_RESPONSE_INVALID");
   pending=null;session={token:x.token,expiresAt:x.expiresAt,scopes:[...x.scopes]};
   return {status:"connected",expiresAt:x.expiresAt,scopes:[...x.scopes]};
  },
  capabilities:()=>scoped("/capabilities"),
  infer:({prompt,maxTokens=128,temperature=0})=>scoped("/infer",{prompt,maxTokens,temperature},300000),
  async launch(id){
   const x=await scoped("/module/launch",{id});
   const localUrl=safeLocalModuleUrl(x.localUrl,id);
   if(x.status!=="awaiting_local_open"||x.moduleId!==id||!localUrl)throw Error("WEB_RESPONSE_INVALID");
   return {...x,localUrl};
  },
  async disconnect(){
   const token=alive()?session.token:null;clear();
   if(!token)return {revoked:false};
   return call("/disconnect",{},token);
  },
  forget:clear
 });
}
