"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");

const root=path.join(__dirname,"..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");

test("all frontend scripts and the inline application script parse",()=>{
 const html=read("index.html");
 const inline=html.match(/<script>\\s*([\\s\\S]*?)<\\/script>/);
 assert.ok(inline,"inline app script exists");
 assert.doesNotThrow(()=>new vm.Script(inline[1]),"inline app script must be valid JavaScript");
 const scripts=[...html.matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]);
 assert.ok(scripts.length>=6,"expected app modules are loaded");
 for(const file of scripts){
  assert.ok(fs.existsSync(path.join(root,file)),file+" must exist");
  assert.doesNotThrow(()=>new vm.Script(read(file),{filename:file}),file+" must parse");
 }
 const sw=read("sw.js");
 for(const file of scripts)assert.ok(sw.includes('"'+file+'"'),file+" must be included in the PWA cache");
});

test("Garmin detail sync, endpoint limit, and feedback panel share an eight-activity contract",()=>{
 const html=read("index.html");
 const endpoint=read("api/garmin/activity-feedback.js");
 const component=read("workout-feedback.js");
 assert.match(html,/feedbackRuns=runs[\\s\\S]*?slice\\(0,8\\)/);
 assert.match(endpoint,/slice\\(0,8\\)/);
 assert.match(component,/slice\\(0,8\\)/);
});

test("all Garmin endpoints reject non-GET requests and report missing server key safely",async()=>{
 const files=["activities.js","activity-feedback.js","hr-zones.js","recovery.js","status.js"];
 for(const file of files){
  const module={exports:{}};
  const context={module,exports:module.exports,process:{env:{}},URL,Date,AbortController,
   setTimeout,clearTimeout,fetch:async()=>{throw new Error("fetch must not run without key");}};
  vm.runInNewContext(read("api/garmin/"+file),context,{filename:file});
  const handler=module.exports;
  function response(){return {headers:{},statusCode:200,body:null,
   setHeader(k,v){this.headers[k]=v;},
   status(code){this.statusCode=code;return this;},
   json(value){this.body=value;return this;}};}
  const wrong=response();
  await handler({method:"POST",query:{}},wrong);
  assert.equal(wrong.statusCode,405,file+" method guard");
  assert.equal(wrong.headers.Allow,"GET",file+" allowed method");
  const missing=response();
  await handler({method:"GET",query:{}},missing);
  assert.equal(missing.statusCode,503,file+" missing key");
  assert.equal(missing.body.ok,false,file+" missing key response");
  assert.doesNotMatch(JSON.stringify(missing.body),/ApiKey |Bearer |secret/i,file+" must not expose credentials");
 }
});
