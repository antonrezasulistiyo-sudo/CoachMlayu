/* CoachMlayu Recovery Intelligence
 * Uses within-athlete trends only. Heuristic guidance, not a diagnosis or Garmin readiness score.
 */
(function(global){
  function listOf(source, keys){
    var d=source&&source.data;
    if(Array.isArray(d))return d;
    for(var i=0;i<keys.length;i++)if(d&&Array.isArray(d[keys[i]]))return d[keys[i]];
    if(d&&Array.isArray(d.data))return d.data;
    return [];
  }
  function dayOf(x){
    var s=x&&(x.calendarDate||x.date||x.startTimeLocal||x.startTimeGMT);
    if(!s)return "";
    return String(s).slice(0,10);
  }
  function num(x,keys){
    for(var i=0;i<keys.length;i++){
      var v=x&&x[keys[i]];
      if(v!==null&&v!==undefined&&v!==""&&isFinite(Number(v)))return Number(v);
    }
    return null;
  }
  function mean(a){return a.length?a.reduce(function(x,y){return x+y;},0)/a.length:null;}
  function median(a){if(!a.length)return null;var b=a.slice().sort(function(x,y){return x-y;});var m=Math.floor(b.length/2);return b.length%2?b[m]:(b[m-1]+b[m])/2;}
  function fmt(n,d){return n==null?"—":Number(n).toFixed(d==null?1:d);}
  function render(payload,activities,selfState,feedback){
    if(!payload||!payload.sources)return "";
    var src=payload.sources;
    var hrv=listOf(src.hrv,["hrvSummaries"]).map(function(x){return {date:dayOf(x),v:num(x,["lastNightAvg","lastNightAverage"])};}).filter(function(x){return x.date&&x.v!=null;}).sort(function(a,b){return a.date.localeCompare(b.date);});
    var sleep=listOf(src.sleep,["dailySleepDTO","sleepSummaries"]).map(function(x){return {date:dayOf(x),v:num(x,["sleepTimeSeconds"])};}).filter(function(x){return x.date&&x.v!=null;}).sort(function(a,b){return a.date.localeCompare(b.date);});
    var daily=listOf(src.dailySummary,["dailySummaries"]);
    var rhr=daily.map(function(x){return {date:dayOf(x),v:num(x,["restingHeartRate","restingHeartRateInBeatsPerMinute","restingHR"])};}).filter(function(x){return x.date&&x.v!=null;}).sort(function(a,b){return a.date.localeCompare(b.date);});
    if(!rhr.length)rhr=listOf(src.heartRateDaily,["dailyHeartRateDTO"]).map(function(x){return {date:dayOf(x),v:num(x,["restingHeartRate","restingHeartRateInBeatsPerMinute","restingHR"])};}).filter(function(x){return x.date&&x.v!=null;}).sort(function(a,b){return a.date.localeCompare(b.date);});
    var bb=listOf(src.bodyBattery,["bodyBatteryValuesArray"]).map(function(x){return {date:dayOf(x),charged:num(x,["charged"]),drained:num(x,["drained"]),start:num(x,["startLevel","start"]),end:num(x,["endLevel","end"])};}).filter(function(x){return x.date;}).sort(function(a,b){return a.date.localeCompare(b.date);});
    var cut=new Date();cut.setHours(0,0,0,0);cut.setDate(cut.getDate()-6);var cutoff=String(cut.getFullYear())+"-"+String(cut.getMonth()+1).padStart(2,"0")+"-"+String(cut.getDate()).padStart(2,"0");
    function windows(a){return {recent:a.filter(function(x){return x.date>=cutoff;}),prior:a.filter(function(x){return x.date<cutoff;})};}
    var hw=windows(hrv),sw=windows(sleep),rw=windows(rhr);
    var flags=[],metrics=[],enough=0;
    if(hw.recent.length>=4&&hw.prior.length>=7){
      enough++;var a=mean(hw.recent.map(function(x){return x.v;})),b=median(hw.prior.map(function(x){return x.v;})),pct=(a-b)/b*100;
      metrics.push(["HRV rata-rata 7 hari",fmt(a,0)+" ms","Pembanding median 21 hari: "+fmt(b,0)+" ms"]);
      if(pct<=-20)flags.push({level:"bad",text:"HRV turun sekitar "+Math.abs(pct).toFixed(0)+"% dari median pribadi 21 hari."});
      else if(pct<=-10)flags.push({level:"warn",text:"HRV lebih rendah sekitar "+Math.abs(pct).toFixed(0)+"% dari median pribadi 21 hari."});
    }else metrics.push(["HRV","Belum cukup sampel","Butuh ≥4 malam pada 7 hari terakhir dan ≥7 pada periode pembanding."]);
    if(sw.recent.length>=4&&sw.prior.length>=7){
      enough++;var sa=mean(sw.recent.map(function(x){return x.v;})),sb=mean(sw.prior.map(function(x){return x.v;})),diff=(sa-sb)/60;
      metrics.push(["Tidur rata-rata 7 hari",fmt(sa/3600,2)+" jam","Periode pembanding: "+fmt(sb/3600,2)+" jam"]);
      if(sa<21600)flags.push({level:"bad",text:"Rata-rata tidur 7 hari di bawah 6 jam."});
      else if(diff<=-45)flags.push({level:"warn",text:"Durasi tidur turun "+Math.abs(diff).toFixed(0)+" menit dibanding periode pribadi sebelumnya."});
      var sleepBelowTarget=sa<25200;
    }else metrics.push(["Tidur","Belum cukup sampel","Butuh ≥4 malam pada 7 hari terakhir dan ≥7 pada periode pembanding."]);
    if(rw.recent.length>=4&&rw.prior.length>=7){
      enough++;var ra=mean(rw.recent.map(function(x){return x.v;})),rb=median(rw.prior.map(function(x){return x.v;})),delta=ra-rb;
      metrics.push(["Resting HR rata-rata 7 hari",fmt(ra,0)+" bpm","Median periode pembanding: "+fmt(rb,0)+" bpm"]);
      if(delta>=8)flags.push({level:"bad",text:"Resting HR naik "+delta.toFixed(0)+" bpm dari median pribadi."});
      else if(delta>=5)flags.push({level:"warn",text:"Resting HR naik "+delta.toFixed(0)+" bpm dari median pribadi."});
    }else metrics.push(["Resting HR","Belum cukup sampel","Field resting HR perlu tersedia pada ringkasan harian."]);
    var now=new Date(),weekStart=new Date(now);weekStart.setHours(0,0,0,0);weekStart.setDate(weekStart.getDate()-6);
    var runKm=(activities||[]).reduce(function(s,a){
      var type=a.activityType||{},k=String(type.typeKey||type.typeName||"").toLowerCase();
      var d=String(a.startTimeLocal||a.startTimeGMT||"").slice(0,10);
      return s+((d>=weekStart.toISOString().slice(0,10)&&(k.indexOf("run")>=0||k.indexOf("trail")>=0||k.indexOf("treadmill")>=0))?(Number(a.distance)||0)/1000:0);
    },0);
    var prevStart=new Date(weekStart);prevStart.setDate(prevStart.getDate()-21);
    var prevKm=(activities||[]).reduce(function(s,a){
      var type=a.activityType||{},k=String(type.typeKey||type.typeName||"").toLowerCase(),d=String(a.startTimeLocal||a.startTimeGMT||"").slice(0,10);
      return s+(d>=prevStart.toISOString().slice(0,10)&&d<weekStart.toISOString().slice(0,10)&&(k.indexOf("run")>=0||k.indexOf("trail")>=0||k.indexOf("treadmill")>=0)?(Number(a.distance)||0)/1000:0);
    },0);
    if(runKm>0&&prevKm>0){
      var baseline=prevKm/3,ratio=runKm/baseline;
      metrics.push(["Volume lari 7 hari",fmt(runKm,1)+" km","Rata-rata 3 minggu sebelumnya: "+fmt(baseline,1)+" km/minggu"]);
      if(ratio>=1.5)flags.push({level:"warn",text:"Volume 7 hari sekitar "+ratio.toFixed(2)+"× rata-rata mingguan 3 minggu sebelumnya. Tinjau konteks dan respons tubuh."});
    }else metrics.push(["Volume lari","Belum cukup data","Perlu aktivitas lari pada minggu ini dan periode pembanding."]);
    // Match subjective feedback and Garmin Self Evaluation to the newest run by activity ID.
    var runs=(activities||[]).filter(function(a){var t=a.activityType||{},k=String(t.typeKey||t.typeName||t.sportType||"").toLowerCase();return k.indexOf("run")>=0||k.indexOf("trail")>=0||k.indexOf("treadmill")>=0;}).slice().sort(function(a,b){return String(b.startTimeLocal||b.startTimeGMT||"").localeCompare(String(a.startTimeLocal||a.startTimeGMT||""));});
    var latestRun=runs[0]||null,latestId=latestRun?String(latestRun.activityId||latestRun.activityIdPk||latestRun.id||""):"";
    var latestFeedback=latestId&&feedback?feedback[latestId]||null:null;
    var evaluation=latestRun&&latestRun.garminSelfEvaluation||{};
    if(latestRun){
      var runDate=String(latestRun.startTimeLocal||latestRun.startTimeGMT||"").replace("T"," ").slice(0,16);
      metrics.push(["Feedback lari terakhir",((Number(latestRun.distance)||0)/1000).toFixed(2)+" km",runDate+" · aktivitas Garmin "+(latestId||"ID tidak tersedia")]);
      metrics.push(["RPE Garmin",evaluation.rpe==null?"Belum tersedia":Number(evaluation.rpe).toFixed(0)+"/10",evaluation.evaluated?"Self Evaluation terbaca dari Garmin":"Belum ada Self Evaluation pada aktivitas ini"]);
      metrics.push(["Feeling Garmin",evaluation.feeling||"Belum tersedia","Respons subjektif dari Self Evaluation Garmin"]);
      var painDuring=latestFeedback&&latestFeedback.painDuring!==null&&latestFeedback.painDuring!==""?Number(latestFeedback.painDuring):null;
      var painAfter=latestFeedback&&latestFeedback.painAfter!==null&&latestFeedback.painAfter!==""?Number(latestFeedback.painAfter):null;
      metrics.push(["Nyeri saat lari",painDuring===null?"Belum diisi":painDuring+"/10","Input manual · tersimpan per ID aktivitas"]);
      metrics.push(["Nyeri setelah lari",painAfter===null?"Belum diisi":painAfter+"/10","Input manual · tersimpan per ID aktivitas"]);
      if(painDuring!==null&&painDuring>=4)flags.push({level:"bad",text:"Nyeri saat lari pada aktivitas terakhir "+painDuring+"/10. Jangan lanjutkan sesi lari bila nyeri berat atau mengubah pola langkah."});
      else if(painDuring!==null&&painDuring>=2)flags.push({level:"warn",text:"Nyeri saat lari pada aktivitas terakhir "+painDuring+"/10. Pantau apakah gejala bertahan atau memburuk dalam 24 jam."});
      if(painAfter!==null&&painAfter>=4)flags.push({level:"bad",text:"Nyeri setelah lari pada aktivitas terakhir "+painAfter+"/10. Prioritaskan pemulihan dan evaluasi gejala."});
      else if(painAfter!==null&&painAfter>=2)flags.push({level:"warn",text:"Nyeri setelah lari pada aktivitas terakhir "+painAfter+"/10. Pantau respons sebelum sesi berikutnya."});
      if(evaluation.rpe!=null&&Number(evaluation.rpe)>=8)flags.push({level:"warn",text:"RPE Garmin pada lari terakhir tinggi ("+Number(evaluation.rpe)+"/10). Pertimbangkan recovery sebelum sesi kualitas."});
      if(evaluation.feeling&&/^(sangat lemah|lemah)$/i.test(evaluation.feeling))flags.push({level:"warn",text:"Feeling Garmin pada lari terakhir: "+evaluation.feeling+". Tinjau rasa lelah sebelum sesi berikutnya."});
    }else{
      metrics.push(["Feedback lari terakhir","Belum tersedia","Sinkronkan aktivitas Garmin untuk membaca respons sesi"]);
    }
    var latest=bb.length?bb[bb.length-1]:null;
    if(latest)metrics.push(["Body Battery terbaru", "Terisi +"+(latest.charged==null?"—":latest.charged)+" · terpakai −"+(latest.drained==null?"—":latest.drained),latest.date+" · indikator Garmin, bukan diagnosis."]);
    else metrics.push(["Body Battery","Belum tersedia","Tidak digunakan untuk membuat skor kesiapan."]);
    if(selfState==="t")flags.push({level:"bad",text:"Check-in manual menunjukkan lelah atau nyeri. Jangan gunakan angka Garmin untuk mengabaikan gejala."});
    var bad=flags.filter(function(x){return x.level==="bad";}).length;
    var title,level,advice;
    if(bad>=2){title="Perlu recovery";level="bad";advice="Tunda sesi kualitas dan long run berat. Pilih istirahat atau aktivitas sangat ringan hanya bila bebas nyeri dan terasa nyaman. Evaluasi ulang setelah tidur dan kondisi membaik.";}
    else if(flags.length){title="Kurangi beban sementara";level="warn";advice="Pertimbangkan mengganti sesi kualitas menjadi easy pendek atau istirahat. Jangan mengejar sesi yang terlewat; cek kembali tren dalam 24–48 jam.";}
    else if(enough>=2){
      title=sleepBelowTarget?"Tren relatif stabil · tidur perlu ditingkatkan":"Tidak ada sinyal tren besar";
      level="ok";
      advice=sleepBelowTarget
        ?"HRV dan indikator lain yang tersedia belum menunjukkan penyimpangan besar, tetapi tidur rata-rata masih di bawah patokan pemantauan aplikasi 7 jam. Prioritaskan tambahan waktu tidur; ikuti rencana hanya jika RPE, kondisi kaki, dan check-in harian juga baik."
        :"Data yang tersedia belum menunjukkan penyimpangan besar pada indikator yang dapat dibandingkan. Ikuti rencana hanya jika RPE, kondisi kaki, dan check-in harian juga baik.";
    }
    else{title="Data belum cukup untuk rekomendasi";level="warn";advice="Lanjutkan pengumpulan data dan gunakan check-in subjektif. Tidak adanya sinyal bukan bukti bahwa tubuh sudah pulih.";}
    var esc=function(s){return String(s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});};
    var html="<h3 style='margin-top:18px'>Recovery Intelligence · tren pribadi</h3>";
    html+="<div class='warn "+level+"'><b>"+title+"</b><br>"+advice+"</div>";
    html+="<div class='mu'>Menggabungkan tren Garmin, Self Evaluation, dan nyeri manual pada aktivitas lari terbaru. Perbandingan tren memakai data pribadi bila sampel memadai; ini heuristik pemantauan, bukan diagnosis atau skor resmi Garmin.</div>";
    metrics.forEach(function(m){html+="<div class='ex'><b>"+esc(m[0])+" · "+esc(m[1])+"</b><span>"+esc(m[2])+"</span></div>";});
    if(flags.length){html+="<div class='ex'><b>Sinyal yang perlu diperhatikan</b>";flags.forEach(function(f){html+="<span>• "+esc(f.text)+"</span>";});html+="</div>";}
    html+="<div class='src'>Aturan konservatif: dua atau lebih sinyal kuat mendorong recovery; satu sinyal mendorong pengurangan beban. Data kosong tidak dianggap sehat. Keputusan akhir tetap mempertimbangkan rasa lelah, nyeri, cuaca, dan kualitas sesi.</div>";
    return html;
  }
  global.renderRecoveryIntelligence=render;
})(window);
