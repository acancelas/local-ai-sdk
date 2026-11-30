import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp,writeFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateModel,validateMessages,createClient,createServiceClient } from "./index.mjs";
test("local identifiers and message bounds",()=>{
 assert.equal(validateModel("qwen3-4b-q4"),"qwen3-4b-q4");
 for(const bad of ["qwen3:4b","../model","https://example.invalid","__proto__",null])assert.throws(()=>validateModel(bad));
 assert.deepEqual(validateMessages([{role:"user",content:"test",tools:["ignored"]}]),[{role:"user",content:"test"}]);
 assert.throws(()=>validateMessages([{role:"tool",content:"x"}]));assert.throws(()=>validateMessages([{role:"user",content:"x".repeat(50001)}]));
});
test("native client sends only the local contract, optional active model and schema",async()=>{
 const token="a".repeat(64),calls=[];
 const c=createClient(token,{transport:async req=>{calls.push(req);return {content:"ok"};}});
 await c.models();await c.chat(undefined,[{role:"user",content:"synthetic"}],{schema:{type:"string"},maxTokens:12});
 assert.equal(calls[0].host,"127.0.0.1");assert.equal(calls[0].path,"/api/models");
 assert.equal(calls[1].path,"/api/infer");assert.equal(calls[1].headers["X-Local-AI-Token"],token);
 assert.equal(calls[1].body.model,undefined);assert.equal(calls[1].body.schema.type,"string");
 assert.throws(()=>createClient("invalid"));
});
test("internal service uses its own key and fixed host",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"local-ai-sdk-"));
 try{const p=join(dir,"key");await writeFile(p,"b".repeat(64));const c=createServiceClient(p,{transport:async req=>{assert.equal(req.host,"local-ai-harness");assert.equal(req.headers.Authorization,"Bearer "+"b".repeat(64));assert.equal(req.path,"/api/service/infer");return {content:"ok"};}});assert.equal((await c.chat(undefined,[{role:"user",content:"test"}])).content,"ok");assert.equal(c.models,undefined);}finally{await rm(dir,{recursive:true,force:true});}
});
