"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
function load(){
 const context={console,Date};context.window=context;
 vm.runInNewContext(fs.readFileSync(require.resolve("../adaptive-progression.js"),"utf8"),context);
 return context.AdaptiveProgression;
}
function activity(date,id,km,rpe=3,feeling="Kuat",pain=0){
 return {activityId:String(id),activityType:{typeKey:"running"},startTimeLocal:date+"T06:00:00",distance:km*1000,duration:km*360,
  garminSelfEvaluation:{available:true,evaluated:rpe!==null,rpe:rpe,feeling:feeling}};
}
function stableActivities(){
 const rows=[];let id=1;
 ["2026-11-09","2026-11-16","2026-11-23"].forEach(week=>{
  [0,2,5].forEach((offset)=>{const d=new Date(week+"T12:00:00");d.setDate(d.getDate()+offset);rows.push(activity(d.toISOString().slice(0,10),id++,3));});
 });
 ["2026-11-30","2026-12-02","2026-12-05"].forEach((d,i)=>rows.push(activity(d,id++,3,3,"Kuat")));
 const feedback={};rows.forEach(a=>feedback[a.activityId]={painDuring:0,painAfter:0});
 return {activities:rows,feedback};
}
const ready={sl:7,fatigue:2,pain:0,painDuring:0,painAfter:0};
test("all supported race distances have distinct progression profiles",()=>{
 const p=load(),keys=["bridge","5","10","21","42","ultra"];
 keys.forEach(k=>assert.ok(p.profiles[k==="bridge"?"bridge":k==="ultra"?"ultra":k]));
 assert.equal(p.profiles["5"].axis,"quality-dose-or-volume");
 assert.equal(p.profiles["10"].axis,"threshold-dose-or-volume");
 assert.equal(p.profiles["21"].axis,"long-run-or-volume");
 assert.equal(p.profiles["42"].axis,"long-run-or-volume");
 assert.equal(p.profiles.ultra.axis,"time-on-feet-or-elevation");
});
test("weekly progression can be earned after one complete stable week for every distance",()=>{
 const p=load(),base=stableActivities();
 ["bridge","5","10","21","42","ultra"].forEach(distance=>{
  const r=p.evaluate({distance,today:"2026-12-07",activities:base.activities,feedback:base.feedback,checkin:ready});
  assert.equal(r.action,"PROGRESS",distance);
  assert.ok(r.deltaPercent>0&&r.deltaPercent<=5,distance);
  assert.equal(r.metrics.runs,3,distance);
 });
});
test("missing pain entries are unknown and block progression, never assumed zero",()=>{
 const p=load(),base=stableActivities();delete base.feedback[base.activities[base.activities.length-1].activityId].painAfter;
 const r=p.evaluate({distance:"42",today:"2026-12-07",activities:base.activities,feedback:base.feedback,checkin:ready});
 assert.equal(r.action,"MAINTAIN");
 assert.equal(r.metrics.painMissing,1);
 assert.ok(r.blockers.some(x=>/nyeri.*belum lengkap/i.test(x)));
});
test("high pain or fatigue forces REST even when prior week was otherwise stable",()=>{
 const p=load(),base=stableActivities();
 let r=p.evaluate({distance:"21",today:"2026-12-07",activities:base.activities,feedback:base.feedback,checkin:{...ready,pain:4}});
 assert.equal(r.action,"REST");
 r=p.evaluate({distance:"ultra",today:"2026-12-07",activities:base.activities,feedback:base.feedback,checkin:{...ready,fatigue:8}});
 assert.equal(r.action,"REST");
});
test("a large weekly load spike modifies training rather than progressing",()=>{
 const p=load(),base=stableActivities();
 base.activities=base.activities.map(a=>a.startTimeLocal.slice(0,10)>="2026-11-30"?Object.assign({},a,{distance:5*1000}):a);
 const r=p.evaluate({distance:"10",today:"2026-12-07",activities:base.activities,feedback:base.feedback,checkin:ready});
 assert.equal(r.action,"MODIFY");
 assert.equal(r.deltaPercent,0);
});
test("recovery, taper and race week suppress progression despite good evidence",()=>{
 const p=load(),base=stableActivities();
 ["recovery","taper","race-week"].forEach(phase=>{
  const r=p.evaluate({distance:"42",phase,today:"2026-12-07",activities:base.activities,feedback:base.feedback,checkin:ready});
  assert.equal(r.action,"MAINTAIN",phase);
  assert.equal(r.deltaPercent,0,phase);
 });
});
test("empty or stale data never generates a progression",()=>{
 const p=load(),r=p.evaluate({distance:"50",today:"2026-12-07",activities:[],feedback:{},checkin:ready});
 assert.equal(r.action,"MAINTAIN");
 assert.equal(r.deltaPercent,0);
 assert.ok(r.blockers.length>0);
});

test("bridge progression grows by verified stable-week count but stays capped",()=>{
 const p=load(),base=stableActivities();
 let r=p.evaluate({distance:"bridge",today:"2026-12-07",activities:base.activities,feedback:base.feedback,checkin:ready,stableWeeks:1});
 assert.equal(r.deltaPercent,5);
 r=p.evaluate({distance:"bridge",today:"2026-12-07",activities:base.activities,feedback:base.feedback,checkin:ready,stableWeeks:3});
 assert.equal(r.deltaPercent,15);
});
test("ultra compares time-on-feet load when activity durations exist",()=>{
 const p=load(),base=stableActivities();
 const r=p.evaluate({distance:"ultra",today:"2026-12-07",activities:base.activities,feedback:base.feedback,checkin:ready});
 assert.equal(r.metrics.loadUnit,"minutes");
 assert.ok(r.metrics.priorLoadValue>0);
});
test("app loads progression module before Endurance Bridge and refreshes PWA cache",()=>{
 const html=fs.readFileSync(require.resolve("../index.html"),"utf8");
 const sw=fs.readFileSync(require.resolve("../sw.js"),"utf8");
 assert.ok(html.indexOf('src="adaptive-progression.js"')<html.indexOf('src="endurance-bridge.js"'));
 assert.match(html,/AdaptiveProgression\.evaluate/);
 assert.match(sw,/run-plan-v54/);
 assert.match(sw,/adaptive-progression\.js/);
});

test("ultra falls back to kilometer comparison rather than mixing minutes with kilometers",()=>{
 const p=load(),base=stableActivities();
 base.activities=base.activities.map(a=>a.startTimeLocal.slice(0,10)<"2026-11-30"?Object.assign({},a,{duration:0}):a);
 const r=p.evaluate({distance:"ultra",today:"2026-12-07",activities:base.activities,feedback:base.feedback,checkin:ready});
 assert.equal(r.metrics.loadUnit,"km");
});
test("ultra elevation is surfaced as context when Garmin activity data provides it",()=>{
 const p=load(),base=stableActivities();
 base.activities=base.activities.map(a=>Object.assign({},a,{totalElevationGainInMeters:120}));
 const r=p.evaluate({distance:"ultra",today:"2026-12-07",activities:base.activities,feedback:base.feedback,checkin:ready});
 assert.equal(r.metrics.elevationGain,360);
 assert.match(p.render(r),/elevasi 360 m/);
});

test("missing Garmin Feeling samples block progression rather than being treated as strong",()=>{
 const p=load(),base=stableActivities();
 base.activities.forEach(a=>{a.garminSelfEvaluation.feeling="";});
 const r=p.evaluate({distance:"5",today:"2026-12-07",activities:base.activities,feedback:base.feedback,checkin:ready});
 assert.equal(r.action,"MAINTAIN");
 assert.equal(r.metrics.feelingCount,0);
 assert.ok(r.blockers.some(x=>/Feeling Garmin belum tersedia/.test(x)));
});

test("each distance exposes a distinct actionable progression prescription",()=>{
 const p=load();
 ["bridge","5","10","21","42","ultra"].forEach(distance=>{
  const r=p.evaluate({distance,today:"2026-12-07",activities:[],feedback:{},checkin:ready});
  assert.ok(r.guidance&&r.guidance.length>20,distance);
  assert.match(p.render(r),/Fokus progresi/);
 });
});

test("daily tired or pain selection forces MODIFY when no REST threshold is crossed",()=>{
 const p=load(),base=stableActivities();
 const r=p.evaluate({distance:"42",today:"2026-12-07",activities:base.activities,feedback:base.feedback,checkin:{...ready,rd:"t"}});
 assert.equal(r.action,"MODIFY");
 assert.ok(r.blockers.some(x=>/ditandai lelah\/nyeri/.test(x)));
});
test("daily pain threshold still takes priority over tired selection",()=>{
 const p=load(),base=stableActivities();
 const r=p.evaluate({distance:"ultra",today:"2026-12-07",activities:base.activities,feedback:base.feedback,checkin:{...ready,rd:"t",pain:4}});
 assert.equal(r.action,"REST");
});
test("adaptive readiness is wired to both race plan and bridge workout target builders",()=>{
 const html=fs.readFileSync(require.resolve("../index.html"),"utf8");
 const bridge=fs.readFileSync(require.resolve("../endurance-bridge.js"),"utf8");
 assert.match(html,/adaptiveAction:ACTIVE_ADAPTIVE_ACTION/);
 assert.match(html,/ACTIVE_ADAPTIVE_ACTION=adaptiveResult\.action/);
 assert.match(bridge,/adaptiveAction:adaptiveAction\|\|"MAINTAIN"/);
 assert.match(bridge,/targetHtml\(x,data,stop\?"REST":modify\?"MODIFY":progressionPct\?"PROGRESS":"MAINTAIN"\)/);
});

test("recovery and taper phases never mask REST or MODIFY safety actions",()=>{
 const p=load(),base=stableActivities();
 let r=p.evaluate({distance:"42",phase:"recovery",today:"2026-12-07",activities:base.activities,feedback:base.feedback,checkin:{...ready,pain:4}});
 assert.equal(r.action,"REST");
 r=p.evaluate({distance:"21",phase:"taper",today:"2026-12-07",activities:base.activities,feedback:base.feedback,checkin:{...ready,rd:"t"}});
 assert.equal(r.action,"MODIFY");
});
