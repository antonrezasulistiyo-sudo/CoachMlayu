"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");

function load(){
 const context={console,Date};
 context.window=context;
 vm.runInNewContext(fs.readFileSync(require.resolve("../endurance-bridge.js"),"utf8"),context);
 vm.runInNewContext(fs.readFileSync(require.resolve("../coach-intelligence.js"),"utf8"),context);
 return context.CoachIntelligence;
}
function day(offset){
 const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-offset);
 return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
}
function run(id,offset,km,rpe,feeling){
 return {activityId:String(id),activityName:"Run",activityType:{typeKey:"running"},
  startTimeLocal:day(offset)+"T06:00:00",distance:km*1000,duration:km*360,
  garminSelfEvaluation:rpe==null?{available:true,evaluated:false}:{available:true,evaluated:true,rpe,feeling}};
}
function sleepRows(hours){
 return Array.from({length:7},(_,i)=>({calendarDate:day(i),sleepTimeSeconds:hours*3600}));
}
function readyCheck(overrides){
 return Object.assign({rd:"b",pain:0,fatigue:2,sl:7},overrides||{});
}
function synced(){
 return {activities:[],feedback:{},checkin:readyCheck(),recoverySources:{sleep:sleepRows(7)},syncedAt:new Date().toISOString()};
}

test("screenshot scenario: low sleep modifies training while 1.21x load and one weak feeling do not create extra flags",()=>{
 const coach=load(),data=synced();
 data.checkin=readyCheck({sl:5.2});
 data.recoverySources.sleep=sleepRows(5.9);
 data.activities=[
  run(1,1,10.51,3,"Normal"),
  run(2,2,8.31,4,"Lemah"),
  run(3,4,8.50,3,"Kuat"),
  run(4,5,7.04,3,"Kuat"),
  run(5,6,6.04,null,null),
  run(6,8,11.1,3,"Normal"),run(7,10,11.1,3,"Normal"),run(8,12,11.1,3,"Normal"),
  run(9,15,11.1,3,"Normal"),run(10,17,11.1,3,"Normal"),run(11,19,11.1,3,"Normal"),
  run(12,22,11.1,3,"Normal"),run(13,24,11.1,3,"Normal"),run(14,26,11.1,3,"Normal")
 ];
 const result=coach.analyze(data);
 assert.equal(result.action,"MODIFY");
 assert.ok(Math.abs(result.load.km7-40.4)<0.01);
 assert.ok(Math.abs(result.load.loadRatio-(40.4/33.3))<0.01);
 assert.ok(Math.abs(result.recovery.sleep-5.9)<0.01);
 assert.equal(result.load.weakRecent,1);
 assert.ok(result.flags.some(x=>x.code==="sleep-manual"));
 assert.ok(result.flags.some(x=>x.code==="sleep-trend"));
 assert.ok(!result.flags.some(x=>x.code==="load-rise"||x.code==="load-high"));
 assert.ok(!result.flags.some(x=>x.code.indexOf("pain")===0));
});

test("Resting HR recovery trend falls back to Garmin dailyHeartRate when daily summaries omit it",()=>{
 const coach=load(),data=synced();
 data.recoverySources.dailySummary={ok:true,data:[]};
 data.recoverySources.heartRateDaily={ok:true,data:[
  ...Array.from({length:7},(_,i)=>({calendarDate:day(i),restingHeartRate:56})),
  ...Array.from({length:7},(_,i)=>({calendarDate:day(i+7),restingHeartRate:52}))
 ]};
 const result=coach.analyze(data);
 assert.ok(result.recovery.rhr!==null&&result.recovery.rhr>=52&&result.recovery.rhr<=56);
 assert.ok(result.recovery.rhrN>=4);
 assert.equal(result.recovery.rhrBase,52);
 assert.equal(result.recovery.rhrBaseN,7);
});

test("missing activity pain feedback stays unknown and is not treated as zero or a pain trigger",()=>{
 const coach=load(),data=synced();
 data.activities=[run(1,1,8,3,"Normal")];
 const result=coach.analyze(data);
 assert.equal(result.load.latest.pain,null);
 assert.ok(!result.flags.some(x=>x.code.indexOf("pain")===0));
});

test("activity-linked pain at or above four produces REST even if daily check-in pain is zero",()=>{
 const coach=load(),data=synced(),a=run(1,1,8,3,"Normal");
 data.activities=[a];
 data.feedback[a.activityId]={painDuring:4,painAfter:2};
 const result=coach.analyze(data);
 assert.equal(result.action,"REST");
 assert.ok(result.flags.some(x=>x.code==="pain-session"&&x.level==="stop"));
});

test("one weak feeling in the latest three evaluations does not independently force MODIFY",()=>{
 const coach=load(),data=synced();
 data.activities=[run(1,1,8,3,"Normal"),run(2,2,8,4,"Lemah"),run(3,3,8,3,"Kuat"),
  run(4,8,8,3,"Normal"),run(5,10,8,3,"Normal"),run(6,12,8,3,"Normal"),
  run(7,15,8,3,"Normal"),run(8,17,8,3,"Normal"),run(9,19,8,3,"Normal"),
  run(10,22,8,3,"Normal"),run(11,24,8,3,"Normal"),run(12,26,8,3,"Normal")];
 const result=coach.analyze(data);
 assert.equal(result.load.weakRecent,1);
 assert.equal(result.action,"PROCEED");
 assert.ok(!result.flags.some(x=>x.code==="feeling"));
});
