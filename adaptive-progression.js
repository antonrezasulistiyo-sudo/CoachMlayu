/* CoachMlayu Adaptive Progression Engine
 * Weekly evidence-led progression across bridge, 5K, 10K, half, marathon and ultra.
 * Recommendations only: never mutates the saved race plan. Monitoring heuristics, not diagnosis.
 */
(function(global){
 "use strict";
 var PROFILES={
  bridge:{label:"Endurance Bridge",focus:"aerobic consistency",axis:"easy-duration",guidance:"Tambah durasi easy total sedikit; jangan menambah intensitas.",step:5,maxStep:15},
  "5":{label:"5K",focus:"speed economy and aerobic support",axis:"quality-dose-or-volume",guidance:"Pilih satu: tambah satu repetisi kecil atau 2–3 menit pada sesi kualitas, atau sedikit volume easy; jangan keduanya.",step:3,maxStep:5},
  "10":{label:"10K",focus:"threshold durability and aerobic support",axis:"threshold-dose-or-volume",guidance:"Pilih satu: tambah 3–5 menit threshold atau sedikit volume easy; jangan keduanya.",step:4,maxStep:6},
  "21":{label:"Half Marathon",focus:"threshold and long-run durability",axis:"long-run-or-volume",guidance:"Pilih satu: tambah 5–10 menit long run atau sedikit volume easy; jangan keduanya.",step:5,maxStep:8},
  "42":{label:"Marathon",focus:"weekly volume and marathon-specific durability",axis:"long-run-or-volume",guidance:"Pilih satu: tambah 5–10 menit long run atau volume mingguan; hormati batas long run, recovery week, dan taper.",step:5,maxStep:8},
  ultra:{label:"Ultra",focus:"time-on-feet, terrain and elevation tolerance",axis:"time-on-feet-or-elevation",guidance:"Pilih satu: tambah 5–10 menit time-on-feet atau elevasi rute; back-to-back hanya setelah recovery terbukti.",step:5,maxStep:8}
 };
 function num(v){return v===null||v===undefined||v===""||!isFinite(Number(v))?null:Number(v);}
 function dateKey(a){return String(a&&(a.startTimeLocal||a.startTimeGMT||a.startTime||a.calendarDate)||"").slice(0,10);}
 function parseDay(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(String(s||"")))return null;var p=s.split("-"),d=new Date(+p[0],+p[1]-1,+p[2]);return d.getFullYear()===+p[0]&&d.getMonth()===+p[1]-1&&d.getDate()===+p[2]?d:null;}
 function dayKey(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
 function monday(d){var x=new Date(d);x.setHours(0,0,0,0);x.setDate(x.getDate()-((x.getDay()+6)%7));return x;}
 function isRun(a){
  if(global.EnduranceBridge&&typeof global.EnduranceBridge.isRun==="function")return global.EnduranceBridge.isRun(a);
  var t=a&&(a.activityType||a.activityTypeDTO||a.activityTypeDto||a.sportTypeDTO)||{},v=[typeof t==="string"?t:t.typeKey,t.typeName,t.sportType,t.name,a&&a.activityTypeKey,a&&a.sportTypeKey].join(" ");
  return /run|trail|treadmill/i.test(v);
 }
 function profile(distance){var k=String(distance||"bridge").toLowerCase();if(k==="ultra"||k==="50"||k==="50k")return PROFILES.ultra;return PROFILES[k]||PROFILES.bridge;}
 function evaluate(input){
  input=input||{};var today=parseDay(input.today)||new Date();today.setHours(0,0,0,0);
  var p=profile(input.distance),feedback=input.feedback||{},check=input.checkin||{},activities=(Array.isArray(input.activities)?input.activities:[]).filter(isRun).map(function(a){
   var id=String(a.activityId||a.activityIdPk||a.id||""),f=feedback[id]||{},g=a.garminSelfEvaluation||{},d=parseDay(dateKey(a));
   return {id:id,date:d,km:(num(a.distance)||0)/1000,minutes:(num(a.duration||a.elapsedDuration)||0)/60,elevation:num(a.totalElevationGainInMeters||a.totalElevationGain||a.elevationGain),painDuring:num(f.painDuring),painAfter:num(f.painAfter),rpe:g.available&&g.evaluated?num(g.rpe):null,feeling:g.available&&g.evaluated?String(g.feeling||""):""};
  }).filter(function(a){return a.date&&a.date<=today;}).sort(function(a,b){return b.date-a.date;});
  var thisMonday=monday(today),lastStart=new Date(thisMonday);lastStart.setDate(lastStart.getDate()-7);
  var priorStart=new Date(lastStart);priorStart.setDate(priorStart.getDate()-21);
  var week=activities.filter(function(a){return a.date>=lastStart&&a.date<thisMonday;});
  var prior=activities.filter(function(a){return a.date>=priorStart&&a.date<lastStart;});
  var km=week.reduce(function(s,a){return s+a.km;},0),mins=week.reduce(function(s,a){return s+a.minutes;},0);
  var priorKm=prior.reduce(function(s,a){return s+a.km;},0)/3,priorMins=prior.reduce(function(s,a){return s+a.minutes;},0)/3;
  var isUltra=p.label==="Ultra",useTime=isUltra&&mins>0&&priorMins>0,loadNow=useTime?mins:km,loadBase=useTime?priorMins:priorKm,ratio=loadBase>0?loadNow/loadBase:null,elevation=week.reduce(function(s,a){return s+(a.elevation||0);},0),priorElevation=prior.reduce(function(s,a){return s+(a.elevation||0);},0)/3;
  var painMissing=week.filter(function(a){return a.painDuring===null||a.painAfter===null;}).length;
  var painMax=week.reduce(function(m,a){return Math.max(m,a.painDuring===null?0:a.painDuring,a.painAfter===null?0:a.painAfter);},0);
  var evals=week.filter(function(a){return a.rpe!==null;});
  var rpeMean=evals.length?evals.reduce(function(s,a){return s+a.rpe;},0)/evals.length:null;
  var weak=week.filter(function(a){return /^(sangat lemah|lemah)$/i.test(a.feeling);}).length,feelingCount=week.filter(function(a){return !!String(a.feeling||"").trim();}).length;
  var runsOk=week.length>=3,painComplete=week.length>0&&painMissing===0,painOk=painComplete&&painMax<=1;
  var rpeOk=evals.length>=2&&rpeMean<=5,feelingOk=feelingCount>=2&&weak===0,loadKnown=priorKm>0,loadOk=loadKnown&&ratio<=1.10;
  var sleep=num(check.sl),fatigue=num(check.fatigue),painNow=Math.max.apply(null,[num(check.pain),num(check.painDuring),num(check.painAfter)].filter(function(v){return v!==null;}).concat([0]));
  var rest=painNow>=4||painMax>=4||fatigue!==null&&fatigue>=8;
  var modify=String(check.rd||"") === "t" || painNow>=2||fatigue!==null&&fatigue>=6||sleep!==null&&sleep>0&&sleep<5.5||painMax>=2||weak>=2||ratio!==null&&ratio>=1.30;
  var blockers=[];
  if(!runsOk)blockers.push("minimal 3 lari pada minggu lengkap");
  if(!painComplete)blockers.push("catatan nyeri saat dan setelah setiap lari belum lengkap");
  else if(painMax>1)blockers.push("nyeri tertinggi melebihi 1/10");
  if(!rpeOk)blockers.push("minimal 2 Self Evaluation dengan RPE rata-rata ≤5 belum terpenuhi");
  if(feelingCount<2)blockers.push("Feeling Garmin belum tersedia pada minimal 2 evaluasi");else if(weak>0)blockers.push("terdapat Feeling lemah");
  if(!loadKnown)blockers.push("baseline 3 minggu belum tersedia");
  else if(ratio>1.10)blockers.push("volume minggu terakhir naik lebih dari 10% dari baseline");
  if(sleep!==null&&sleep>0&&sleep<5.5)blockers.push("tidur terakhir di bawah 5,5 jam");
  if(fatigue!==null&&fatigue>=6)blockers.push("kelelahan subjektif meningkat");
  if(painNow>=2)blockers.push("nyeri check-in perlu dipantau");
  if(String(check.rd||"")==="t")blockers.push("kondisi harian ditandai lelah/nyeri");
  var evidence=runsOk&&painOk&&rpeOk&&feelingOk&&loadOk;
  var action=rest?"REST":modify?"MODIFY":evidence?"PROGRESS":"MAINTAIN";
  var delta=action==="PROGRESS"?(p.label==="Endurance Bridge"?Math.min(p.maxStep,Math.max(1,Number(input.stableWeeks)||1)*p.step):p.step):0;
  var variable=p.axis;
  var rationale=action==="PROGRESS"
   ?"Minggu lengkap memenuhi kriteria; evaluasi progresi kecil pada satu variabel saja."
   :action==="MAINTAIN"?"Data belum cukup atau beban belum stabil; pertahankan dosis dan lengkapi pencatatan."
   :action==="MODIFY"?"Respons tubuh atau beban memberi sinyal untuk mengurangi tuntutan dan meniadakan intensitas."
   :"Ambang keselamatan terlampaui; tunda lari dan evaluasi gejala.";
  if((input.phase==="recovery"||input.phase==="taper"||input.phase==="race-week")&&action==="PROGRESS"){action="MAINTAIN";delta=0;rationale="Fase recovery/taper/race week melindungi adaptasi; jangan menambah beban.";}
  return {distance:String(input.distance||"bridge"),label:p.label,focus:p.focus,guidance:p.guidance,action:action,deltaPercent:delta,variable:variable,rationale:rationale,weekStart:dayKey(lastStart),metrics:{runs:week.length,km:km,minutes:mins,priorWeeklyKm:priorKm,priorWeeklyMinutes:priorMins,loadValue:loadNow,priorLoadValue:loadBase,loadUnit:useTime?"minutes":"km",elevationGain:elevation,priorWeeklyElevation:priorElevation,loadRatio:ratio,painMissing:painMissing,painMax:painMax,rpeCount:evals.length,rpeMean:rpeMean,feelingCount:feelingCount,weakFeelings:weak},evidence:{runs:runsOk,pain:painOk,rpe:rpeOk,feeling:feelingOk,load:loadOk},blockers:blockers};
 }
 function render(result){
  if(!result)return "";
  var labels={PROGRESS:"PROGRESS · evaluasi kenaikan kecil",MAINTAIN:"MAINTAIN · pertahankan beban",MODIFY:"MODIFY · kurangi tuntutan",REST:"REST · tunda lari"};
  var html="<section class='card'><h3>Adaptive Progression Engine · "+result.label+"</h3><div class='warn "+(result.action==="PROGRESS"?"ok":result.action==="REST"?"bad":"")+"'><b>"+labels[result.action]+"</b><br>"+result.rationale+"</div>";
  html+="<div class='ex'><b>Fokus progresi</b><span>"+result.focus+" · variabel: "+result.variable+(result.deltaPercent?" · kandidat kenaikan +"+result.deltaPercent+"%":" · tidak ada kenaikan minggu ini")+"</span><span>"+result.guidance+"</span></div>";
  html+="<div class='ex'><b>Audit minggu lengkap · "+result.weekStart+"</b><span>"+result.metrics.runs+" lari · "+result.metrics.km.toFixed(1)+" km · "+(result.metrics.loadRatio===null?"baseline belum cukup":result.metrics.loadRatio.toFixed(2)+"× baseline "+(result.metrics.loadUnit==="minutes"?"durasi":"volume"))+(result.label==="Ultra"&&result.metrics.elevationGain>0?" · elevasi "+Math.round(result.metrics.elevationGain)+" m":"")+"</span></div>";
  if(result.blockers.length)html+="<div class='ex'><b>Yang masih menghambat progresi</b>"+result.blockers.map(function(x){return "<span>• "+x+"</span>";}).join("")+"</div>";
  html+="<div class='src'>Progresi dievaluasi setiap minggu, bukan kewajiban menaikkan beban. Rekomendasi tidak mengubah program tersimpan. Ultra dinilai terutama dari durasi/time-on-feet dan elevasi bila tersedia; kilometer bukan satu-satunya ukuran. Ambang ini heuristik pemantauan, bukan jaminan bebas cedera.</div></section>";
  return html;
 }
 global.AdaptiveProgression={evaluate:evaluate,render:render,profiles:PROFILES};
})(window);
