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
 const inline=html.match(/<script>\s*([\s\S]*?)<\/script>/);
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

test("Program view keeps key decisions visible and collapses supporting Garmin detail",()=>{
 const html=read("index.html");
 const bridge=read("endurance-bridge.js");
 const intelligence=read("coach-intelligence.js");
 assert.ok(html.includes("<details id='panel-checkin' class='compact-panel'><summary><b>Detail check-in harian</b>"));
 assert.ok(html.includes("<summary><b>Tren latihan Garmin</b>"));
 assert.ok(html.includes("<summary><b>Workout Feedback</b>"));
 assert.ok(html.includes("<summary><b>Rambu anti-overtraining</b>"));
 assert.ok(bridge.includes("<b>Detail Endurance Bridge</b>"));
 assert.ok(intelligence.includes("<b>Analisis Garmin lebih lengkap</b>"));
 assert.ok(bridge.indexOf("class='warn")<bridge.indexOf("<details id='panel-bridge-details'"),"bridge recommendation remains before collapsed detail");
 assert.ok(intelligence.indexOf("class='warn")<intelligence.indexOf("<details id='panel-adaptive-details'"),"adaptive recommendation remains before collapsed detail");
 assert.match(html,/querySelectorAll\("details\.compact-panel\[open\]"\)/,"expanded panels stay open after inline check-in updates");
 assert.match(read("sw.js"),/run-plan-v[0-9]+/);
});

test("Garmin detail sync, endpoint limit, and feedback panel share an eight-activity contract",()=>{
 const html=read("index.html");
 const endpoint=read("api/garmin/activity-feedback.js");
 const component=read("workout-feedback.js");
 assert.match(html,/feedbackRuns=runs[\s\S]*?slice\(0,8\)/);
 assert.match(endpoint,/slice\(0,\s*8\)/);
 assert.match(component,/slice\(0,\s*8\)/);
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
