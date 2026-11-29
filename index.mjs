import http from "node:http";
export const API_VERSION = "0.1.0";
export const HARNESS_PORT = 4178;
export const MAX_BODY = 128 * 1024;
export const MAX_TEXT = 24000;

export function validateModel(model) {
  if (typeof model !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}:[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}$/.test(model) || /cloud/i.test(model)) throw new Error("Use an explicitly tagged local model, not a cloud model.");
  return model;
}
export function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 40) throw new Error("Expected 1–40 messages.");
  let length = 0;
  const clean = messages.map(m => {
    if (!m || !["system","user","assistant"].includes(m.role) || typeof m.content !== "string" || !m.content.trim()) throw new Error("Invalid message.");
    length += m.content.length;
    return { role:m.role, content:m.content };
  });
  if (length > MAX_TEXT || clean.at(-1).role !== "user") throw new Error("Reduce message length; last message must be from the user.");
  return clean;
}
export function validateManifest(m) {
  if (!m || !/^[a-z0-9]+(?:[.-][a-z0-9]+)+$/.test(m.id || "") || typeof m.name !== "string" || !m.name.trim() || m.apiVersion !== API_VERSION || !/^\d+\.\d+\.\d+$/.test(m.version || "") || m.permissions?.network !== false || !Array.isArray(m.capabilities) || m.capabilities.some(c => !["chat","transcription","synthetic-document-demo"].includes(c))) throw new Error("Invalid or incompatible module manifest.");
  return m;
}
// Only known local endpoints; direct HTTP, no redirects or environment proxy.
export function requestLocal(port, path, { method="GET", body, token, timeout=180000 }={}) {
  if (![11434,HARNESS_PORT].includes(port) || !["/api/tags","/api/chat","/api/models","/api/status"].includes(path)) throw new Error("Unsupported endpoint.");
  const data = body === undefined ? undefined : JSON.stringify(body);
  if (data && Buffer.byteLength(data) > MAX_BODY) throw new Error("Request too large.");
  return new Promise((resolve,reject) => {
    const headers = { Accept:"application/json", ...(token?{"X-Local-AI-Token":token}:{}), ...(data?{"Content-Type":"application/json","Content-Length":Buffer.byteLength(data)}:{}) };
    const req=http.request({hostname:"127.0.0.1",port,path,method,headers,agent:false},res=>{
      const chunks=[]; let bytes=0;
      res.on("data",chunk=>{bytes+=chunk.length;if(bytes>2*1024*1024)res.destroy(new Error("Response too large."));else chunks.push(chunk);});
      res.on("error",reject);
      res.on("end",()=>{
        if (res.statusCode < 200 || res.statusCode >= 300) return reject(new Error("Local service returned HTTP " + res.statusCode + "."));
        try {resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));} catch {reject(new Error("Invalid local service response."));}
      });
    });
    const timer=setTimeout(()=>req.destroy(new Error("Local request timed out.")),timeout);
    req.on("close",()=>clearTimeout(timer));req.on("error",reject);
    req.end(data);
  });
}
export function createClient(token=process.env.LOCAL_AI_TOKEN) {
  if (!/^[a-f0-9]{64}$/.test(token || "")) throw new Error("Set LOCAL_AI_TOKEN to the current harness session token.");
  return Object.freeze({
    models:()=>requestLocal(HARNESS_PORT,"/api/models",{token}),
    chat:(model,messages)=>requestLocal(HARNESS_PORT,"/api/chat",{method:"POST",token,body:{model:validateModel(model),messages:validateMessages(messages)}})
  });
}
