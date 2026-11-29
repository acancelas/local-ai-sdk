import test from "node:test";
import assert from "node:assert/strict";
import {validateModel,validateMessages,validateManifest,createClient,API_VERSION,requestLocal} from "./index.mjs";
test("model names are explicit local tags",()=>{
 assert.equal(validateModel("qwen3:4b"),"qwen3:4b");
 for(const m of ["qwen3","gpt:cloud","x:4b-cloud","https://example.com","../x:4b",null])assert.throws(()=>validateModel(m));
});
test("messages are bounded and stripped of tool/attachment fields",()=>{
 assert.deepEqual(validateMessages([{role:"user",content:"Hello",images:["ignored"]}]),[{role:"user",content:"Hello"}]);
 for(const m of [[],[{role:"tool",content:"x"}],[{role:"user",content:" ".repeat(2)}],[{role:"user",content:"x".repeat(24001)}],[{role:"assistant",content:"x"}]])assert.throws(()=>validateMessages(m));
});
test("manifest contract and no network declaration",()=>{
 const m={id:"acancelas.example",name:"Example",version:"0.1.0",apiVersion:API_VERSION,permissions:{network:false},capabilities:["chat"]};
 assert.equal(validateManifest(m),m);
 assert.throws(()=>validateManifest({...m,permissions:{network:true}}));
 assert.throws(()=>validateManifest({...m,apiVersion:"2.0.0"}));
});
test("no arbitrary destinations or missing tokens",()=>{
 assert.throws(()=>requestLocal(443,"/api/chat"));
 assert.throws(()=>requestLocal(11434,"/api/pull"));
 assert.throws(()=>createClient(""));
});
