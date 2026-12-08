"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
function load(){
 const context={console,Date};context.window=context;
 vm.runInNewContext(fs.readFileSync(require.resolve("../workout-guidance.js"),"utf8"),context);
 return context.WorkoutGuidance;
}
const paces={easy:"7:18–7:48",mp:"6:02",tempo:"5:47",p10:"5:32",p5:"5:22"};
const zones=[124,138,152,166,180];
test("easy, recovery and long runs expose distinct pace, HR and RPE targets",()=>{
 const g=load();
 const easy=g.build({kind:"easy",paces,hrZones:zones});
 assert.equal(easy.pace,"7:18–7:48/km");
 assert.match(easy.hr,/Z2 · 138–151 bpm/);
 assert.equal(easy.rpe,"3–4/10");
 const recovery=g.build({kind:"recovery",paces,hrZones:zones});
 assert.equal(recovery.pace,"7:33–8:18/km");
 assert.match(recovery.hr,/Z1 · ≤137 bpm/);
 assert.equal(recovery.rpe,"2–3/10");
 const long=g.build({kind:"long",paces,hrZones:zones});
 assert.equal(long.pace,"7:18–8:03/km");
 assert.match(long.hr,/Z2/);
 assert.equal(long.rpe,"3–4/10");
});
test("quality sessions map to appropriate pace anchors, HR bands and RPE",()=>{
 const g=load();
 assert.equal(g.build({kind:"steady",paces,hrZones:zones}).pace,"6:32–7:02/km");
 assert.equal(g.build({kind:"threshold",paces,hrZones:zones}).pace,"5:42–5:57/km");
 assert.equal(g.build({kind:"10k",paces,hrZones:zones}).pace,"5:27–5:37/km");
 assert.equal(g.build({kind:"5k",paces,hrZones:zones}).pace,"5:17–5:27/km");
 assert.equal(g.build({kind:"marathon",paces,hrZones:zones}).pace,"5:57–6:12/km");
 assert.equal(g.build({kind:"threshold",paces,hrZones:zones}).rpe,"6–7/10");
 assert.match(g.build({kind:"10k",paces,hrZones:zones}).hr,/Z4/);
 assert.match(g.build({kind:"5k",paces,hrZones:zones}).cue,/HR sering tertinggal/);
});
test("hill, rest and race targets do not invent flat-road pace",()=>{
 const g=load();
 assert.equal(g.build({kind:"hills",paces,hrZones:zones}).pace,"Berbasis usaha · abaikan pace/km");
 assert.equal(g.build({kind:"rest",paces,hrZones:zones}).pace,"Tidak ada target pace");
 assert.match(g.build({kind:"race",paces,hrZones:zones}).pace,/strategi race/);
});
test("missing personal HR zones never fabricate numeric bpm targets",()=>{
 const g=load();
 const r=g.build({kind:"easy",paces,hrZones:null});
 assert.match(r.hr,/Belum tersedia/);
 assert.doesNotMatch(r.hr,/\\d+ bpm/);
});
test("calendar classifies planned workout descriptions correctly",()=>{
 const g=load();
 assert.equal(g.classify("E","easy aerobic"),"easy");
 assert.equal(g.classify("E","recovery easy"),"recovery");
 assert.equal(g.classify("E","easy aerobic · recovery week"),"easy");
 assert.equal(g.classify("L","long easy"),"long");
 assert.equal(g.classify("Q","3×8 menit threshold terkontrol"),"threshold");
 assert.equal(g.classify("Q","5×1 km intervals"),"10k");
 assert.equal(g.classify("Q","6×600 m intervals"),"5k");
 assert.equal(g.classify("Q","3×2 km marathon effort"),"marathon");
 assert.equal(g.classify("Q","3×2 km @ 5:32/km, jog 2 menit","10"),"10k");
 assert.equal(g.classify("Q","3×2 km @ 5:47/km, jog 2 menit","21"),"threshold");
 assert.equal(g.classify("R","Istirahat penuh"),"rest");
});
test("PWA loads workout guidance and both calendars render intensity targets",()=>{
 const html=fs.readFileSync(require.resolve("../index.html"),"utf8");
 const bridge=fs.readFileSync(require.resolve("../endurance-bridge.js"),"utf8");
 const sw=fs.readFileSync(require.resolve("../sw.js"),"utf8");
 assert.ok(html.indexOf('src="workout-guidance.js"')<html.indexOf('src="endurance-bridge.js"'));
 assert.match(html,/workoutTargetHtml\(null,d\[2\]\)/);
 assert.match(html,/hrZones:S\.garminHrZones\|\|G\.hr\.z/);
 assert.match(bridge,/targetHtml\(x,data,/);
 assert.match(sw,/run-plan-v54/);
 assert.match(sw,/workout-guidance\.js/);
});

test("adaptive readiness keeps race pace anchors on progress and maintain",()=>{
 const g=load();
 ["PROGRESS","MAINTAIN"].forEach(action=>{
  const x=g.build({kind:"easy",paces,hrZones:zones,adaptiveAction:action});
  assert.equal(x.pace,"7:18–7:48/km",action);
  assert.match(x.hr,/Z2/);
  assert.equal(x.adaptiveAction,action);
  assert.match(x.cue,/pace tetap mengikuti target race|pertahankan dosis/i);
 });
});
test("MODIFY downgrades quality work and relaxes easy targets using personal HR zones",()=>{
 const g=load();
 const q=g.build({kind:"threshold",paces,hrZones:zones,adaptiveAction:"MODIFY"});
 assert.equal(q.pace,"7:33–8:18/km");
 assert.match(q.hr,/Z1/);
 assert.equal(q.rpe,"2–3/10");
 assert.match(q.cue,/tunda tempo\/interval\/MP\/hill/i);
 const e=g.build({kind:"easy",paces,hrZones:zones,adaptiveAction:"MODIFY"});
 assert.equal(e.pace,"7:33–8:18/km");
 assert.match(e.hr,/Z1–Z2 · 124–151 bpm/);
});
test("REST readiness suppresses every running target including race effort",()=>{
 const g=load();
 ["easy","long","threshold","5k","10k","marathon","race"].forEach(kind=>{
  const x=g.build({kind,paces,hrZones:zones,adaptiveAction:"REST"});
  assert.equal(x.pace,"Tidak ada target pace · istirahat",kind);
  assert.equal(x.rpe,"—",kind);
 });
});
test("all adaptive states preserve HR fallback without inventing Garmin bpm",()=>{
 const g=load();
 ["MODIFY","MAINTAIN","PROGRESS"].forEach(action=>{
  const x=g.build({kind:"easy",paces,hrZones:null,adaptiveAction:action});
  assert.match(x.hr,/Belum tersedia/);
 });
});

test("MODIFY readiness also suppresses race effort pace targets",()=>{
 const g=load(),x=g.build({kind:"race",paces,hrZones:zones,adaptiveAction:"MODIFY"});
 assert.equal(x.pace,"7:33–8:18/km");
 assert.equal(x.rpe,"2–3/10");
 assert.match(x.cue,/race effort/);
});
