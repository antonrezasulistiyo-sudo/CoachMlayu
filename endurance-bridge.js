/* CoachMlayu Endurance Bridge
 * Temporary aerobic-maintenance menu before the formal training block.
 * Adaptive guardrails use subjective check-in and Garmin activity feedback.
 */
(function(global){
  "use strict";
  function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function dayKey(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
  function parseDate(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(String(s||"")))return null;var p=s.split("-"),d=new Date(+p[0],+p[1]-1,+p[2]);return dayKey(d)===s?d:null;}
  function isRun(a){var t=a&&a.activityType||{},k=String(t.typeKey||t.typeName||t.sportType||"").toLowerCase();return /run|trail|treadmill/.test(k);}
  function render(data){
    data=data||{};
    var today=new Date();today.setHours(0,0,0,0);
    var start=parseDate(data.blockStart),daysLeft=start?Math.ceil((start-today)/86400000):null;
    var check=data.checkin||{},activities=(data.activities||[]).filter(isRun).slice().sort(function(a,b){return String(b.startTimeLocal||b.startTimeGMT||"").localeCompare(String(a.startTimeLocal||a.startTimeGMT||""));});
    var feedback=data.feedback||{},latest=activities[0]||null,id=latest?String(latest.activityId||latest.activityIdPk||latest.id||""):"",f=id?feedback[id]||{}:{},g=latest&&latest.garminSelfEvaluation||{};
    function val(x){return x===null||x===undefined||x===""||!isFinite(Number(x))?null:Number(x);}
    var pains=[val(check.pain),val(check.painDuring),val(check.painAfter),val(f.painDuring),val(f.painAfter)].filter(function(x){return x!==null;});
    var pain=pains.length?Math.max.apply(null,pains):null,fatigue=val(check.fatigue),sleep=val(check.sl),rpe=g.available&&g.evaluated?val(g.rpe):null;
    var weak=g.available&&g.evaluated&&/^(sangat lemah|lemah)$/i.test(String(g.feeling||""));
    var coach=global.CoachIntelligence&&typeof global.CoachIntelligence.analyze==="function"?global.CoachIntelligence.analyze({activities:activities,feedback:feedback,checkin:check,recoverySources:data.recoverySources||{},syncedAt:data.syncedAt||null}):null;
    var stop=(pain!==null&&pain>=4)||(fatigue!==null&&fatigue>=8)||(coach&&coach.action==="REST");
    var modify=!stop&&((pain!==null&&pain>=2)||(fatigue!==null&&fatigue>=6)||(sleep!==null&&sleep>0&&sleep<5.5)||(rpe!==null&&rpe>=8)||weak||(coach&&coach.action==="MODIFY"));
    var nearStart=daysLeft!==null&&daysLeft>=0&&daysLeft<=7;
    var mode=stop?"REST":modify?"MODIFY":"MAINTAIN";
    var title=stop?"Tunda lari sementara":modify?"Endurance ringan · turunkan durasi":"Endurance maintenance · pertahankan konsistensi";
    var note=stop
      ?"Nyeri atau kelelahan melewati ambang pemantauan. Tidak ada sesi lari/long run; pilih istirahat. Jalan santai hanya bila tidak nyeri dan pola berjalan normal."
      :modify
      ?"Menu tetap menjaga rutinitas aerobik, tetapi durasi dipangkas dan tidak ada strides/tempo. Lari hanya bila berjalan normal, nyeri tidak meningkat, dan pemanasan terasa nyaman. Hentikan bila gejala bertambah."
      :"Lima sesi easy dengan satu long run santai. Tidak ada interval atau tempo selama fase transisi; tujuan utamanya menjaga aerobic base tanpa mengejar mileage.";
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
    if(modify){
      schedule.forEach(function(x){if(x.mins>0)x.mins=Math.round(x.mins*.75);});
      var sun=schedule.filter(function(x){return x.day===0;})[0];sun.mins=Math.min(sun.mins,60);sun.desc="Long easy dipangkas; hanya bila nyeri tidak meningkat dan pemanasan nyaman";
      schedule.filter(function(x){return x.day===4;})[0].desc="Easy pendek + Strength B hanya bila kaki nyaman; tanpa strides";
    }
    if(stop){
      schedule.forEach(function(x){if(x.mins>0){x.type="REST / WALK";x.mins=0;x.desc="Tidak berlari. Istirahat; jalan 10–20 menit hanya bila bebas nyeri dan berjalan normal."; }});
    }
    if(nearStart&&!stop){
      schedule.forEach(function(x){if(x.mins>0)x.mins=Math.round(x.mins*.85);});
    }
    var h="<section class='card' style='margin-top:14px;border-color:var(--ac)'><h3>Endurance Bridge · fase sebelum training block</h3>";
    h+="<div class='mu'>Menu sementara untuk menjaga aerobic base. Tidak menggantikan atau mengubah program utama 16 minggu.</div>";
    h+="<div class='warn "+(stop?"bad":modify?"":"ok")+"'><b>"+esc(mode)+" · "+esc(title)+"</b><br>"+esc(note)+"</div>";
    if(start){
      h+="<div class='ex'><b>Mulai training block · "+esc(data.blockStart)+"</b><span>"+(daysLeft>0?"Tersisa "+daysLeft+" hari menuju training block.":daysLeft===0?"Training block dimulai hari ini. Gunakan program utama.":"Tanggal mulai sudah lewat. Gunakan program utama dan perbarui tanggal bila jadwal berubah.")+"</span></div>";
    }else{
      h+="<div class='ex'><b>Tanggal mulai training block belum diisi</b><span>Menu endurance ini tetap aktif sampai tanggal mulai ditentukan di tab Profil.</span></div>";
    }
    var active= start&&daysLeft<=0;
    if(!active){
      h+="<h3 style='margin-top:16px'>Menu 7 hari ke depan</h3>";
      var todayDay=today.getDay();
      schedule.forEach(function(x){
        var offset=(x.day-todayDay+7)%7,d=new Date(today);d.setDate(d.getDate()+offset);
        var dateLabel=String(d.getDate()).padStart(2,"0")+"/"+String(d.getMonth()+1).padStart(2,"0");
        var detail=x.mins>0?(x.mins+" menit · "+x.desc):x.desc;
        h+="<div class='ex'><b>"+esc(x.name)+" · "+dateLabel+" · "+esc(x.type)+"</b><span>"+esc(detail)+"</span></div>";
      });
      h+="<div class='src'>Panduan intensitas: easy berbasis percakapan dan RPE sekitar 2–4/10. Adaptasi memakai check-in, nyeri per aktivitas, RPE/Feeling Garmin, serta tren tidur, HRV, Resting HR, dan beban bila sampelnya cukup. HR easy/long run mengikuti zona pribadi Garmin; jangan memaksa pace. Bila dua minggu berturut-turut stabil tanpa nyeri dan respons latihan baik, durasi dapat dinaikkan sedikit—bukan otomatis.</div>";
    }else{
      h+="<div class='warn ok'>Fase bridge selesai. Mulai ikuti program utama pada tab Program.</div>";
    }
    if(latest)h+="<div class='src'>Sinyal terakhir yang terbaca: "+esc(String(latest.startTimeLocal||latest.startTimeGMT||"").slice(0,10))+" · RPE "+(rpe===null?"belum tersedia":esc(rpe+"/10"))+" · Feeling "+esc(g.feeling||"belum tersedia")+" · nyeri tertinggi "+(pain===null?"belum diisi":esc(pain+"/10"))+".</div>";
    h+="<div class='src'>Aturan adaptasi: nyeri ≥4/10 atau kelelahan ≥8/10 menunda lari; sinyal moderat memangkas durasi sekitar 25% dan meniadakan intensitas. Ini heuristik pemantauan, bukan diagnosis. Strength kaki hanya dilakukan bila gerak nyaman dan tidak memperburuk gejala.</div></section>";
    return h;
  }
  global.EnduranceBridge={render:render};
})(window);
