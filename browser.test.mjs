import test from "node:test";
import assert from "node:assert/strict";
import {createBrowserConnector,safeLocalModuleUrl,LOCAL_AI_ORIGIN} from "./browser.mjs";
const id="example.module", token="a".repeat(64), secret="b".repeat(64), pairId="c".repeat(32);
test("launch links are confined to the registered module on loopback",()=>{
 const valid=LOCAL_AI_ORIGIN+"/modules/"+id+"/public/index.html";
 assert.equal(safeLocalModuleUrl(valid,id),valid);
 for(const x of ["https://evil.example/",valid+"?token=x",valid.replace("public/","../"),valid.replace("public/","%2e%2e/"),valid.replace(id,"other.module")])assert.equal(safeLocalModuleUrl(x,id),null);
});
test("only origin-bound browser bearer is used, no persistent token or remote target",async()=>{
 const calls=[];let approved=false;
 const transport=async(url,options)=>{
  calls.push({url,options});
  let x;if(url.endsWith("/health"))x={protocol:"local-ai-web-v1"};
  else if(url.endsWith("/pair"))x={id:pairId,secret,code:"123456",expiresAt:10000};
  else if(url.endsWith("/claim"))x=approved?{status:"connected",token,expiresAt:10000,scopes:["status","inference"]}:{status:"pending"};
  else if(url.endsWith("/capabilities"))x={runtime:{available:true}};
  else if(url.endsWith("/disconnect"))x={revoked:true};
  return {ok:true,json:async()=>x};
 };
 const c=createBrowserConnector({transport,now:()=>1});
 await c.health();
 assert.deepEqual(await c.pair(["status","inference"]),{code:"123456",expiresAt:10000});
 assert.deepEqual(await c.claim(),{status:"pending"});approved=true;
 const grant=await c.claim();assert.equal(grant.status,"connected");assert.equal("token" in grant,false);
 await c.capabilities();await c.disconnect();
 assert.equal(calls.at(-1).options.headers.Authorization,"Bearer "+token);
 assert.ok(calls.every(x=>x.url.startsWith(LOCAL_AI_ORIGIN+"/api/web/v1/")&&x.options.credentials==="omit"&&x.options.redirect==="error"&&x.options.targetAddressSpace==="loopback"));
 await assert.rejects(c.capabilities(),/WEB_SESSION_REQUIRED/);
});
