"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");

const root=path.join(__dirname,"..");
const read=name=>fs.readFileSync(path.join(root,"api","garmin",name),"utf8");
const KEY="test-garmin-personal-api-key";
const TOKEN="test-bearer-token";

function response(status,body,text){
 return {ok:status>=200&&status<300,status,
  json:async()=>body,
  text:async()=>text===undefined?String(body??""):text};
}
function load(name,fetchImpl,env){
 const module={exports:{}};
 const context={module,exports:module.exports,process:{env:Object.assign({},env||{GARMIN_PERSONAL_API_KEY:KEY})},
  URL,Date,AbortController,setTimeout,clearTimeout,fetch:fetchImpl};
 vm.runInNewContext(read(name),context,{filename:name});
 return module.exports;
}
function res(){
 return {headers:{},statusCode:200,body:null,
  setHeader(k,v){this.headers[k]=v;},
  status(code){this.statusCode=code;return this;},
  json(value){this.body=value;return this;}};
}
function assertNoSecrets(body){
 const s=JSON.stringify(body);
 assert.ok(!s.includes(KEY),"API key must never appear in response");
 assert.ok(!s.includes(TOKEN),"bearer token must never appear in response");
}

test("status endpoint exchanges the server-side key and validates activity access",async()=>{
 const calls=[];
 const handler=load("status.js",async(url,options)=>{
  calls.push({url:String(url),options});
  if(String(url).includes("/personal-api-key/token"))return response(200,null,TOKEN);
  return response(200,[{typeKey:"running"},{typeKey:"cycling"}]);
 });
 const out=res();await handler({method:"GET",query:{}},out);
 assert.equal(out.statusCode,200);assert.equal(out.body.connected,true);
 assert.equal(out.body.activityTypesCount,2);
 assert.equal(calls.length,2);
 assert.equal(calls[0].options.headers.Authorization,"ApiKey "+KEY);
 assert.equal(calls[1].options.headers.Authorization,"Bearer "+TOKEN);
 assertNoSecrets(out.body);
});

test("activities endpoint clamps the date window and result limit",async()=>{
 const calls=[];
 const handler=load("activities.js",async(url,options)=>{
  calls.push({url:String(url),options});
  if(String(url).includes("/personal-api-key/token"))return response(200,null,TOKEN);
  return response(200,[{activityId:11},{activityId:12}]);
 });
 const out=res();await handler({method:"GET",query:{days:"999",limit:"999"}},out);
 assert.equal(out.statusCode,200);assert.equal(out.body.days,365);assert.equal(out.body.count,2);
 const request=new URL(calls[1].url);
 assert.equal(request.searchParams.get("limit"),"100");
 assert.equal(request.searchParams.get("start"),"0");
 assert.ok(request.searchParams.get("startDate"));
 assert.ok(request.searchParams.get("endDate"));
 assert.equal(calls[1].options.headers.Authorization,"Bearer "+TOKEN);
 assertNoSecrets(out.body);
});

test("activity feedback filters IDs, caps Garmin calls, and normalizes Self Evaluation",async()=>{
 const activityCalls=[];
 const handler=load("activity-feedback.js",async(url,options)=>{
  const u=String(url);
  if(u.includes("/personal-api-key/token"))return response(200,null,TOKEN);
  activityCalls.push({url:u,options});
  const id=u.split("/").pop();
  if(id==="101")return response(200,{summaryDTO:{directWorkoutRpe:35,directWorkoutFeel:75}});
  if(id==="102")return response(200,{summaryDTO:{directWorkoutRpe:null,directWorkoutFeel:null}});
  return response(200,{summaryDTO:{}});
 });
 const ids=["101","102","bad","101",...Array.from({length:10},(_,i)=>String(200+i))].join(",");
 const out=res();await handler({method:"GET",query:{ids}},out);
 assert.equal(out.statusCode,200);assert.equal(out.body.count,8);
 assert.equal(activityCalls.length,8);
 assert.equal(out.body.details["101"].rpe,3.5);
 assert.equal(out.body.details["101"].feeling,"Kuat");
 assert.equal(out.body.details["101"].evaluated,true);
 assert.equal(out.body.details["102"].evaluated,false);
 assert.equal(activityCalls[0].options.headers.Authorization,"Bearer "+TOKEN);
 assertNoSecrets(out.body);
});

test("activity feedback rejects an empty or malformed activity ID list",async()=>{
 let called=false;
 const handler=load("activity-feedback.js",async()=>{called=true;throw new Error("unexpected Garmin call");});
 const out=res();await handler({method:"GET",query:{ids:"abc,../1"}},out);
 assert.equal(out.statusCode,400);assert.equal(out.body.ok,false);assert.equal(called,false);
});

test("recovery endpoint collects daily sources and four resting-HR dates",async()=>{
 const urls=[];
 const handler=load("recovery.js",async(url,options)=>{
  const u=String(url);urls.push(u);
  if(u.includes("/personal-api-key/token"))return response(200,null,TOKEN);
  if(u.includes("/hrv-service/"))return response(200,{hrvSummaries:[{calendarDate:"2026-12-08",lastNightAvg:48}]});
  if(u.includes("/sleep-service/"))return response(200,{dailySleepDTO:[{calendarDate:"2026-12-08",sleepTimeSeconds:25200}]});
  if(u.includes("/bodyBattery/"))return response(200,{bodyBatteryValuesArray:[]});
  if(u.includes("/usersummary-service/"))return response(200,{dailySummaries:[]});
  if(u.includes("/dailyHeartRate?"))return response(200,{calendarDate:new URL(u).searchParams.get("date"),restingHeartRate:54});
  throw new Error("unexpected URL "+u);
 });
 const out=res();await handler({method:"GET",query:{days:"28"}},out);
 assert.equal(out.statusCode,200);assert.equal(out.body.ok,true);
 assert.equal(out.body.sources.hrv.data.hrvSummaries[0].lastNightAvg,48);
 assert.equal(out.body.sources.sleep.data.dailySleepDTO[0].sleepTimeSeconds,25200);
 assert.equal(out.body.sources.heartRateDaily.data.length,4);
 assert.ok(urls.filter(x=>x.includes("/dailyHeartRate?")).length===4);
 assertNoSecrets(out.body);
});

test("heart-rate-zone endpoint returns the authenticated profile without exposing credentials",async()=>{
 const calls=[];
 const handler=load("hr-zones.js",async(url,options)=>{
  calls.push({url:String(url),options});
  if(String(url).includes("/personal-api-key/token"))return response(200,null,TOKEN);
  return response(200,{sport:"running",zones:[{zoneNumber:1},{zoneNumber:2}]});
 });
 const out=res();await handler({method:"GET",query:{}},out);
 assert.equal(out.statusCode,200);assert.equal(out.body.zones.sport,"running");
 assert.equal(calls[1].options.headers.Authorization,"Bearer "+TOKEN);
 assertNoSecrets(out.body);
});
