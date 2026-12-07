/* CoachMlayu Coach Intelligence
 * Transparent, conservative session guidance from Garmin activity trends,
 * Self Evaluation, manual pain and daily check-in. Not a diagnosis.
 */
(function(global){
  "use strict";
  function val(o,keys){for(var i=0;i<keys.length;i++){var v=o&&o[keys[i]];if(v!==null&&v!==undefined&&v!==""&&isFinite(Number(v)))return Number(v);}return null;}
  function stamp(a){return String(a&&(a.startTimeLocal||a.startTimeGMT||a.startTime||a.calendarDate)||"").slice(0,10);}
  function activityId(a){return String(a&&(a.activityId||a.activityIdPk||a.id)||"");}
  function isRun(a){var t=a&&a.activityType||{},k=String(t.typeKey||t.typeName||t.sportType||"").toLowerCase();return /run|trail|treadmill/.test(k);}
  function parseDate(s){var p=String(s||"").split("-");if(p.length!==3)return null;var d=new Date(+p[0],+p[1]-1,+p[2]);return isNaN(d.getTime())?null:d;}
  function dayStart(d){return new Date(d.getFullYear(),d.getMonth(),d.getDate());}
  function mean(a){return a.length?a.reduce(function(s,x){return s+x;},0)/a.length:null;}
  function responseReview(activities,feedback){
    feedback=feedback||{};
    var runs=(Array.isArray(activities)?activities:[]).filter(isRun).slice().sort(function(a,b){
      return String(b.startTimeLocal||b.startTimeGMT||b.startTime||"").localeCompare(String(a.startTimeLocal||a.startTimeGMT||a.startTime||""));
    }).slice(0,4);
    var rows=runs.map(function(a){
      var id=activityId(a),f=id?feedback[id]||{}:{},g=a.garminSelfEvaluation||{};
      var during=f.painDuring==null||f.painDuring===""?null:Number(f.painDuring);
      var after=f.painAfter==null||f.painAfter===""?null:Number(f.painAfter);
      var pains=[during,after].filter(function(v){return v!=null&&isFinite(v);});
      var pain=pains.length?Math.max.apply(null,pains):null;
      var rpe=g.available&&g.evaluated&&g.rpe!=null?Number(g.rpe):null;
      var feeling=g.available&&g.evaluated?String(g.feeling||""):"";
      var level="unknown",label="Data respons belum lengkap";
      if(pain!=null&&pain>=4){level="stop";label="Nyeri tinggi · prioritaskan recovery";}
      else if((pain!=null&&pain>=2)||(rpe!=null&&rpe>=8)||/^(sangat lemah|lemah)$/i.test(feeling)){level="caution";label="Respons perlu dipantau";}
      else if(during!=null&&after!=null&&pain<=1&&rpe!=null&&rpe<=6&&/^(normal|kuat|sangat kuat)$/i.test(feeling)){level="steady";label="Respons terpantau stabil";}
      return {id:id,date:stamp(a),km:(Number(a.distance)||0)/1000,rpe:rpe,feeling:feeling,painDuring:during,painAfter:after,pain:pain,level:level,label:label,name:String(a.activityName||"Lari")};
    });
    var latest=rows[0]||null,previous=rows[1]||null,rising=false;
    if(latest&&previous&&latest.pain!=null&&previous.pain!=null&&latest.pain-previous.pain>=2)rising=true;
    var level="steady";
    if(latest&&latest.level==="stop")level="stop";
    else if((latest&&latest.level==="caution")||rising)level="caution";
    return {rows:rows,latest:latest,previous:previous,rising:rising,level:level};
  }
  function analyze(data){
    data=data||{};var now=dayStart(new Date()),activities=(Array.isArray(data.activities)?data.activities:[]).filter(isRun),feedback=data.feedback||{},check=data.checkin||{};
    var parsed=activities.map(function(a){var id=activityId(a),f=id?feedback[id]||{}:{},g=a.garminSelfEvaluation||{},d=parseDate(stamp(a));var pain=[f.painDuring,f.painAfter].filter(function(x){return x!==null&&x!==undefined&&x!==""&&isFinite(Number(x));}).map(Number);return {a:a,id:id,date:d,km:(Number(a.distance)||0)/1000,rpe:g.available&&g.evaluated&&g.rpe!=null?Number(g.rpe):null,feeling:g.available&&g.evaluated?String(g.feeling||""): "",pain:pain.length?Math.max.apply(null,pain):null,painDuring:f.painDuring==null||f.painDuring===""?null:Number(f.painDuring),painAfter:f.painAfter==null||f.painAfter===""?null:Number(f.painAfter)};}).filter(function(x){return x.date&&x.date<=now;}).sort(function(a,b){
      var at=Date.parse(a.a.startTimeLocal||a.a.startTimeGMT||a.a.startTime||"")||a.date.getTime();
      var bt=Date.parse(b.a.startTimeLocal||b.a.startTimeGMT||b.a.startTime||"")||b.date.getTime();
      return bt-at;
    });
    var cutoff7=new Date(now);cutoff7.setDate(cutoff7.getDate()-6);
    var cutoff28=new Date(now);cutoff28.setDate(cutoff28.getDate()-27);
    var recent=parsed.filter(function(x){return x.date>=cutoff7;}),prior21=parsed.filter(function(x){return x.date<cutoff7&&x.date>=cutoff28;});
    var km7=recent.reduce(function(s,x){return s+x.km;},0),base=prior21.reduce(function(s,x){return s+x.km;},0)/3,ratio=base>0?km7/base:null;
    var evaluated=parsed.filter(function(x){return x.rpe!=null||x.feeling;});
    var lastEval=evaluated.slice(0,3),weak=lastEval.filter(function(x){return /^(sangat lemah|lemah)$/i.test(x.feeling);}).length;
    var latest=parsed[0]||null,latestPain=latest?latest.pain:null,response=responseReview(data.activities,feedback);
    var todayPain=[check.pain,check.painDuring,check.painAfter].filter(function(x){return x!==null&&x!==undefined&&x!==""&&isFinite(Number(x));}).map(Number);
    var painNow=todayPain.length?Math.max.apply(null,todayPain):null;
    var fatigue=val(check,["fatigue"]),sleep=val(check,["sl"]),rd=check.rd||data.readiness||"";
    var flags=[],level="steady";
    function add(severity,code,message){flags.push({severity:severity,code:code,message:message});if(severity==="stop")level="stop";else if(severity==="caution"&&level!=="stop")level="caution";}
    if(painNow!=null&&painNow>=4)add("stop","pain-today","Check-in hari ini mencatat nyeri "+painNow+"/10.");
    else if(latestPain!=null&&latestPain>=4)add("stop","pain-session","Aktivitas terakhir mencatat nyeri hingga "+latestPain+"/10.");
    else if(painNow!=null&&painNow>=2)add("caution","pain-today","Nyeri check-in hari ini "+painNow+"/10; jangan jalankan sesi kualitas sebelum gejala membaik.");
    else if(latestPain!=null&&latestPain>=2)add("caution","pain-session","Aktivitas terakhir mencatat nyeri hingga "+latestPain+"/10; pantau respons 24 jam.");
    if(rd==="t")add("caution","subjective","Check-in kondisi dipilih lelah/nyeri.");
    if(fatigue!=null&&fatigue>=8)add("stop","fatigue-high","Kelelahan subjektif tinggi ("+fatigue+"/10).");
    else if(fatigue!=null&&fatigue>=6)add("caution","fatigue","Kelelahan subjektif meningkat ("+fatigue+"/10).");
    if(sleep!=null&&sleep>0&&sleep<5.5)add("caution","sleep","Tidur terakhir kurang dari 5,5 jam.");
    if(latest&&latest.rpe!=null&&latest.rpe>=8)add("caution","rpe","RPE aktivitas terakhir tinggi ("+latest.rpe+"/10).");
    if(weak>=2)add("caution","feeling","Feeling lemah muncul pada "+weak+" dari "+lastEval.length+" evaluasi terakhir.");
    if(response.rising)add("caution","pain-trend","Nyeri pada aktivitas terbaru naik ≥2 poin dibanding aktivitas sebelumnya; kurangi tuntutan dan pantau 24 jam.");
    if(response.latest&&response.latest.level==="caution"&&/^(sangat lemah|lemah)$/i.test(response.latest.feeling))add("caution","latest-feeling","Feeling Garmin pada aktivitas terakhir lemah; turunkan tuntutan sesi berikutnya.");
    if(ratio!=null&&ratio>=1.5)add("caution","volume","Volume 7 hari sekitar "+ratio.toFixed(2)+"× rata-rata tiga minggu sebelumnya.");
    else if(ratio!=null&&ratio>=1.3)add("caution","volume","Volume 7 hari meningkat sekitar "+Math.round((ratio-1)*100)+"% dari rata-rata tiga minggu sebelumnya.");
    var checkComplete=!!(rd&&sleep!=null&&sleep>0&&fatigue!=null&&painNow!=null);
    var next=data.nextSession||null,title,advice,action;
    if(level==="stop"){title="Tunda sesi lari";action="REST";advice="Jangan lakukan sesi lari terencana hari ini. Hindari mengganti sesi yang terlewat. Evaluasi nyeri/kelelahan dan cari pemeriksaan klinis bila nyeri berat, memburuk, bengkak, atau mengubah cara berjalan.";}
    else if(level==="caution"){title="Modifikasi sesi berikutnya";action="MODIFY";advice="Tunda interval, tempo, dan long run berat. Istirahat atau pilih easy sangat ringan hanya bila berjalan normal, nyeri tidak meningkat, dan pemanasan terasa nyaman. Hentikan bila gejala bertambah; evaluasi ulang 24 jam.";}
    else if(!checkComplete){title="Lengkapi check-in sebelum keputusan";action="CHECK-IN";advice="Data yang tersedia belum menunjukkan pemicu kuat, tetapi check-in hari ini belum lengkap. Isi tidur, kelelahan, nyeri, dan kondisi subjektif sebelum memutuskan sesi.";}
    else{title="Ikuti rencana dengan kontrol";action="PROCEED";advice="Data yang tersedia tidak menunjukkan pemicu modifikasi utama. Ikuti sesi sesuai rencana, jaga intensitas yang ditentukan, dan ubah keputusan bila nyeri atau usaha terasa tidak wajar.";}
    return {title:title,action:action,advice:advice,flags:flags,level:level,next:next,checkComplete:checkComplete,km7:km7,baseline:base,ratio:ratio,latest:latest,latestPain:latestPain,painNow:painNow,response:response,rpeN:parsed.filter(function(x){return x.rpe!=null;}).length,feelingN:evaluated.length};
  }
  function render(data){
    var x=analyze(data),color=x.action==="REST"?"bad":x.action==="PROCEED"?"ok":"",h="<section class='card' style='margin-top:14px'><h3>Coach Intelligence · rekomendasi sesi</h3>";
    h+="<div class='warn "+color+"'><b>"+x.action+" · "+x.title+"</b><br>"+x.advice+"</div>";
    if(x.next)h+="<div class='ex'><b>Sesi terjadwal berikutnya · "+esc(x.next.day||"")+(x.next.type?" · "+esc(x.next.type):"")+"</b><span>"+esc(x.next.detail||"Rekomendasi hanya untuk pertimbangan; jadwal tidak diubah otomatis.")+"</span></div>";
    if(x.response&&x.response.rows.length){
      var rr=x.response,summary=rr.level==="stop"?"Respons sesi terbaru menunjukkan nyeri tinggi. Tunda lari dan prioritaskan evaluasi gejala.":rr.level==="caution"?"Respons sesi terbaru atau tren nyeri memerlukan kehati-hatian. Hindari kualitas sampai respons membaik.":rr.latest&&rr.latest.level==="steady"?"Respons terakhir terpantau stabil dengan data nyeri dan Self Evaluation yang lengkap.":"Riwayat respons belum lengkap; jangan menganggap data kosong sebagai nyeri nol atau pemulihan penuh.";
      h+="<div class='ex'><b>Adaptive review · "+rr.rows.length+" aktivitas terakhir</b><span>"+esc(summary)+(rr.rising?" Nyeri naik ≥2 poin dibanding aktivitas sebelumnya.":"")+"</span>";
      rr.rows.forEach(function(q){
        var painText="nyeri "+(q.painDuring==null?"—":q.painDuring)+"/10 saat · "+(q.painAfter==null?"—":q.painAfter)+"/10 setelah";
        h+="<span>"+esc(q.date+" · "+q.name+" · "+q.km.toFixed(2)+" km")+" — "+esc(q.label)+"; RPE "+(q.rpe==null?"—":esc(q.rpe+"/10"))+"; Feeling "+esc(q.feeling||"—")+"; "+esc(painText)+"</span>";
      });
      h+="</div>";
    }
    if(x.flags.length){h+="<div class='ex'><b>Sinyal yang mendasari rekomendasi</b>";x.flags.forEach(function(f){h+="<span>• "+esc(f.message)+"</span>";});h+="</div>";}
    else h+="<div class='ex'><b>Sinyal utama</b><span>Belum ada pemicu modifikasi dari data yang tersedia. Ini bukan jaminan bebas cedera atau bukti pemulihan penuh.</span></div>";
    h+="<div class='ex'><b>Konteks beban 7 hari</b><span>"+x.km7.toFixed(1)+" km · baseline tiga minggu "+(x.baseline>0?x.baseline.toFixed(1)+" km/minggu":"belum cukup data")+(x.ratio!=null?" · rasio "+x.ratio.toFixed(2)+"×":"")+"</span></div>";
    h+="<div class='src'>Heuristik transparan berbasis aktivitas Garmin, Self Evaluation, feedback nyeri per ID aktivitas, dan check-in. Data kosong tidak dianggap nol. Bukan diagnosis, skor resmi Garmin, atau pengganti penilaian pelatih/tenaga kesehatan. Rekomendasi tidak mengubah program otomatis.</div></section>";
    return h;
  }
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  global.CoachIntelligence={analyze:analyze,render:render};
})(window);
