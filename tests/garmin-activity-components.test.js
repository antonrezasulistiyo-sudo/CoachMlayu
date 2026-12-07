"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");

function load(){
 const context={console,Date};
 context.window=context;
 for(const file of ["endurance-bridge.js","coach-dashboard.js","coach-intelligence.js","workout-feedback.js"]){
  vm.runInNewContext(fs.readFileSync(require.resolve("../"+file),"utf8"),context,{filename:file});
 }
 return context;
}
function todayKey(){
 const d=new Date();
 return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
}
function activity(type){
 return {activityId:"987654321",activityName:"Trail morning run",activityTypeDTO:{typeKey:type},startTimeLocal:todayKey()+"T06:00:00",distance:5000,duration:1800};
}

test("Garmin trail-running payload variants remain visible across coach components",()=>{
 const c=load(),a=activity("trail_running");
 assert.equal(c.EnduranceBridge.isRun(a),true);
 assert.match(c.CoachDashboard.render([a],{}),/Volume 28 hari · 5\.0 km/);
 assert.match(c.WorkoutFeedback.render([a],{}),/Trail morning run · 5\.00 km/);
 const html=c.CoachIntelligence.render({activities:[a],recoverySources:null,feedback:{},checkin:{},syncedAt:new Date().toISOString()});
 assert.match(html,/Trail morning run · 5\.00 km/);
 assert.match(html,/5\.0 km dalam 7 hari/);
});

test("cycling and other non-running activity types are excluded from running summaries",()=>{
 const c=load(),ride={activityId:"222",activityName:"Bike ride",activityType:{typeKey:"cycling"},startTimeLocal:todayKey()+"T07:00:00",distance:30000,duration:3600};
 assert.equal(c.EnduranceBridge.isRun(ride),false);
 assert.match(c.WorkoutFeedback.render([ride],{}),/Belum ada aktivitas lari/);
 assert.match(c.CoachDashboard.render([ride],{}),/Sinkronkan Garmin/);
 const html=c.CoachIntelligence.render({activities:[ride],recoverySources:null,feedback:{},checkin:{},syncedAt:new Date().toISOString()});
 assert.doesNotMatch(html,/Bike ride/);
});
