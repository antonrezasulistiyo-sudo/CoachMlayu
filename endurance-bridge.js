/* CoachMlayu Endurance Bridge
 * Temporary aerobic-maintenance menu before the formal training block.
 * Progression is earned from complete, explicitly recorded stable weeks.
 */
(function(global){
  "use strict";
  function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function dayKey(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
  function parseDate(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(String(s||"")))return null;var p=s.split("-"),d=new Date(+p[0],+p[1]-1,+p[2]);return dayKey(d)===s?d:null;}
  function isRun(a){var types=[a&&a.activityType,a&&a.activityTypeDTO,a&&a.activityTypeDto,a&&a.sportTypeDTO],keys=[];types.forEach(function(t){if(typeof t==="string")keys.push(t);else if(t&&typeof t==="object")keys.push(t.typeKey,t.typeName,t.sportType,t.name);});keys.push(a&&a.activityTypeKey,a&&a.sportTypeKey,a&&a.sportType);return keys.some(function(v){return /run|trail|treadmill/i.test(String(v||""));});}
  function activityId(a){return String(a&&(a.activityId||a.activityIdPk||a.id)||"");}
  function dateOf(a){var s=String(a&&(a.startTimeLocal||a.startTimeGMT||a.startTime)||"").slice(0,10);return parseDate(s);}
  function num(v){return v===null||v===undefined||v===""||!isFinite(Number(v))?null:Number(v);}
  function targetHtml(item,data,adaptiveAction){
    if(!item||!item.mins||!global.WorkoutGuidance)return "";
    var t=global.WorkoutGuidance.build({kind:global.WorkoutGuidance.classify(item.type,item.desc,"bridge"),paces:data.paces||{},hrZones:data.hrZones||null,hrSource:data.hrSource||"zona HR tersimpan",adaptiveAction:adaptiveAction||"MAINTAIN"});
    return "<div class='target-line'><b>Target sesi</b><span>Pace: "+esc(t.pace)+" · HR: "+esc(t.hr)+" ("+esc(t.hrSource)+") · RPE: "+esc(t.rpe)+"</span><span>"+esc(t.cue)+"</span></div>";
  }
  function mondayOf(d){var x=new Date(d);x.setHours(0,0,0,0);x.setDate(x.getDate()-((x.getDay()+6)%7));return x;}
  function stableWeekReview(activities,feedback,today){
    var monday=mondayOf(today),weeks=[],byKey={};
    for(var i=1;i<=8;i++){var start=new Date(monday);start.setDate(start.getDate()-i*7);var key=dayKey(start);byKey[key]={start:start,runs:[],km:0};weeks.push(byKey[key]);}
    (activities||[]).filter(isRun).forEach(function(a){
      var d=dateOf(a);if(!d||d>=monday)return;
      var start=mondayOf(d),w=byKey[dayKey(start)];if(!w)return;
      w.runs.push(a);w.km+=(Number(a.distance)||0)/1000;
    });
    weeks.sort(function(a,b){return b.start-a.start;});
    var stable=0,review=[];
    for(var j=0;j<weeks.length;j++){
      var w=weeks[j],prior=weeks[j+1],painComplete=true,painMax=0,painMissing=0,rpes=[],weak=false;
      w.runs.forEach(function(a){
        var f=feedback[activityId(a)]||{},pd=num(f.painDuring),pa=num(f.painAfter),g=a.garminSelfEvaluation||{};
        if(pd===null||pa===null){painComplete=false;painMissing++;}
        else painMax=Math.max(painMax,pd,pa);
        if(g.available&&g.evaluated&&g.rpe!=null)rpes.push(Number(g.rpe));
        if(g.available&&g.evaluated&&/^(sangat lemah|lemah)$/i.test(String(g.feeling||"")))weak=true;
      });
      var rpeMean=rpes.length?rpes.reduce(function(s,x){return s+x;},0)/rpes.length:null;
      var enoughRuns=w.runs.length>=3,enoughRpe=rpes.length>=2;
      var painOk=painComplete&&painMax<=1,rpeOk=enoughRpe&&rpeMean<=5,feelingOk=!weak;
      var volumeComparable=!!(prior&&prior.km>0),volumeStable=volumeComparable&&w.km<=prior.km*1.10;
      var blockers=[];
      if(!enoughRuns)blockers.push("butuh minimal 3 lari (tercatat "+w.runs.length+")");
      if(!painComplete)blockers.push("catatan nyeri belum lengkap pada "+painMissing+" dari "+w.runs.length+" lari");
      else if(painMax>1)blockers.push("nyeri tertinggi "+painMax+"/10, batas progresi 1/10");
      if(!enoughRpe)blockers.push("Self Evaluation terbaca pada "+rpes.length+" lari; butuh minimal 2");
      else if(rpeMean>5)blockers.push("RPE rata-rata "+rpeMean.toFixed(1)+"/10, batas 5/10");
      if(weak)blockers.push("ada Feeling Garmin lemah/sangat lemah");
      if(!volumeComparable)blockers.push("volume minggu pembanding belum tersedia");
      else if(!volumeStable)blockers.push("volume naik lebih dari 10% dibanding minggu sebelumnya");
      var ok=enoughRuns&&painOk&&rpeOk&&feelingOk&&volumeStable;
      review.push({week:dayKey(w.start),runs:w.runs.length,km:w.km,ok:ok,painMissing:painMissing,painMax:painMax,rpeCount:rpes.length,rpeMean:rpeMean,weak:weak,priorKm:prior?prior.km:null,volumeStable:volumeStable,blockers:blockers});
      if(j===0&&!ok)break;
      if(ok)stable++;else break;
    }
    return {stableWeeks:stable,review:review,latest:review[0]||null};
  }
  function completedWeekLoad(activities,today){
    var end=mondayOf(today),start=new Date(end);start.setDate(start.getDate()-7);
    var priorStart=new Date(start);priorStart.setDate(priorStart.getDate()-21);
    var current={runs:0,km:0,minutes:0},prior={runs:0,km:0,minutes:0};
    (activities||[]).filter(isRun).forEach(function(a){
      var d=dateOf(a);if(!d)return;
      var km=(Number(a.distance)||0)/1000;
      var seconds=Number(a.duration||a.elapsedDuration||0);
      var target=d>=start&&d<end?current:d>=priorStart&&d<start?prior:null;
      if(target){target.runs++;target.km+=km;if(isFinite(seconds)&&seconds>0)target.minutes+=seconds/60;}
    });
    var priorWeeklyKm=prior.km/3,ratio=priorWeeklyKm>0?current.km/priorWeeklyKm:null;
    return {weekStart:dayKey(start),runs:current.runs,km:current.km,minutes:current.minutes,priorRuns:prior.runs,priorKm:prior.km,priorWeeklyKm:priorWeeklyKm,ratio:ratio};
  }
  function currentWeekLoad(activities,today){
    var start=mondayOf(today),end=new Date(start);end.setDate(end.getDate()+7);
    var out={weekStart:dayKey(start),runs:0,km:0,minutes:0};
    (activities||[]).filter(isRun).forEach(function(a){
      var d=dateOf(a);if(!d||d<start||d>=end)return;
      out.runs++;out.km+=(Number(a.distance)||0)/1000;
      var sec=Number(a.duration||a.elapsedDuration||0);if(isFinite(sec)&&sec>0)out.minutes+=sec/60;
    });
    return out;
  }
  function render(data){
    data=data||{};
    var today=data.today?parseDate(data.today):new Date();today.setHours(0,0,0,0);
    var start=parseDate(data.blockStart),daysLeft=start?Math.ceil((start-today)/86400000):null;
    var check=data.checkin||{},allActivities=Array.isArray(data.activities)?data.activities:[],hasSnapshot=!!data.syncedAt,activities=allActivities.filter(isRun).slice().sort(function(a,b){return String(b.startTimeLocal||b.startTimeGMT||"").localeCompare(String(a.startTimeLocal||a.startTimeGMT||""));});
    var feedback=data.feedback||{},latest=activities[0]||null,id=latest?activityId(latest):"",f=id?feedback[id]||{}:{},g=latest&&latest.garminSelfEvaluation||{};
    var pains=[num(check.pain),num(check.painDuring),num(check.painAfter),num(f.painDuring),num(f.painAfter)].filter(function(x){return x!==null;});
    var pain=pains.length?Math.max.apply(null,pains):null,fatigue=num(check.fatigue),sleep=num(check.sl),rpe=g.available&&g.evaluated?num(g.rpe):null;
    var weak=g.available&&g.evaluated&&/^(sangat lemah|lemah)$/i.test(String(g.feeling||""));
    var coach=global.CoachIntelligence&&typeof global.CoachIntelligence.analyze==="function"?global.CoachIntelligence.analyze({activities:activities,feedback:feedback,checkin:check,recoverySources:data.recoverySources||{},syncedAt:data.syncedAt||null}):null;
    var stop=(pain!==null&&pain>=4)||(fatigue!==null&&fatigue>=8)||(coach&&coach.action==="REST");
    var modify=!stop&&((pain!==null&&pain>=2)||(fatigue!==null&&fatigue>=6)||(sleep!==null&&sleep>0&&sleep<5.5)||(rpe!==null&&rpe>=8)||weak||(coach&&coach.action==="MODIFY"));
    var nearStart=daysLeft!==null&&daysLeft>=0&&daysLeft<=7;
    var stable=stableWeekReview(activities,feedback,today);
    var progression=global.AdaptiveProgression&&typeof global.AdaptiveProgression.evaluate==="function"?global.AdaptiveProgression.evaluate({distance:"bridge",today:dayKey(today),activities:activities,feedback:feedback,checkin:check,stableWeeks:stable.stableWeeks}):null;
    if(progression&&progression.action==="REST")stop=true;
    if(progression&&progression.action==="MODIFY")modify=true;
    var load=completedWeekLoad(activities,today),loadHigh=load.ratio!==null&&load.ratio>1.10;
    var progressionPct=progression&&progression.action==="PROGRESS"&&!stop&&!modify?progression.deltaPercent:0;
    var mode=stop?"REST":modify?"MODIFY":progressionPct?"PROGRESS":"MAINTAIN";
    var title=stop?"Tunda lari sementara":modify?"Endurance ringan · turunkan durasi":progressionPct?"Endurance progresif · naik bertahap":"Endurance maintenance · pertahankan konsistensi";
    var note=stop
      ?"Nyeri atau kelelahan melewati ambang pemantauan. Tidak ada sesi lari/long run; pilih istirahat. Jalan santai hanya bila tidak nyeri dan pola berjalan normal."
      :modify
      ?"Menu tetap menjaga rutinitas aerobik, tetapi durasi dipangkas dan tidak ada strides/tempo. Lari hanya bila berjalan normal, nyeri tidak meningkat, dan pemanasan terasa nyaman. Hentikan bila gejala bertambah."
      :progressionPct
      ?"Minggu lengkap memenuhi kriteria progresi. Kandidat durasi naik "+progressionPct+"% dari menu dasar; tetap seluruhnya easy, tanpa interval atau tempo."
      :"Pertahankan aerobic base dengan lima sesi easy ringan. Evaluasi progresi setiap minggu; data nyeri yang kosong tidak dianggap nol.";
    if(nearStart&&!stop){note+=" Training block dimulai dalam 7 hari, jadi volume bridge diturunkan agar masuk ke blok utama dengan segar.";}
    var schedule=[
      {day:1,name:"Senin",type:"REST",mins:0,desc:"Istirahat penuh atau mobilitas ringan"},
      {day:2,name:"Selasa",type:"EASY",mins:40,desc:"Easy aerobic · napas terkendali, bisa ngobrol"},
      {day:3,name:"Rabu",type:"RECOVERY",mins:35,desc:"Recovery easy + Strength A ringan"},
      {day:4,name:"Kamis",type:"AEROBIC",mins:45,desc:"Easy aerobic + Strength B ringan"},
      {day:5,name:"Jumat",type:"REST",mins:0,desc:"Istirahat penuh"},
      {day:6,name:"Sabtu",type:"EASY",mins:30,desc:"Easy santai, tanpa mengejar pace"},
      {day:0,name:"Minggu",type:"LONG EASY",mins:85,desc:"Long run easy, jaga HR dan effort tetap terkendali"}
    ];
    if(progressionPct&&!modify&&!stop)schedule.forEach(function(x){if(x.mins>0)x.mins=Math.round(x.mins*(1+progressionPct/100));});
    if(loadHigh&&!stop)schedule.forEach(function(x){if(x.mins>0)x.mins=Math.round(x.mins*.90);});
    if(modify){
      schedule.forEach(function(x){if(x.mins>0)x.mins=Math.round(x.mins*.75);});
      var sun=schedule.filter(function(x){return x.day===0;})[0];sun.mins=Math.min(sun.mins,loadHigh?55:60);sun.desc="Long easy dipangkas; hanya bila nyeri tidak meningkat dan pemanasan nyaman";
      schedule.filter(function(x){return x.day===4;})[0].desc="Easy pendek + Strength B hanya bila kaki nyaman; tanpa strides";
    }
    var reduceFrequency=modify&&((pain!==null&&pain>=2)||(fatigue!==null&&fatigue>=6)||loadHigh);
    if(reduceFrequency){
      var thu=schedule.filter(function(x){return x.day===4;})[0];
      thu.type="REST / MOBILITY";thu.mins=0;thu.desc="Satu hari tanpa lari untuk menurunkan beban; mobilitas ringan hanya bila nyaman.";
    }
    if(stop){
      schedule.forEach(function(x){if(x.mins>0){x.type="REST / WALK";x.mins=0;x.desc="Tidak berlari. Istirahat; jalan 10–20 menit hanya bila bebas nyeri dan berjalan normal."; }});
    }
    if(nearStart&&!stop)schedule.forEach(function(x){if(x.mins>0)x.mins=Math.round(x.mins*.85);});
    var h="<section class='card' style='margin-top:14px;border-color:var(--ac)'><h3>Endurance Bridge · fase sebelum training block</h3>";
    h+="<div class='mu'>Menu sementara untuk menjaga aerobic base. Tidak menggantikan atau mengubah program utama 16 minggu.</div>";
    h+="<div class='warn "+(stop?"bad":modify?"":"ok")+"'><b>"+esc(mode)+" · "+esc(title)+"</b><br>"+esc(note)+"</div>";
    h+="<details id='panel-bridge-details' class='compact-panel'><summary><b>Detail Endurance Bridge</b><span class='mu'>Beban, kalender, audit & progresi</span></summary>";
    if(start)h+="<div class='ex'><b>Mulai training block · "+esc(data.blockStart)+"</b><span>"+(daysLeft>0?"Tersisa "+daysLeft+" hari menuju training block.":daysLeft===0?"Training block dimulai hari ini. Gunakan program utama.":"Tanggal mulai sudah lewat. Gunakan program utama dan perbarui tanggal bila jadwal berubah.")+"</span></div>";
    else h+="<div class='ex'><b>Tanggal mulai training block belum diisi</b><span>Menu endurance ini tetap aktif sampai tanggal mulai ditentukan di tab Profil.</span></div>";
    var active=start&&daysLeft<=0;
    if(!active){
      var weekNow=currentWeekLoad(activities,today);
      if(!hasSnapshot){
        h+="<div class='warn'>Data aktivitas Garmin belum disinkronkan pada perangkat ini. Tekan Sinkronisasi Garmin di Profil agar beban dan realisasi mingguan dihitung dari aktivitas terbaru.</div>";
      }else if(!activities.length){
        h+="<div class='warn'>Snapshot Garmin tersimpan, tetapi belum ada aktivitas lari yang dikenali dalam data 90 hari. Statistik beban tidak ditampilkan sebagai nol agar tidak menyesatkan. Sinkronkan ulang dan periksa jenis aktivitas Garmin.</div>";
      }else{
        var syncDate=new Date(data.syncedAt),syncLabel=isNaN(syncDate.getTime())?"waktu tidak tersedia":syncDate.toLocaleString("id-ID");
        h+="<div class='src'>Sinkronisasi Garmin terakhir: "+esc(syncLabel)+" · "+activities.length+" aktivitas lari tersimpan.</div>";
        h+="<div class='ex'><b>Beban aktual · minggu lengkap "+esc(load.weekStart)+"</b><span>"+load.runs+" lari · "+load.km.toFixed(1)+" km"+(load.priorWeeklyKm>0?" · pembanding 3 minggu "+load.priorWeeklyKm.toFixed(1)+" km/minggu · rasio "+load.ratio.toFixed(2)+"×":" · data pembanding belum cukup")+". "+(loadHigh?"Beban naik >10%; menu dipangkas.":"Tidak terdeteksi lonjakan >10% dari pembanding.")+"</span></div>";
        h+="<div class='ex'><b>Realisasi minggu berjalan · "+esc(weekNow.weekStart)+"</b><span>"+weekNow.runs+" sesi Garmin · "+weekNow.km.toFixed(1)+" km"+(weekNow.minutes>0?" · "+Math.round(weekNow.minutes)+" menit":"")+". Menu yang sudah dikerjakan tidak akan dijadwalkan ulang.</span></div>";
      }
      h+="<h3 style='margin-top:16px'>Kalender adaptif · 7 hari ke depan</h3>";
      var todayDay=today.getDay();
      var calendar=schedule.map(function(x){return {item:x,offset:(x.day-todayDay+7)%7};}).sort(function(a,b){return a.offset-b.offset;});
      calendar.forEach(function(entry){
        var x=entry.item,offset=entry.offset,d=new Date(today);d.setDate(d.getDate()+offset);
        var key=dayKey(d),dateLabel=String(d.getDate()).padStart(2,"0")+"/"+String(d.getMonth()+1).padStart(2,"0");
        var done=activities.filter(function(a){var ad=dateOf(a);return ad&&dayKey(ad)===key;});
        var detail;
        if(done.length){
          var kmDone=done.reduce(function(sum,a){return sum+(Number(a.distance)||0)/1000;},0);
          var minsDone=done.reduce(function(sum,a){return sum+((Number(a.duration||a.elapsedDuration||0)||0)/60);},0);
          var evals=done.map(function(a){return a.garminSelfEvaluation||{};}).filter(function(g){return g.available&&g.evaluated;});
          var rpeVals=evals.map(function(g){return num(g.rpe);}).filter(function(v){return v!==null;});
          var feelings=evals.map(function(g){return g.feeling;}).filter(Boolean);
          var painVals=[];
          done.forEach(function(a){var fb=feedback[activityId(a)]||{};[num(fb.painDuring),num(fb.painAfter)].forEach(function(v){if(v!==null)painVals.push(v);});});
          detail="Aktivitas tercatat Garmin · "+kmDone.toFixed(2)+" km"+(minsDone>0?" · "+Math.round(minsDone)+" menit":"")+(rpeVals.length?" · RPE "+(rpeVals.reduce(function(a,b){return a+b;},0)/rpeVals.length).toFixed(1)+"/10":" · RPE belum tersedia")+(feelings.length?" · Feeling "+feelings.join(", "):"")+(painVals.length?" · Nyeri tercatat "+Math.max.apply(null,painVals)+"/10":" · nyeri belum diinput")+". Sesi rencana hari ini ditandai selesai; jangan menggandakan latihan.";
          h+="<div class='ex'><b>"+esc(x.name)+" · "+dateLabel+" · SELESAI · GARMIN</b><span>"+esc(detail)+"</span></div>";
        }else{
          detail=x.mins>0?(x.mins+" menit · "+x.desc):x.desc;
          h+="<div class='ex'><b>"+esc(x.name)+" · "+dateLabel+" · "+esc(x.type)+"</b><span>"+esc(detail)+"</span>"+targetHtml(x,data,stop?"REST":modify?"MODIFY":progressionPct?"PROGRESS":"MAINTAIN")+"</div>";
        }
      });
      h+="<div class='ex'><b>Frekuensi menu adaptif</b><span>"+(reduceFrequency?"4 sesi lari minggu ini; satu sesi diganti istirahat karena sinyal nyeri/kelelahan/beban.":stop?"Tidak ada sesi lari sampai sinyal membaik.":"Maksimal 5 sesi easy sesuai respons dan beban aktual.")+"</span></div>";
      if(activities.length){
        var audit=stable.latest;
        if(audit){
          var auditText=audit.runs+" lari · "+audit.km.toFixed(1)+" km. "+(audit.ok?"Semua syarat minggu ini lolos.":"Belum lolos: "+audit.blockers.join("; ")+".");
          h+="<div class='ex'><b>Audit minggu terakhir · mulai "+esc(audit.week)+"</b><span>"+esc(auditText)+"</span></div>";
        }
        h+="<div class='ex'><b>Progresi mingguan · "+(progression?progression.action:"belum tersedia")+"</b><span>"+(progression&&progression.action==="PROGRESS"?"Minggu lengkap lolos audit. Kandidat kenaikan durasi +"+progression.deltaPercent+"%; hanya easy dan satu variabel.":progression&&progression.blockers.length?"Belum ada kenaikan: "+progression.blockers.join("; ")+".":"Progresi tidak diberikan dari data yang belum cukup.")+"</span></div>";
      }else{
        h+="<div class='ex'><b>Audit dan progresi</b><span>Belum dapat dihitung karena aktivitas lari Garmin belum tersedia. Tidak ada progresi yang diberikan dari data kosong.</span></div>";
      }
      h+="<div class='src'>Panduan intensitas: easy berbasis percakapan dan RPE sekitar 2–4/10. Gunakan zona HR pribadi sebagai batas atas, bukan target pace. Progresi hanya berlaku bila data lengkap; bila ada data nyeri kosong, sistem menahan kenaikan. Bila gejala muncul, turunkan durasi atau istirahat.</div>";
    }else h+="<div class='warn ok'>Fase bridge selesai. Mulai ikuti program utama pada tab Program.</div>";
    if(latest)h+="<div class='src'>Sinyal terakhir yang terbaca: "+esc(String(latest.startTimeLocal||latest.startTimeGMT||"").slice(0,10))+" · RPE "+(rpe===null?"belum tersedia":esc(rpe+"/10"))+" · Feeling "+esc(g.feeling||"belum tersedia")+" · nyeri tertinggi "+(pain===null?"belum diisi":esc(pain+"/10"))+".</div>";
    h+="<div class='src'>Aturan keselamatan: nyeri ≥4/10 atau kelelahan ≥8/10 menunda lari; sinyal moderat memangkas durasi sekitar 25% dan meniadakan intensitas. Ini heuristik pemantauan, bukan diagnosis. Strength kaki hanya dilakukan bila gerak nyaman dan tidak memperburuk gejala.</div></details></section>";
    return h;
  }
  global.EnduranceBridge={render:render,reviewStableWeeks:stableWeekReview,isRun:isRun,summarizeLoads:function(activities,today){return {completed:completedWeekLoad(activities,today),current:currentWeekLoad(activities,today)};}};
})(window);