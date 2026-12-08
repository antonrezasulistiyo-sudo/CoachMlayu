/* CoachMlayu Adaptive Training Intelligence v2
 * Explainable, conservative monitoring from Garmin, Self Evaluation,
 * activity-linked pain feedback and daily check-in. Not a diagnosis.
 */
(function(global){
  "use strict";
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function num(o,keys){for(var i=0;i<keys.length;i++){var v=o&&o[keys[i]];if(v!==null&&v!==undefined&&v!==""&&isFinite(Number(v)))return Number(v);}return null;}
  function idOf(a){return String(a&&(a.activityId||a.activityIdPk||a.id)||"");}
  function dateText(a){return String(a&&(a.startTimeLocal||a.startTimeGMT||a.startTime||a.calendarDate)||"");}
  function dateKey(a){return dateText(a).slice(0,10);}
  function isRun(a){
      if(global.EnduranceBridge&&typeof global.EnduranceBridge.isRun==="function")return global.EnduranceBridge.isRun(a);
      var types=[a&&a.activityType,a&&a.activityTypeDTO,a&&a.activityTypeDto,a&&a.sportTypeDTO],keys=[];
      types.forEach(function(t){if(typeof t==="string")keys.push(t);else if(t&&typeof t==="object")keys.push(t.typeKey,t.typeName,t.sportType,t.name);});
      keys.push(a&&a.activityTypeKey,a&&a.sportTypeKey,a&&a.sportType);
      return keys.some(function(v){return /run|trail|treadmill/i.test(String(v||""));});
    }
  function parseDay(s){var p=String(s||"").slice(0,10).split("-");if(p.length!==3)return null;var d=new Date(+p[0],+p[1]-1,+p[2]);return isNaN(d.getTime())?null:d;}
  function dayStart(d){return new Date(d.getFullYear(),d.getMonth(),d.getDate());}
  function mean(a){return a.length?a.reduce(function(s,x){return s+x;},0)/a.length:null;}
  function median(a){if(!a.length)return null;var x=a.slice().sort(function(a,b){return a-b;}),m=Math.floor(x.length/2);return x.length%2?x[m]:(x[m-1]+x[m])/2;}
  function rows(source,key){
    if(Array.isArray(source))return source;
    if(source&&source.data&&source.data!==source)return rows(source.data,key);
    if(source&&Array.isArray(source[key]))return source[key];
    return [];
  }
  function recoveryReview(sources){
    sources=sources||{};
    var today=dayStart(new Date()),recentCut=new Date(today);recentCut.setDate(recentCut.getDate()-6);
    var priorCut=new Date(today);priorCut.setDate(priorCut.getDate()-27);
    function dated(list,mapper){return list.map(function(x){return {date:parseDay(x.calendarDate||x.date||x.startTimeLocal||x.startTimeGMT),value:mapper(x)};}).filter(function(x){return x.date&&x.value!=null&&isFinite(x.value)&&x.date<=today;});}
    var h=dated(rows(sources.hrv,"hrvSummaries"),function(x){return num(x,["lastNightAvg","lastNightAverage"]);});
    var sleepRows=rows(sources.sleep,"dailySleepDTO");
    if(!sleepRows.length)sleepRows=rows(sources.sleep,"sleepSummaries");
    var sl=dated(sleepRows,function(x){var v=num(x,["sleepTimeSeconds"]);return v==null?null:v/3600;});
    var rhPrimary=dated(rows(sources.dailySummary,"dailySummaries"),function(x){return num(x,["restingHeartRate","restingHeartRateInBeatsPerMinute","restingHR"]);});
    var rhFallback=dated(rows(sources.heartRateDaily,"dailyHeartRateDTO"),function(x){return num(x,["restingHeartRate","restingHeartRateInBeatsPerMinute","restingHR"]);});
    var rhByDate={};
    rhPrimary.forEach(function(x){rhByDate[x.date.getTime()]=x;});
    rhFallback.forEach(function(x){if(!rhByDate[x.date.getTime()])rhByDate[x.date.getTime()]=x;});
    var rh=Object.keys(rhByDate).map(function(k){return rhByDate[k];});
    function split(a){return {recent:a.filter(function(x){return x.date>=recentCut;}).map(function(x){return x.value;}),prior:a.filter(function(x){return x.date<recentCut&&x.date>=priorCut;}).map(function(x){return x.value;})};}
    var hp=split(h),sp=split(sl),rp=split(rh);
    return {
      hrv:hp.recent.length>=4?mean(hp.recent):null,hrvN:hp.recent.length,
      hrvBase:hp.prior.length>=7?median(hp.prior):null,hrvBaseN:hp.prior.length,
      sleep:sp.recent.length>=4?mean(sp.recent):null,sleepN:sp.recent.length,
      sleepBase:sp.prior.length>=7?median(sp.prior):null,sleepBaseN:sp.prior.length,
      rhr:rp.recent.length>=4?mean(rp.recent):null,rhrN:rp.recent.length,
      rhrBase:rp.prior.length>=7?median(rp.prior):null,rhrBaseN:rp.prior.length
    };
  }
  function activityReview(activities,feedback){
    var today=dayStart(new Date()),cut7=new Date(today);cut7.setDate(cut7.getDate()-6);
    var cut28=new Date(today);cut28.setDate(cut28.getDate()-27);
    var cut56=new Date(today);cut56.setDate(cut56.getDate()-55);
    var parsed=(Array.isArray(activities)?activities:[]).filter(isRun).map(function(a){
      var id=idOf(a),f=id&&feedback[id]||{},g=a.garminSelfEvaluation||{},d=parseDay(dateKey(a));
      var during=f.painDuring==null||f.painDuring===""?null:Number(f.painDuring);
      var after=f.painAfter==null||f.painAfter===""?null:Number(f.painAfter);
      var p=[during,after].filter(function(v){return v!=null&&isFinite(v);});
      var rpe=g.available&&g.evaluated&&g.rpe!=null?Number(g.rpe):null;
      var feeling=g.available&&g.evaluated?String(g.feeling||""):"";
      return {a:a,id:id,date:d,dateLabel:dateKey(a),km:(Number(a.distance)||0)/1000,rpe:rpe,feeling:feeling,during:during,after:after,pain:p.length?Math.max.apply(null,p):null};
    }).filter(function(x){return x.date&&x.date<=today;}).sort(function(a,b){
      var at=Date.parse(dateText(a.a))||a.date.getTime(),bt=Date.parse(dateText(b.a))||b.date.getTime();return bt-at;
    });
    var recent=parsed.filter(function(x){return x.date>=cut7;}),prior21=parsed.filter(function(x){return x.date<cut7&&x.date>=cut28;}),prev28=parsed.filter(function(x){return x.date>=cut56&&x.date<cut28;});
    var km7=recent.reduce(function(s,x){return s+x.km;},0),base=prior21.reduce(function(s,x){return s+x.km;},0)/3;
    var evals=parsed.filter(function(x){return x.rpe!=null||x.feeling;});
    var painRows=parsed.filter(function(x){return x.pain!=null;});
    var rpeRecent=evals.slice(0,3).filter(function(x){return x.rpe!=null;});
    var rpePrior=evals.slice(3,6).filter(function(x){return x.rpe!=null;});
    var weakRecent=evals.slice(0,3).filter(function(x){return /^(sangat lemah|lemah)$/i.test(x.feeling);}).length;
    var painRecent=painRows.slice(0,4);
    var rising= painRecent.length>=2 && painRecent[0].pain-painRecent[1].pain>=2;
    return {runs:parsed,latest:parsed[0]||null,km7:km7,baseline:base,loadRatio:base>0?km7/base:null,
      km28:recent.concat(prior21).reduce(function(s,x){return s+x.km;},0),
      kmPrev28:prev28.reduce(function(s,x){return s+x.km;},0),
      evals:evals,rpeRecent:rpeRecent,rpePrior:rpePrior,rpeMean:mean(rpeRecent.map(function(x){return x.rpe;})),
      rpePriorMean:mean(rpePrior.map(function(x){return x.rpe;})),weakRecent:weakRecent,
      painRows:painRows,painRecent:painRecent,risingPain:rising};
  }
  function analyze(data){
    data=data||{};var feedback=data.feedback||{},check=data.checkin||{};
    var a=activityReview(data.activities,feedback),r=recoveryReview(data.recoverySources);
    var painValues=[check.pain,check.painDuring,check.painAfter].filter(function(v){return v!==null&&v!==undefined&&v!==""&&isFinite(Number(v));}).map(Number);
    var painToday=painValues.length?Math.max.apply(null,painValues):null;
    var fatigue=num(check,["fatigue"]),sleepManual=num(check,["sl"]);
    var flags=[],stop=false,modify=false;
    function flag(level,code,message){flags.push({level:level,code:code,message:message});if(level==="stop")stop=true;else modify=true;}
    if(painToday!=null&&painToday>=4)flag("stop","pain-today","Check-in hari ini mencatat nyeri "+painToday+"/10.");
    else if(painToday!=null&&painToday>=2)flag("modify","pain-today","Nyeri check-in hari ini "+painToday+"/10; hindari sesi kualitas sampai membaik.");
    var latest=a.latest;
    if(latest&&latest.pain!=null&&latest.pain>=4)flag("stop","pain-session","Aktivitas terakhir mencatat nyeri hingga "+latest.pain+"/10.");
    else if(latest&&latest.pain!=null&&latest.pain>=2)flag("modify","pain-session","Aktivitas terakhir mencatat nyeri hingga "+latest.pain+"/10; pantau respons 24 jam.");
    if(a.risingPain)flag("modify","pain-trend","Nyeri aktivitas terbaru naik ≥2 poin dibanding aktivitas sebelumnya.");
    if(latest&&latest.during!=null&&latest.during>=2&&latest.after!=null&&latest.after>latest.during)flag("modify","pain-after","Nyeri setelah lari lebih tinggi daripada saat lari; periksa respons keesokan hari.");
    if(fatigue!=null&&fatigue>=8)flag("stop","fatigue","Kelelahan subjektif tinggi ("+fatigue+"/10).");
    else if(fatigue!=null&&fatigue>=6)flag("modify","fatigue","Kelelahan subjektif meningkat ("+fatigue+"/10).");
    if(check.rd==="t")flag("modify","readiness","Check-in kondisi dipilih lelah/nyeri.");
    if(sleepManual!=null&&sleepManual>0&&sleepManual<5.5)flag("modify","sleep-manual","Tidur terakhir kurang dari 5,5 jam.");
    if(r.sleep!=null&&r.sleep<6)flag("modify","sleep-trend","Rata-rata tidur Garmin 7 hari di bawah 6 jam ("+r.sleep.toFixed(1)+" jam).");
    if(r.hrv!=null&&r.hrvBase!=null&&r.hrvBase>0&&(r.hrv-r.hrvBase)/r.hrvBase<=-.2)flag("modify","hrv","HRV rata-rata 7 hari turun ≥20% dari median pribadi.");
    if(r.rhr!=null&&r.rhrBase!=null&&r.rhr-r.rhrBase>=8)flag("modify","rhr","Resting HR 7 hari naik ≥8 bpm dari median pribadi.");
    if(latest&&latest.rpe!=null&&latest.rpe>=8)flag("modify","rpe-latest","RPE Garmin pada aktivitas terakhir tinggi ("+latest.rpe+"/10).");
    else if(a.rpeRecent.length>=2&&a.rpeMean>=8)flag("modify","rpe-high","RPE rata-rata dua/tiga evaluasi terbaru tinggi ("+a.rpeMean.toFixed(1)+"/10).");
    if(a.rpeRecent.length>=3&&a.rpePrior.length>=2&&a.rpePriorMean!=null&&a.rpeMean-a.rpePriorMean>=2)flag("modify","rpe-trend","RPE tiga evaluasi terbaru naik ≥2 poin dibanding blok evaluasi sebelumnya.");
    if(a.weakRecent>=2)flag("modify","feeling","Feeling lemah muncul pada "+a.weakRecent+" dari tiga evaluasi Garmin terbaru.");
    if(a.loadRatio!=null&&a.loadRatio>=1.5)flag("modify","load-high","Volume 7 hari mencapai "+a.loadRatio.toFixed(2)+"× baseline tiga minggu; tinjau konteks, bukan prediksi cedera.");
    else if(a.loadRatio!=null&&a.loadRatio>=1.3)flag("modify","load-rise","Volume 7 hari meningkat ≥30% dari baseline tiga minggu.");
    var checkComplete=!!(check.rd&&painToday!=null&&fatigue!=null&&sleepManual!=null&&sleepManual>0);
    var syncTime=data.syncedAt?new Date(data.syncedAt).getTime():NaN;
    var syncAge=isFinite(syncTime)?Math.max(0,(Date.now()-syncTime)/3600000):Infinity;
    var next=data.nextSession||null,action,title,advice;
    if(stop){action="REST";title="Tunda sesi lari";advice="Jangan lakukan sesi lari terencana hari ini. Jangan mengganti sesi yang terlewat. Evaluasi gejala; cari pemeriksaan klinis bila nyeri berat, memburuk, bengkak, atau mengubah cara berjalan.";}
    else if(modify){action="MODIFY";title="Turunkan tuntutan sesi";advice="Tunda interval, tempo, dan long run berat. Pilih istirahat; easy sangat ringan hanya bila berjalan normal, nyeri tidak meningkat, dan pemanasan nyaman. Hentikan bila gejala bertambah; evaluasi ulang 24 jam.";}
    else if(!checkComplete){action="CHECK-IN";title="Lengkapi check-in";advice="Data belum cukup untuk menyatakan siap. Lengkapi tidur, kondisi subjektif, kelelahan, dan nyeri sebelum sesi berikutnya.";}
    else if(!isFinite(syncAge)||syncAge>36){action="SYNC";title="Sinkronkan Garmin";advice="Data Garmin belum tersinkron dalam 36 jam terakhir. Sinkronkan sebelum memakai rekomendasi penuh; jangan menaikkan intensitas sementara.";}
    else{action="PROCEED";title="Ikuti rencana dengan kontrol";advice="Tidak ada pemicu modifikasi pada data yang tersedia. Ikuti sesi sesuai rencana, tanpa menambah jarak/intensitas, dan ubah keputusan bila nyeri atau usaha terasa tidak wajar.";}
    return {action:action,title:title,advice:advice,flags:flags,checkComplete:checkComplete,next:next,
      load:a,recovery:r,painToday:painToday,fatigue:fatigue,sleepManual:sleepManual,latest:latest,syncAgeHours:syncAge};
  }
  function render(data){
    var x=analyze(data),a=x.load,r=x.recovery,color=x.action==="REST"?"bad":x.action==="PROCEED"?"ok":"";
    var h="<section class='card' style='margin-top:14px'><h3>Adaptive Training v2 · rekomendasi sesi</h3>";
    h+="<div class='warn "+color+"'><b>"+esc(x.action)+" · "+esc(x.title)+"</b><br>"+esc(x.advice)+"</div>";
    if(x.next)h+="<div class='ex'><b>Sesi terjadwal berikutnya · "+esc(x.next.day||"")+(x.next.type?" · "+esc(x.next.type):"")+"</b><span>"+esc(x.next.detail||"Jadwal tidak diubah otomatis.")+"</span></div>";
    h+="<details id='panel-adaptive-details' class='compact-panel'><summary><b>Analisis Garmin lebih lengkap</b><span class='mu'>RPE, nyeri, pemulihan & beban</span></summary>";
    h+="<div class='ex'><b>Adaptive review · "+a.runs.slice(0,4).length+" aktivitas terakhir</b>";
    if(!a.runs.length)h+="<span>Belum ada aktivitas lari. Sinkronkan Garmin untuk mulai membaca tren.</span>";
    a.runs.slice(0,4).forEach(function(q){
      var pain="nyeri "+(q.during==null?"—":q.during)+"/10 saat · "+(q.after==null?"—":q.after)+"/10 setelah";
      h+="<span>"+esc(q.dateLabel+" · "+(q.a.activityName||"Lari")+" · "+q.km.toFixed(2)+" km")+" — RPE "+(q.rpe==null?"—":esc(q.rpe+"/10"))+" · Feeling "+esc(q.feeling||"—")+" · "+esc(pain)+" </span>";
    });
    h+="</div>";
    h+="<div class='ex'><b>Respons usaha</b><span>RPE tiga evaluasi terbaru: "+(a.rpeMean==null?"belum cukup data":a.rpeMean.toFixed(1)+"/10")+" · pembanding: "+(a.rpePriorMean==null?"belum cukup data":a.rpePriorMean.toFixed(1)+"/10")+"</span><span>Feeling lemah: "+a.weakRecent+" dari tiga evaluasi terbaru · sampel evaluasi total "+a.evals.length+"</span></div>";
    h+="<div class='ex'><b>Respons nyeri</b><span>"+(a.painRecent.length? a.painRecent.length+" aktivitas memiliki catatan nyeri dalam riwayat yang terbaca":"Belum ada feedback nyeri; data kosong tidak dianggap nol")+(a.risingPain?" · tren naik ≥2 poin":"")+"</span></div>";
    h+="<div class='ex'><b>Pemulihan Garmin</b><span>Tidur 7 hari: "+(r.sleep==null?"belum cukup data":r.sleep.toFixed(1)+" jam")+" ("+r.sleepN+" catatan) · baseline median pribadi: "+(r.sleepBase==null?"belum cukup data":r.sleepBase.toFixed(1)+" jam")+"</span><span>HRV 7 hari: "+(r.hrv==null?"belum cukup data":r.hrv.toFixed(0)+" ms")+" · baseline median pribadi: "+(r.hrvBase==null?"belum cukup data":r.hrvBase.toFixed(0)+" ms")+"</span><span>Resting HR 7 hari: "+(r.rhr==null?"belum cukup data":r.rhr.toFixed(0)+" bpm")+" · baseline: "+(r.rhrBase==null?"belum cukup data":r.rhrBase.toFixed(0)+" bpm")+"</span></div>";
    var hrvContext=r.hrv!=null&&r.hrvBase!=null&&r.hrvBase>0?((r.hrv-r.hrvBase)/r.hrvBase*100):null;
    var sleepContext=r.sleep!=null&&r.sleepBase!=null?(r.sleep-r.sleepBase):null;
    h+="<div class='ex'><b>Interpretasi tren pemulihan</b><span>"+(hrvContext==null?"HRV: belum cukup data pembanding": "HRV "+(hrvContext>=0?"+":"")+hrvContext.toFixed(1)+"% terhadap baseline pribadi; "+(hrvContext>=5?"berada di atas":hrvContext<=-5?"berada di bawah":"relatif dekat dengan")+" baseline. HRV yang baik tidak otomatis berarti siap latihan.")+"</span><span>"+(sleepContext==null?"Tidur: belum cukup data pembanding pribadi": "Tidur "+(sleepContext>=0?"+":"")+(sleepContext*60).toFixed(0)+" menit terhadap baseline pribadi; "+(sleepContext<=-.5?"lebih rendah":sleepContext>=.5?"lebih tinggi":"relatif setara")+" dengan baseline.")+"</span><span>"+(r.rhr==null||r.rhrBase==null?"Resting HR: belum cukup data untuk dibandingkan dengan baseline.":"Resting HR "+(r.rhr-r.rhrBase>=0?"+":"")+(r.rhr-r.rhrBase).toFixed(0)+" bpm terhadap baseline pribadi.")+"</span></div>";
    h+="<div class='ex'><b>Beban lari</b><span>"+a.km7.toFixed(1)+" km dalam 7 hari · baseline tiga minggu: "+(a.baseline>0?a.baseline.toFixed(1)+" km/minggu":"belum cukup data")+(a.loadRatio!=null?" · rasio konteks "+a.loadRatio.toFixed(2)+"×":"")+"</span><span>Sinkronisasi Garmin: "+(isFinite(x.syncAgeHours)?x.syncAgeHours.toFixed(1)+" jam lalu":"belum tercatat")+"</span></div>";
    if(x.flags.length){h+="<div class='ex'><b>Alasan rekomendasi</b>";x.flags.forEach(function(f){h+="<span>• "+esc(f.message)+"</span>";});h+="</div>";}
    else h+="<div class='ex'><b>Alasan rekomendasi</b><span>Belum ada pemicu modifikasi dari sampel yang tersedia. Ini bukan jaminan bebas cedera atau bukti pemulihan penuh.</span></div>";
    h+="<div class='src'>Adaptive Training v2 menggabungkan RPE/Feeling Garmin, nyeri per ID aktivitas, tidur, HRV, Resting HR, check-in, dan beban aktual. Data kosong tidak dianggap nol. Ambang adalah heuristik pemantauan, bukan diagnosis, skor resmi Garmin, atau prediksi cedera. Sistem tidak mengubah jadwal atau target program secara otomatis.</div></details></section>";
    return h;
  }
  global.CoachIntelligence={analyze:analyze,render:render};
})(window);
