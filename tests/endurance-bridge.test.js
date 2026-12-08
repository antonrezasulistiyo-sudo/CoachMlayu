"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");

function loadBridge(){
 const context={console,Date};
 context.window=context;
 vm.runInNewContext(fs.readFileSync(require.resolve("../endurance-bridge.js"),"utf8"),context);
 return context.EnduranceBridge;
}
function run(date,km,type="running"){
 return {activityId:date,activityType:{typeKey:type},startTimeLocal:date+"T06:00:00",distance:km*1000,duration:km*360};
}

test("Garmin run classification accepts the common activity type payload variants",()=>{
 const b=loadBridge();
 assert.equal(b.isRun({activityType:{typeKey:"running"}}),true);
 assert.equal(b.isRun({activityTypeDTO:{typeKey:"trail_running"}}),true);
 assert.equal(b.isRun({activityTypeKey:"treadmill_running"}),true);
 assert.equal(b.isRun({activityType:{typeKey:"cycling"}}),false);
});

test("weekly load respects Monday boundaries and counts completed/current weeks separately",()=>{
 const b=loadBridge(),today=new Date(2026,11,7);
 const rows=[
  run("2026-11-10",10),run("2026-11-17",10),run("2026-11-24",10),
  run("2026-11-30",8),run("2026-12-02",10),run("2026-12-05",8),run("2026-12-06",10),
  run("2026-12-07",5)
 ];
 const result=b.summarizeLoads(rows,today);
 assert.equal(result.completed.weekStart,"2026-11-30");
 assert.equal(result.completed.runs,4);
 assert.equal(result.completed.km,36);
 assert.equal(result.completed.priorWeeklyKm,10);
 assert.equal(result.current.weekStart,"2026-12-07");
 assert.equal(result.current.runs,1);
 assert.equal(result.current.km,5);
});

test("non-running activities do not inflate weekly running load",()=>{
 const b=loadBridge(),today=new Date(2026,11,7);
 const rows=[run("2026-12-02",8),run("2026-12-03",20,"cycling")];
 const result=b.summarizeLoads(rows,today);
 assert.equal(result.completed.runs,1);
 assert.equal(result.completed.km,8);
});

test("seven-day bridge calendar is chronological from the current day",()=>{
 const b=loadBridge();
 const html=b.render({today:"2026-12-08",activities:[],feedback:{},checkin:{}});
 const labels=["Selasa · 08/12","Rabu · 09/12","Kamis · 10/12","Jumat · 11/12","Sabtu · 12/12","Minggu · 13/12","Senin · 14/12"];
 const positions=labels.map(label=>html.indexOf(label));
 assert.ok(positions.every(position=>position>=0));
 assert.deepEqual(positions,[...positions].sort((a,b)=>a-b));
});

test("bridge does not present missing Garmin snapshot as a zero training week",()=>{
 const b=loadBridge();
 const html=b.render({activities:[],feedback:{},checkin:{}});
 assert.match(html,/belum disinkronkan pada perangkat ini/i);
 assert.doesNotMatch(html,/0 lari · 0\.0 km/);
});

test("bridge distinguishes an empty synced activity snapshot from a genuine zero week",()=>{
 const b=loadBridge();
 const html=b.render({syncedAt:"2026-12-07T05:00:00.000Z",activities:[],feedback:{},checkin:{}});
 assert.match(html,/belum ada aktivitas lari yang dikenali/i);
 assert.doesNotMatch(html,/0 lari · 0\.0 km/);
});
