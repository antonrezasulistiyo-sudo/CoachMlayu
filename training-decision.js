/* CoachMlayu Training Decision Engine
 * Transparent athlete-specific monitoring heuristics; not a medical diagnosis or Garmin score.
 */
(function(global){
  "use strict";
  function arr(source,keys){
    if(!source)return [];
    if(Array.isArray(source))return source;
    if(source.data&&source.data!==source){var nested=arr(source.data,keys);if(nested.length)return nested;}
    for(var i=0;i<keys.length;i++)if(Array.isArray(source[keys[i]]))return source[keys[i]];
    return [];
  }
  function n(o,keys){for(var i=0;i<keys.length;i++){var v=o&&o[keys[i]];if(v!==null&&v!==undefined&&v!==""&&isFinite(Number(v)))return Number(v);}return null;}
  function day(o){return String(o&&(o.calendarDate||o.date||o.startTimeLocal||o.startTimeGMT||o.startTime)||"").slice(0,10);}
  function mean(a){return a.length?a.reduce(function(s,x){return s+x;},0)/a.length:null;}
  function median(a){if(!a.length)return null;var x=a.slice().sort(function(a,b){return a-b;}),m=Math.floor(x.length/2);return x.length%2?x[m]:(x[m-1]+x[m])/2;}
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function dateDaysAgo(days){var d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-days);return String(d.getFullYear())+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
  function recoveryMetrics(sources){
    sources=sources||{};
    var h=arr(sources.hrv,["hrvSummaries"]).map(function(x){return {d:day(x),v:n(x,["lastNightAvg","lastNightAverage"])};}).filter(function(x){return x.d&&x.v!=null;});
    var sl=arr(sources.sleep,["dailySleepDTO","sleepSummaries"]).map(function(x){return {d:day(x),v:n(x,["sleepTimeSeconds"])};}).filter(function(x){return x.d&&x.v!=null;});
    var daily=arr(sources.dailySummary,["dailySummaries"]).map(function(x){return {d:day(x),v:n(x,["restingHeartRate","restingHeartRateInBeatsPerMinute","restingHR"])};}).filter(function(x){return x.d&&x.v!=null;});
    var bb=arr(sources.bodyBattery,["bodyBatteryValuesArray"]);
    function pair(a){var r=a.filter(function(x){return x.d>=dateDaysAgo(6);}),p=a.filter(function(x){return x.d<dateDaysAgo(6)&&x.d>=dateDaysAgo(27);});return {recent:r,prior:p};}
    var hp=pair(h),sp=pair(sl),rp=pair(daily),latestBB=bb.slice().sort(function(a,b){return day(a).localeCompare(day(b));}).pop();
    var hm=hp.recent.length>=4&&hp.prior.length>=7?mean(hp.recent.map(function(x){return x.v;})):null;
    var hb=hp.recent.length>=4&&hp.prior.length>=7?median(hp.prior.map(function(x){return x.v;})):null;
    var sm=sp.recent.length>=4?mean(sp.recent.map(function(x){return x.v;})):null;
    var rm=rp.recent.length>=4?mean(rp.recent.map(function(x){return x.v;})):null;
    var rb=rp.prior.length>=7?median(rp.prior.map(function(x){return x.v;})):null;
    return {hrv:hm,hrvBase:hb,sleepSec:sm,rhr:rm,rhrBase:rb,bodyBattery:n(latestBB,["endLevel","bodyBatteryLevel","level"]),hrvN:hp.recent.length,sleepN:sp.recent.length,rhrN:rp.recent.length};
  }
  function activityMetrics(activities){
    var runs=(activities||[]).filter(function(a){var t=a.activityType||{},k=String(t.typeKey||t.typeName||t.sportType||"").toLowerCase();return k.indexOf("run")>=0||k.indexOf("trail")>=0||k.indexOf("treadmill")>=0;});
    var cutoff7=dateDaysAgo(6),cutoff28=dateDaysAgo(27),cutoff56=dateDaysAgo(55);
    function stamp(a){return String(a.startTimeLocal||a.startTimeGMT||a.startTime||"").slice(0,10);}
    var recent=runs.filter(function(a){return stamp(a)>=cutoff7;}),prior=runs.filter(function(a){return stamp(a)<cutoff7&&stamp(a)>=cutoff28;}),prev28=runs.filter(function(a){return stamp(a)<cutoff28&&stamp(a)>=cutoff56;});
    function km(a){return (Number(a.distance)||0)/1000;}
    var k7=recent.reduce(function(s,a){return s+km(a);},0),kPrior=prior.reduce(function(s,a){return s+km(a);},0);
    var k28=runs.filter(function(a){return stamp(a)>=cutoff28;}).reduce(function(s,a){return s+km(a);},0);
    var kPrev28=prev28.reduce(function(s,a){return s+km(a);},0);
    var longest=recent.reduce(function(m,a){return Math.max(m,km(a));},0);
    var longest28=runs.filter(function(a){return stamp(a)>=cutoff28;}).reduce(function(m,a){return Math.max(m,km(a));},0);
    var duration7=0,hrWeighted=0,hrSeconds=0;
    recent.forEach(function(a){
      var d=n(a,["duration","movingDuration","elapsedDuration"]);
      if(d!=null&&d>0)duration7+=d;
      var hr=n(a,["averageHR","avgHR","averageHeartRate"]);
      if(hr!=null&&hr>0){var weight=d!=null&&d>0?d:1;hrWeighted+=hr*weight;hrSeconds+=weight;}
    });
    var pace7=k7>0&&duration7>0?duration7/k7:null;
    return {runs:runs,sessions7:recent.length,km7:k7,kmPrior21:kPrior,baselineWeekly:kPrior/3,km28:k28,kmPrev28:kPrev28,longest7:longest,longest28:longest28,durationSec7:duration7,avgHr7:hrSeconds>0?hrWeighted/hrSeconds:null,paceSecKm7:pace7};
  }
  function latestRunEvaluation(activities){
    var runs=activityMetrics(activities).runs.slice().sort(function(a,b){return String(b.startTimeLocal||b.startTimeGMT||b.startTime||"").localeCompare(String(a.startTimeLocal||a.startTimeGMT||a.startTime||""));});
    var latest=runs[0]||null,g=latest&&latest.garminSelfEvaluation||{};
    return {activity:latest,rpe:g.rpe==null?null:Number(g.rpe),feeling:g.feeling||null,available:!!(g.available&&g.evaluated)};
  }
  function analyze(data){
    data=data||{};var ck=data.checkin||{},r=recoveryMetrics(data.recoverySources),l=activityMetrics(data.activities||[]),session=latestRunEvaluation(data.activities||[]);
    var pain=ck.pain==null||ck.pain===""?null:Number(ck.pain),fatigue=ck.fatigue==null||ck.fatigue===""?null:Number(ck.fatigue),rpe=ck.rpe==null||ck.rpe===""?null:Number(ck.rpe),sleep=ck.sl==null||ck.sl===""?null:Number(ck.sl);
    var fb=data.feedback||{},latestId=session.activity?String(session.activity.activityId||session.activity.activityIdPk||session.activity.id||""):"",latestFeedback=latestId?fb[latestId]||null:null;
    if(session.available&&session.rpe!=null)rpe=session.rpe; // Garmin Self Evaluation is authoritative; manual value is fallback only.
    var latestPain=latestFeedback&&latestFeedback.painAfter!=null&&latestFeedback.painAfter!==""?Number(latestFeedback.painAfter):null,latestPainDuring=latestFeedback&&latestFeedback.painDuring!=null&&latestFeedback.painDuring!==""?Number(latestFeedback.painDuring):null;
    var flags=[],red=false,amber=false;
    if(isFinite(pain)&&pain>=4){flags.push("Nyeri kaki/otot "+pain+"/10: jangan lanjutkan sesi lari.");red=true;}
    else if(isFinite(pain)&&pain>=2){flags.push("Nyeri "+pain+"/10: perlu modifikasi dan pantau respons 24 jam.");amber=true;}
    if(ck.rd==="t"){flags.push("Check-in subjektif menunjukkan lelah atau nyeri; turunkan tuntutan sesi dan cek skor nyeri/kelelahan.");amber=true;}
    else if(ck.rd==="b"){flags.push("Kondisi subjektif biasa; jangan menganggap ini otomatis siap untuk sesi keras.");}
    if(isFinite(fatigue)&&fatigue>=8){flags.push("Kelelahan subjektif tinggi ("+fatigue+"/10).");red=true;}
    else if(isFinite(fatigue)&&fatigue>=6){flags.push("Kelelahan subjektif meningkat ("+fatigue+"/10).");amber=true;}
    if(isFinite(sleep)&&sleep>0&&sleep<5.5){flags.push("Tidur terakhir di bawah 5,5 jam.");amber=true;}
    if(r.sleepSec!=null&&r.sleepSec<21600){flags.push("Rata-rata tidur Garmin 7 hari di bawah 6 jam.");amber=true;}
    if(r.hrv!=null&&r.hrvBase!=null&&r.hrvBase>0){var hp=(r.hrv-r.hrvBase)/r.hrvBase;if(hp<=-.2){flags.push("HRV 7 hari turun ≥20% dari median pribadi.");amber=true;}}
    if(r.rhr!=null&&r.rhrBase!=null&&r.rhr-r.rhrBase>=8){flags.push("Resting HR 7 hari naik ≥8 bpm dari median pribadi.");amber=true;}
    if(r.bodyBattery!=null&&r.bodyBattery<20){flags.push("Body Battery terakhir sangat rendah (<20); gunakan sebagai konteks, bukan keputusan tunggal.");amber=true;}
    if(l.baselineWeekly>0&&l.km7/l.baselineWeekly>=1.5){flags.push("Volume 7 hari ≥1,5× rata-rata 3 minggu sebelumnya.");amber=true;}
    else if(l.baselineWeekly>0&&l.km7/l.baselineWeekly>=1.3){flags.push("Volume 7 hari meningkat ≥30% dari rata-rata 3 minggu sebelumnya.");amber=true;}
    if(l.kmPrev28>0&&l.km28/l.kmPrev28>=1.25){flags.push("Volume 28 hari meningkat ≥25% dibanding 28 hari sebelumnya; cek konteks dan pemulihan.");amber=true;}
    if(latestPainDuring!=null&&latestPainDuring>=4){flags.push("Feedback sesi terakhir mencatat nyeri saat lari ≥4/10.");red=true;}
    else if(latestPainDuring!=null&&latestPainDuring>=2){flags.push("Feedback sesi terakhir mencatat nyeri saat lari ≥2/10.");amber=true;}
    if(latestPain!=null&&latestPain>=4){flags.push("Feedback sesi terakhir mencatat nyeri setelah lari ≥4/10.");red=true;}
    else if(latestPain!=null&&latestPain>=2){flags.push("Feedback sesi terakhir mencatat nyeri setelah lari ≥2/10.");amber=true;}
    if(rpe!=null&&isFinite(rpe)&&rpe>=8){flags.push("RPE sesi terakhir tinggi (≥8/10); pertimbangkan pemulihan sebelum kualitas berikutnya.");amber=true;}
    if(session.available&&session.feeling&&/^(sangat lemah|lemah)$/i.test(session.feeling)){flags.push("Feeling Garmin pada lari terakhir tercatat \""+session.feeling+"\"; turunkan tuntutan bila rasa lemah masih terasa.");amber=true;}
    var hasCheck=!!(ck.rd&&ck.pain!=null&&ck.pain!==""&&ck.fatigue!=null&&ck.fatigue!==""&&Number(ck.sl)>0);
    var syncTime=data.syncedAt?new Date(data.syncedAt).getTime():NaN;
    var syncAgeHours=isFinite(syncTime)?Math.max(0,(Date.now()-syncTime)/3600000):Infinity;
    var syncStale=syncAgeHours>36;
    var status,title,advice;
    if(red){status="rest";title="REST · prioritaskan pemulihan";advice="Batalkan sesi lari hari ini. Jangan mengganti sesi yang terlewat. Bila nyeri berat, memburuk, disertai bengkak, atau mengubah cara berjalan, minta evaluasi klinis.";}
    else if(amber){status="modify";title="MODIFY · turunkan tuntutan sesi";advice="Ganti sesi kualitas/long run dengan istirahat atau easy sangat ringan 20–40 menit hanya bila bebas nyeri dan terasa membaik saat pemanasan. Hentikan bila gejala meningkat. Evaluasi lagi 24 jam.";}
    else if(!hasCheck){status="incomplete";title="CHECK-IN BELUM LENGKAP";advice="Isi kondisi subjektif, nyeri, kelelahan, dan tidur sebelum memakai rekomendasi. Data Garmin saja tidak cukup untuk menyatakan siap.";}
    else if(syncStale){status="incomplete";title="DATA GARMIN PERLU DISINKRONKAN";advice="Check-in subjektif tersedia, tetapi sinkronisasi Garmin terakhir lebih dari 36 jam lalu atau belum tercatat. Sinkronkan ulang sebelum memakai rekomendasi penuh; sementara jangan menaikkan intensitas.";}
    else{status="proceed";title="PROCEED · ikuti rencana dengan kontrol";advice="Tidak ada pemicu modifikasi pada data yang tersedia. Tetap jalankan sesi sesuai rencana dan batas RPE; hentikan atau ubah bila nyeri muncul atau usaha terasa tidak wajar.";}
    return {status:status,title:title,advice:advice,flags:flags,recovery:r,load:l,session:session,sessionRpe:rpe,latestPain:latestPain,latestPainDuring:latestPainDuring,hasCheck:!!hasCheck,syncStale:syncStale,syncAgeHours:syncAgeHours};
  }
  function render(data){
    var x=analyze(data),r=x.recovery,l=x.load;
    function metric(label,value,sub){return "<div class='ex'><b>"+esc(label)+" · "+esc(value)+"</b><span>"+esc(sub||"")+"</span></div>";}
    var h="<h2>Daily Readiness & keputusan latihan</h2><div class='warn "+(x.status==="rest"?"bad":x.status==="proceed"?"ok":"")+"'><b>"+esc(x.title)+"</b><br>"+esc(x.advice)+"</div>";
    var ns=data.nextSession;
    h+="<div class='card'><b>Sesi berikutnya · "+(ns?esc(ns.day)+" · "+esc(ns.type):"Tidak ada sesi lari tersisa minggu ini")+"</b>"+(ns?"<div class='mu' style='margin-top:6px'>"+esc(ns.detail)+"</div>":"");
    if(!ns)h+="<div class='mu'>Periksa kembali jadwal pada minggu berikutnya.</div>";
    else if(x.status==="rest")h+="<div class='warn bad'>Tunda sesi ini. Jangan memindah atau menggandakan sesi yang terlewat. Evaluasi gejala dan check-in kembali sebelum berlari.</div>";
    else if(x.status==="modify")h+="<div class='warn'>Jangan lakukan bagian kualitas atau long run sesuai rencana. Pilih istirahat; easy 20–40 menit hanya bila bebas nyeri dan terasa membaik saat pemanasan. Hentikan jika gejala meningkat.</div>";
    else if(x.status==="incomplete")h+=x.hasCheck?"<div class='warn'>Sinkronkan Garmin terlebih dahulu agar keputusan memakai data terbaru. Sementara itu jangan menaikkan intensitas atau mengejar sesi yang terlewat.</div>":"<div class='warn'>Lengkapi check-in sebelum mengambil keputusan. Sementara itu jangan menjalankan sesi kualitas/long run dengan intensitas penuh.</div>";
    else h+="<div class='warn ok'>Pertahankan sesi sesuai rencana, tanpa menambah jarak atau intensitas. Gunakan RPE dan respons kaki sebagai batas.</div>";
    h+="</div>";
    if(x.flags.length)h+="<div class='ex'><b>Alasan keputusan</b>"+x.flags.map(function(f){return "<span>• "+esc(f)+"</span>";}).join("")+"</div>";
    h+="<div class='mu'>Keputusan transparan berbasis check-in dan tren pribadi. Bukan skor resmi Garmin, diagnosis, atau pengganti penilaian pelatih/tenaga kesehatan.</div>";
    h+=metric("Sinkronisasi Garmin",!isFinite(x.syncAgeHours)?"Belum tercatat":x.syncAgeHours.toFixed(0)+" jam lalu",x.syncStale?"Data terlalu lama untuk keputusan penuh":"Data diperbarui dalam 36 jam terakhir");
    h+=metric("Self Evaluation lari terakhir",x.session&&x.session.activity?String(x.session.activity.activityName||"Lari")+" · "+String(x.session.activity.startTimeLocal||x.session.activity.startTimeGMT||"").slice(0,10):"Belum ada aktivitas",x.session&&x.session.available?"RPE Garmin "+(x.session.rpe==null?"—":x.session.rpe+"/10")+" · Feeling "+(x.session.feeling||"—"):"Self Evaluation untuk aktivitas terakhir belum tersedia; tidak memakai nilai sesi lama.");
    h+=metric("Tidur Garmin 7 hari",r.sleepSec==null?"Belum cukup data":(r.sleepSec/3600).toFixed(2)+" jam",r.sleepN+" catatan terbaru");
    h+=metric("HRV 7 hari",r.hrv==null?"Belum cukup data":r.hrv.toFixed(0)+" ms",r.hrvBase==null?"Pembanding belum cukup": "Median pribadi 21 hari "+r.hrvBase.toFixed(0)+" ms");
    h+=metric("Resting HR 7 hari",r.rhr==null?"Belum cukup data":r.rhr.toFixed(0)+" bpm",r.rhrBase==null?"Pembanding belum cukup":"Median pribadi "+r.rhrBase.toFixed(0)+" bpm");
    h+=metric("Body Battery",r.bodyBattery==null?"Belum tersedia":r.bodyBattery+"", "Tidak digunakan sendirian untuk menentukan kesiapan");
    h+=metric("Volume 7 hari",l.km7.toFixed(1)+" km",l.sessions7+" sesi · baseline 3 minggu "+(l.baselineWeekly?l.baselineWeekly.toFixed(1)+" km/minggu":"belum cukup data"));
    h+=metric("Durasi lari 7 hari",l.durationSec7>0?(l.durationSec7/3600).toFixed(1)+" jam":"Belum tersedia", "Akumulasi durasi aktivitas Garmin yang terbaca");
    var paceRounded=l.paceSecKm7==null?null:Math.round(l.paceSecKm7);
    h+=metric("Pace rata-rata 7 hari",paceRounded!=null?Math.floor(paceRounded/60)+":"+String(paceRounded%60).padStart(2,"0")+"/km":"Belum tersedia", "Pace gabungan berbobot jarak; bukan target pace");
    h+=metric("HR rata-rata aktivitas 7 hari",l.avgHr7!=null?l.avgHr7.toFixed(0)+" bpm":"Belum tersedia", "Rata-rata berbobot durasi dari aktivitas dengan HR tercatat");
    h+=metric("Volume 28 hari",l.km28.toFixed(1)+" km",l.kmPrev28>0?"Perubahan vs 28 hari sebelumnya: "+((l.km28/l.kmPrev28-1)*100).toFixed(1)+"%":"Pembanding 28 hari sebelumnya belum cukup");
    h+=metric("Long run terpanjang 28 hari",l.longest28.toFixed(1)+" km","Dibaca sebagai beban sesi, bukan target yang harus dikejar");
    h+="<div class='src'>Load management menampilkan volume dan sesi aktual. Tidak memakai acute:chronic ratio sebagai batas cedera, tidak mengarang Training Load Garmin, dan tidak mengubah program otomatis.</div>";
    return h;
  }
  function feedback(activities,records){
    var runs=activityMetrics(activities).runs.slice().sort(function(a,b){return String(b.startTimeLocal||b.startTimeGMT||"").localeCompare(String(a.startTimeLocal||a.startTimeGMT||""));}).slice(0,6);
    if(!runs.length)return "<h2>Workout Feedback</h2><div class='mu'>Sinkronkan aktivitas Garmin untuk membaca evaluasi setelah lari.</div>";
    records=records||{};
    var h="<h2>Workout Feedback · respons setelah lari</h2><div class='mu'>RPE dan feeling diambil otomatis dari Self Evaluation Garmin bila tersedia. Input manual hanya untuk nyeri, karena jam tidak dapat mengukur nyeri kaki.</div>";
    runs.forEach(function(a){
      var id=String(a.activityId||a.activityIdPk||a.id||"");if(!id)return;
      var v=records[id]||{},g=a.garminSelfEvaluation||{},name=esc(a.activityName||"Lari"),d=esc(String(a.startTimeLocal||a.startTimeGMT||"").replace("T"," ").slice(0,16)),dist=((Number(a.distance)||0)/1000).toFixed(1);
      var rpeText=g.rpe!=null?Number(g.rpe).toFixed(1).replace(/\.0$/,"")+"/10":"Belum tersedia dari Garmin";
      var feelText=g.feeling?esc(g.feeling):"Belum tersedia dari Garmin";
      h+="<div class='ex'><b>"+name+" · "+dist+" km</b><span>"+d+"</span>";
      h+="<div class='ex'><b>RPE Garmin · "+esc(rpeText)+"</b><span>Feeling Garmin · "+feelText+"</span></div>";
      if(!g.available)h+="<div class='mu'>Detail Self Evaluation belum berhasil dibaca. Coba sinkronkan lagi.</div>";
      else if(!g.evaluated)h+="<div class='mu'>Belum ada Self Evaluation untuk aktivitas ini. Pastikan Self Evaluation di jam diatur ke Always.</div>";
      h+="<div class='lgrow'><label>Nyeri saat lari 0–10<input type='number' min='0' max='10' step='1' value='"+esc(v.painDuring==null?"":v.painDuring)+"' onchange='saveWorkoutFeedback("+JSON.stringify(id)+",\"painDuring\",this.value)'></label><label>Nyeri setelah lari 0–10<input type='number' min='0' max='10' step='1' value='"+esc(v.painAfter==null?"":v.painAfter)+"' onchange='saveWorkoutFeedback("+JSON.stringify(id)+",\"painAfter\",this.value)'></label></div></div>";
    });
    return h;
  }
  global.CoachDecision={analyze:analyze,render:render,renderFeedback:feedback};
})(window);
