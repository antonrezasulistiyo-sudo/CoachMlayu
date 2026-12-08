"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const context={window:{}};
vm.runInNewContext(fs.readFileSync(require.resolve("../training-plan-rules.js"),"utf8"),context);
const rules=context.window.TrainingPlanRules;
const configs={
 "5":{n:"5K",def:10,mn:8,mx:12},
 "10":{n:"10K",def:12,mn:8,mx:14},
 "21":{n:"Half Marathon",def:14,mn:10,mx:18},
 "42":{n:"Marathon",def:16,mn:16,mx:16},
 "50":{n:"Ultra 50K",def:20,mn:16,mx:26}
};
test("automatic block start places every race in the final program week",()=>{
 for(const [key,config] of Object.entries(configs)){
  const result=rules.resolveBlock({dist:key,race:"2027-04-18",blockStart:"",auto:true,config});
  assert.equal(result.error,undefined,key);
  assert.equal(result.weeks,config.def,key);
  assert.equal(rules.addDays(result.start,(result.weeks-1)*7),rules.mondayKey("2027-04-18"),key);
 }
});
test("manual start derives duration and accepts only category range",()=>{
 const valid=rules.resolveBlock({race:"2027-04-18",blockStart:"2027-02-08",auto:false,config:configs["5"]});
 assert.equal(valid.weeks,10);assert.equal(valid.start,"2027-02-08");
 const tooShort=rules.resolveBlock({race:"2027-04-18",blockStart:"2027-03-08",auto:false,config:configs["5"]});
 assert.match(tooShort.error,/harus 8–12 minggu/);
 const tooLong=rules.resolveBlock({race:"2027-04-18",blockStart:"2026-12-28",auto:false,config:configs["5"]});
 assert.match(tooLong.error,/harus 8–12 minggu/);
});
test("invalid dates and start after race week are rejected",()=>{
 assert.ok(rules.resolveBlock({race:"2027-02-30",config:configs["5"]}).error);
 assert.ok(rules.resolveBlock({race:"2027-04-18",blockStart:"2027-04-19",auto:false,config:configs["5"]}).error);
});
test("without race date, default duration and optional manual start are retained",()=>{
 const empty=rules.resolveBlock({race:"",blockStart:"",config:configs["10"]});
 assert.equal(empty.weeks,12);assert.equal(empty.start,"");
 const manual=rules.resolveBlock({race:"",blockStart:"2027-01-06",config:configs["10"]});
 assert.equal(manual.weeks,12);assert.equal(manual.start,"2027-01-04");
});
test("race week places the event on its actual weekday and protects adjacent days",()=>{
 for(const date of ["2027-04-12","2027-04-13","2027-04-14","2027-04-15","2027-04-16","2027-04-17","2027-04-18"]){
  const result=rules.raceWeekSchedule(date,"10K",["shakeout A","shakeout B","shakeout C"]);
  assert.equal(result.days[result.raceIndex][1],"L",date);
  assert.match(result.days[result.raceIndex][2],/HARI RACE 10K/,date);
  if(result.raceIndex>0)assert.equal(result.days[result.raceIndex-1][1],"R",date+" previous");
  if(result.raceIndex<6)assert.equal(result.days[result.raceIndex+1][1],"R",date+" next");
  assert.ok(result.easyCount<=3,date);
 }
});
