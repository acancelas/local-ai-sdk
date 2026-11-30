import http from "node:http";
import { readFileSync } from "node:fs";
export const API_VERSION="0.2.0";
export const HARNESS_PORT=4178;
export const MAX_BODY=256*1024;
export const MAX_TEXT=50000;
const assert=(ok,code)=>{if(!ok)throw new Error(code);};
export function validateModel(model){
 assert(typeof model==="string"&&/^[a-z0-9][a-z0-9._-]{0,100}$/.test(model)&&!["__proto__","constructor","prototype"].includes(model),"Expected a registered Local AI model ID.");
 return model;
}
export function validateMessages(messages){
 assert(Array.isArray(messages)&&messages.length>=1&&messages.length<=40,"Expected 1–40 messages.");
 let length=0;
 const clean=messages.map(m=>{assert(m&&["system","user","assistant"].includes(m.role)&&typeof m.content==="string"&&m.content.trim(),"Invalid message.");length+=m.content.length;return {role:m.role,content:m.content};});
 assert(length<=MAX_TEXT&&clean.at(-1).role==="user","Message limit exceeded or last role is not user.");return clean;
}
function request({host,headers,path,body,timeout=300000}){
 const data=body===undefined?undefined:JSON.stringify(body);
 assert(!data||Buffer.byteLength(data)<=MAX_BODY,"Request too large.");
 return new Promise((resolve,reject)=>{
  const req=http.request({hostname:host,port:HARNESS_PORT,path,method:data?"POST":"GET",agent:false,headers:{Accept:"application/json",...headers,...(data?{"Content-Type":"application/json","Content-Length":Buffer.byteLength(data)}:{})}},res=>{
   let bytes=0;const chunks=[];res.on("data",b=>{bytes+=b.length;if(bytes>2*1024*1024)res.destroy(new Error("Response too large."));else chunks.push(b);});res.on("error",reject);
   res.on("end",()=>{let value;try{value=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{return reject(new Error("Invalid local response."));}
    if(res.statusCode<200||res.statusCode>=300)return reject(new Error(typeof value.error==="string"?value.error:"LOCAL_HTTP_"+res.statusCode));resolve(value);});
  });
  const timer=setTimeout(()=>req.destroy(new Error("Local request timed out.")),timeout);req.on("close",()=>clearTimeout(timer));req.on("error",reject);req.end(data);
 });
}
function prepare(input){
 assert(input&&typeof input==="object","Expected an inference request.");
 const {model,modelSha256,messages,schema,temperature,maxTokens,seed}=input;
 if(modelSha256!==undefined)assert(typeof modelSha256==="string"&&/^[a-f0-9]{64}$/.test(modelSha256),"Invalid model SHA-256.");
 return {messages:validateMessages(messages),...(model===undefined?{}:{model:validateModel(model)}),...(modelSha256===undefined?{}:{modelSha256}),...(schema===undefined?{}:{schema}),...(temperature===undefined?{}:{temperature}),...(maxTokens===undefined?{}:{maxTokens}),...(seed===undefined?{}:{seed})};
}
function client(host,headers,prefix,{service=false,transport=request}={}){
 const call=(path,body)=>transport({host,headers,path,body});
 const infer=input=>call(prefix+"/infer",prepare(input));
 return Object.freeze({
  status:()=>call(prefix+"/status"),
  ...(service?{}:{models:()=>call("/api/models")}),
  infer,
  chat:(model,messages,options={})=>infer({...options,model,messages})
 });
}
// Normal native install, fixed loopback only. No arbitrary URL or cloud fallback.
export function createClient(token=process.env.LOCAL_AI_TOKEN,{transport=request}={}){
 assert(typeof token==="string"&&/^[a-f0-9]{64}$/.test(token),"Set LOCAL_AI_TOKEN to the current native harness session token.");
 return client("127.0.0.1",{"X-Local-AI-Token":token},"/api",{transport});
}
// Explicit server-side use within the trusted internal Docker network only.
// The key file is never sent to or embedded in browser code.
export function createServiceClient(keyFile=process.env.LOCAL_AI_SERVICE_KEY_FILE,{transport=request}={}){
 assert(typeof keyFile==="string"&&keyFile.length>0,"Set LOCAL_AI_SERVICE_KEY_FILE.");
 const key=readFileSync(keyFile,"utf8").trim();assert(/^[a-f0-9]{64}$/.test(key),"Invalid internal service key.");
 return client("local-ai-harness",{Authorization:"Bearer "+key},"/api/service",{service:true,transport});
}
export function configuredClient(){
 return process.env.LOCAL_AI_SERVICE_KEY_FILE?createServiceClient():createClient();
}
