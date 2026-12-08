"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");

function createApp(){
 const values={},alerts=[],writes=[],elements={"v-set":{innerHTML:""}};
 const document={
  querySelectorAll:()=>[],
  addEventListener:()=>{},
  getElementById:id=>elements[id]||values[id]||null
 };
 let failWrites=false;
 const storage={
  getItem:()=>null,
  setItem:(key,value)=>{if(failWrites)throw new Error("storage full");writes.push({key,value});}
 };
 const context={
  document:document,
  localStorage:storage,
  sessionStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},
  navigator:{},
  addEventListener:()=>{},
  console:{error:()=>{}},
  alert:message=>alerts.push(String(message)),
  confirm:()=>true
 };
 context.window=context;
 vm.runInNewContext(fs.readFileSync(require.resolve("../training-plan-rules.js"),"utf8"),context);
 let html=fs.readFileSync(require.resolve("../index.html"),"utf8");
 let inline=html.match(/<script>\s*([\s\S]*?)<\/script>\s*<\/body>/);
 assert.ok(inline,"main application script exists");
 new vm.Script(inline[1].replace('show("plan");','/* skip initial render in tests */'));
 vm.runInNewContext(inline[1].replace('show("plan");','/* skip initial render in tests */'),context);
 context.show=()=>{};
 function fillProfile(){
  const s=context.S;
  values["f-race"]={value:s.race||""};
  values["f-block-start"]={value:s.blockStart||""};
  values["f-goal"]={value:s.goal||""};
  values["f-gp"]={value:s.gp||""};
  values["f-km"]={value:String(s.km||25)};
  values["f-long"]={value:String(s.long||10)};
  values["f-cp"]={value:String(s.cp||0)};
 }
 return {context,values,alerts,writes,fillProfile,setFailWrites:value=>{failWrites=value;}};
}

const configs={
 "5":{n:"5K",def:10,mn:8,mx:12},
 "10":{n:"10K",def:12,mn:8,mx:14},
 "21":{n:"Half Marathon",def:14,mn:10,mx:18},
 "42":{n:"Marathon",def:16,mn:16,mx:16},
 "50":{n:"Ultra 50K",def:20,mn:16,mx:26}
};

test("all five distance plans finish in the race week for every weekday",()=>{
 const app=createApp(),{context:c}=app;
 const dates=["2027-04-12","2027-04-13","2027-04-14","2027-04-15","2027-04-16","2027-04-17","2027-04-18"];
 for(const key of Object.keys(configs))for(const race of dates){
  const config=configs[key],s=c.S;
  s.dist=key;s.race=race;s.blockStart="";s.blockStartAuto=true;s.goal=configs[key].g||c.D[key].g;s.gp="";s.inj=[];s.km=38;s.long=20;
  c.mkPlan();
  const plan=s.plan,dayIndex=(c.TrainingPlanRules.parseDate(race).day+6)%7,week=plan.weeks[plan.weeks.length-1];
  assert.equal(plan.weeks.length,config.def,key+" duration");
  assert.match(week.d[dayIndex][2],/HARI RACE/,key+" "+race+" race weekday");
  if(dayIndex>0)assert.equal(week.d[dayIndex-1][1],"R",key+" "+race+" pre-race rest");
  if(dayIndex<6)assert.equal(week.d[dayIndex+1][1],"R",key+" "+race+" post-race rest");
  assert.equal(c.planConfigMatches(plan),true,key+" "+race+" saved configuration");
 }
});

test("manual block start controls the duration and is validated against race range",()=>{
 const app=createApp(),c=app.context,s=c.S;
 s.dist="5";s.race="2027-04-18";s.blockStart="2027-02-08";s.blockStartAuto=false;s.goal=c.D["5"].g;
 c.mkPlan();
 assert.equal(s.plan.weeks.length,10);
 assert.equal(new Date(s.plan.start).toISOString().slice(0,10),"2027-02-08");
 const invalid=c.TrainingPlanRules.resolveBlock({race:"2027-04-18",blockStart:"2027-03-08",auto:false,config:c.D["5"]});
 assert.match(invalid.error,/harus 8–12 minggu/);
});

test("changing race category recalculates an automatically generated start date",()=>{
 const app=createApp(),c=app.context,s=c.S;
 s.dist="42";s.race="2027-04-18";s.blockStart="2026-12-28";s.blockStartAuto=true;
 app.fillProfile();c.sd("5");
 assert.equal(s.blockStart,"2027-02-08");
 assert.equal(s.blockStartAuto,true);
});

test("saving unchanged settings does not archive or clear the active training log",()=>{
 const app=createApp(),c=app.context,s=c.S;
 c.mkPlan();s.log={"1-2":{done:true,km:5}};app.fillProfile();c.sv();
 assert.equal((s.planArchive||[]).length,0);
 assert.equal(s.log["1-2"].done,true);
 assert.ok(s.plan);
 assert.ok(app.writes.length>0);
});

test("saving changed settings archives the previous plan together with its log",()=>{
 const app=createApp(),c=app.context,s=c.S;
 c.mkPlan();const previous=s.plan;s.log={"1-2":{done:true,km:5}};
 s.goal="4:10";app.fillProfile();app.values["f-goal"].value="4:10";c.sv();
 assert.equal(s.planArchive.length,1);
 assert.equal(s.planArchive[0].plan,previous);
 assert.equal(s.planArchive[0].log["1-2"].done,true);
 assert.equal(Object.keys(s.log).length,0);
 assert.ok(s.plan);
});

test("failed local storage write restores the previous plan and log",()=>{
 const app=createApp(),c=app.context,s=c.S;
 c.mkPlan();const previous=s.plan;s.log={"1-2":{done:true,km:5}};
 s.goal="4:10";app.fillProfile();app.values["f-goal"].value="4:10";app.setFailWrites(true);c.sv();
 assert.equal(s.plan,previous);
 assert.equal(s.log["1-2"].done,true);
 assert.equal((s.planArchive||[]).length,0);
 assert.match(app.alerts.join(" "),/Penyimpanan browser gagal/);
});


test("marathon plan preserves 16-week structure, five run days, rest days, recovery weeks and taper",()=>{
 const app=createApp(),c=app.context,s=c.S;
 s.dist="42";s.goal="4:15";s.gp="";s.km=40;s.long=20;s.inj=[];s.race="";s.blockStart="";s.blockStartAuto=false;
 c.mkPlan();
 const weeks=s.plan.weeks;
 assert.equal(weeks.length,16);
 const peak=Math.max(...weeks.slice(0,14).map(w=>w.tot));
 for(let i=0;i<15;i++){
  const days=weeks[i].d;
  assert.equal(days.length,7,"week "+(i+1)+" has seven calendar days");
  assert.equal(days[0][1],"R","Monday remains rest in week "+(i+1));
  assert.equal(days[4][1],"R","Friday remains rest in week "+(i+1));
  assert.equal(days[6][1],"L","Sunday remains long run in week "+(i+1));
  assert.equal(days.filter(d=>"EQL".includes(d[1])).length,5,"five running days in week "+(i+1));
  const longMatch=/^([0-9.]+) km/.exec(days[6][2]);
  assert.ok(longMatch,"Sunday long run distance is explicit in week "+(i+1));
  const longKm=Number(longMatch[1]);
  assert.ok(longKm<=28,"long run stays within 28 km cap in week "+(i+1));
  assert.ok(longKm<=weeks[i].tot*.46+0.11,"long run stays within weekly-volume share in week "+(i+1));
 }
 for(const weekNo of [4,8,12]){
  const thursday=weeks[weekNo-1].d[3];
  assert.equal(thursday[1],"E","recovery week "+weekNo+" has no quality session");
  assert.equal(weeks[weekNo-1].rec,true);
 }
 assert.ok(weeks[14].tot<peak,"week 15 reduces volume for taper");
 assert.ok(weeks[15].tot<weeks[14].tot,"week 16 further reduces volume");
 assert.equal(weeks[15].ph,"Taper");
});

test("marathon race week places event on its exact weekday and keeps three short shakeouts",()=>{
 const app=createApp(),c=app.context,s=c.S;
 s.dist="42";s.goal="4:15";s.km=40;s.long=20;s.inj=[];s.race="2027-04-17";s.blockStart="";s.blockStartAuto=true;
 c.mkPlan();
 const days=s.plan.weeks[15].d;
 assert.equal(days[5][1],"L");
 assert.match(days[5][2],/HARI RACE 42\.2 km/);
 assert.equal(days[4][1],"R");
 assert.equal(days[6][1],"R");
 assert.equal(days.filter(d=>d[1]==="E").length,3);
 assert.equal(days[0][1],"E");
 assert.equal(days[1][1],"E");
 assert.equal(days[2][1],"E");
 assert.equal(days[3][1],"R");
});

test("changing race target time recalculates pace anchors and rebuilds the saved plan",()=>{
 const app=createApp(),c=app.context,s=c.S;
 s.dist="42";s.goal="4:30";s.gp="";s.km=40;s.long=20;s.inj=[];s.race="";s.blockStart="";s.blockStartAuto=false;
 c.mkPlan();
 const oldEasy=vm.runInContext("PC('easy')",c);
 const oldPlan=s.plan;
 app.fillProfile();app.values["f-goal"].value="4:00";c.sv();
 const newEasy=vm.runInContext("PC('easy')",c);
 assert.notEqual(newEasy,oldEasy,"easy pace anchor responds to new race target");
 assert.notEqual(s.plan,oldPlan,"a changed target creates a fresh plan");
 assert.equal(s.plan.goal,"4:00");
 assert.equal(s.planArchive.length,1,"previous plan is archived");
});
test("switching race distance resets the target to that distance default and recalculates pace",()=>{
 const app=createApp(),c=app.context,s=c.S;
 s.dist="42";s.goal="4:15";s.race="";s.blockStart="";s.blockStartAuto=false;
 const marathonEasy=vm.runInContext("PC('easy')",c);
 c.sd("10");
 const tenKEasy=vm.runInContext("PC('easy')",c);
 assert.equal(s.dist,"10");
 assert.equal(s.goal,c.D["10"].g);
 assert.notEqual(tenKEasy,marathonEasy);
});
