/* CoachMlayu Coach Dashboard
 * Descriptive training trends only. Does not change the training plan.
 */
(function(global){
  "use strict";
  function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function num(o,keys){for(var i=0;i<keys.length;i++){var v=o&&o[keys[i]];if(v!==null&&v!==undefined&&v!==""&&isFinite(Number(v)))return Number(v);}return null;}
  function day(a){return String(a&&(a.startTimeLocal||a.startTimeGMT||a.startTime)||"").slice(0,10);}
  function dateOf(s){var p=String(s||"").slice(0,10).split("-");if(p.length!==3)return null;var d=new Date(+p[0],+p[1]-1,+p[2]);return isNaN(d.getTime())?null:d;}
  function key(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
  function monday(d){var x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()-((x.getDay()+6)%7));return x;}
  function isRun(a){
      if(global.EnduranceBridge&&typeof global.EnduranceBridge.isRun==="function")return global.EnduranceBridge.isRun(a);
      var types=[a&&a.activityType,a&&a.activityTypeDTO,a&&a.activityTypeDto,a&&a.sportTypeDTO],keys=[];
      types.forEach(function(t){if(typeof t==="string")keys.push(t);else if(t&&typeof t==="object")keys.push(t.typeKey,t.typeName,t.sportType,t.name);});
      keys.push(a&&a.activityTypeKey,a&&a.sportTypeKey,a&&a.sportType);
      return keys.some(function(v){return /run|trail|treadmill/i.test(String(v||""));});
    }
  function render(activities,feedback){
    var runs=(Array.isArray(activities)?activities:[]).filter(isRun);
    if(!runs.length)return "<section class='card'><h3>Coach Dashboard · tren latihan</h3><div class='mu'>Sinkronkan Garmin untuk melihat tren jarak, durasi, RPE, dan respons nyeri.</div></section>";
    feedback=feedback||{};
    var today=new Date(),thisMonday=monday(today),bins=[];
    for(var i=4;i>=0;i--){var start=new Date(thisMonday);start.setDate(start.getDate()-i*7);var end=new Date(start);end.setDate(end.getDate()+7);bins.push({start:start,end:end,km:0,seconds:0,count:0,longest:0,rpe:[],feeling:[],pain:[]});}
    var parsed=[];
    runs.forEach(function(a){
      var d=dateOf(day(a));if(!d)return;
      var id=String(a.activityId||a.activityIdPk||a.id||""),f=id?feedback[id]||{}:{},g=a.garminSelfEvaluation||{};
      var dist=(Number(a.distance)||0)/1000,dur=num(a,["duration","movingDuration","elapsedDuration"]);
      var painVals=[f.painDuring,f.painAfter].filter(function(v){return v!==null&&v!==undefined&&v!==""&&isFinite(Number(v));}).map(Number);
      var pain=painVals.length?Math.max.apply(null,painVals):null;
      var item={activity:a,date:d,id:id,km:dist,duration:dur,rpe:g.available&&g.evaluated&&g.rpe!=null?Number(g.rpe):null,feeling:g.available&&g.evaluated?g.feeling||null:null,pain:pain};
      parsed.push(item);
      for(var j=0;j<bins.length;j++)if(d>=bins[j].start&&d<bins[j].end){
        var b=bins[j];b.km+=dist;b.count++;b.longest=Math.max(b.longest,dist);if(dur!=null&&dur>0)b.seconds+=dur;if(item.rpe!=null&&isFinite(item.rpe))b.rpe.push(item.rpe);if(item.feeling)b.feeling.push(String(item.feeling));if(pain!=null)b.pain.push(pain);break;
      }
    });
    parsed.sort(function(a,b){return b.date-a.date;});
    var maxKm=Math.max(1,...bins.map(function(b){return b.km;}));
    var html="<section class='card' style='margin-top:14px'><h3>Coach Dashboard · tren latihan & respons</h3>";
    html+="<div class='mu'>Ringkasan deskriptif dari aktivitas Garmin dan feedback per ID aktivitas. Tidak mengubah jadwal atau target latihan secara otomatis.</div>";
    html+="<div class='ex'><b>Volume lari · 5 minggu</b><div style='display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;align-items:end;margin-top:10px'>";
    bins.forEach(function(b){
      var pct=Math.max(3,b.km/maxKm*100),label=String(b.start.getDate()).padStart(2,"0")+"/"+String(b.start.getMonth()+1).padStart(2,"0");
      html+="<div style='text-align:center;font-size:11px'><div style='height:76px;display:flex;align-items:end'><div title='"+b.km.toFixed(1)+" km' style='width:100%;height:"+pct+"%;min-height:3px;background:var(--ac);border-radius:5px 5px 0 0'></div></div><b>"+b.km.toFixed(0)+"</b><div class='mu'>"+label+"</div></div>";
    });
    html+="</div><span>Minggu berjalan masih parsial; setiap batang dimulai Senin.</span></div>";
    var nowKey=key(today),from28=new Date(today.getFullYear(),today.getMonth(),today.getDate()-27),from56=new Date(today.getFullYear(),today.getMonth(),today.getDate()-55);
    var recent=parsed.filter(function(x){return x.date>=from28&&x.date<=today;}),prior=parsed.filter(function(x){return x.date>=from56&&x.date<from28;});
    function total(a){return a.reduce(function(s,x){return s+x.km;},0);}
    function dur(a){return a.reduce(function(s,x){return s+(x.duration&&x.duration>0?x.duration:0);},0);}
    var kmRecent=total(recent),kmPrior=total(prior),change=kmPrior>0?(kmRecent/kmPrior-1)*100:null;
    var longRecent=recent.reduce(function(m,x){return Math.max(m,x.km);},0);
    var rpeRecent=recent.filter(function(x){return x.rpe!=null;}),painRecent=recent.filter(function(x){return x.pain!=null;});
    var avgRpe=rpeRecent.length?rpeRecent.reduce(function(s,x){return s+x.rpe;},0)/rpeRecent.length:null;
    var avgPain=painRecent.length?painRecent.reduce(function(s,x){return s+x.pain;},0)/painRecent.length:null;
var priorRpe=prior.filter(function(x){return x.rpe!=null;});
    var priorPain=prior.filter(function(x){return x.pain!=null;});
    var avgPriorRpe=priorRpe.length?priorRpe.reduce(function(s,x){return s+x.rpe;},0)/priorRpe.length:null;
    var avgPriorPain=priorPain.length?priorPain.reduce(function(s,x){return s+x.pain;},0)/priorPain.length:null;
    function feelingCounts(rows){
      var weak=0,strong=0,normal=0;
      rows.forEach(function(x){
        var f=String(x.feeling||"").toLowerCase();
        if(f==="lemah"||f==="sangat lemah")weak++;
        else if(f==="kuat"||f==="sangat kuat")strong++;
        else if(f==="normal")normal++;
      });
      return {weak:weak,strong:strong,normal:normal,total:weak+strong+normal};
    }
    var feelingRecent=feelingCounts(recent),feelingPrior=feelingCounts(prior);
    html+="<div class='ex'><b>Volume 28 hari · "+kmRecent.toFixed(1)+" km</b><span>"+recent.length+" sesi · "+(dur(recent)/3600).toFixed(1)+" jam aktivitas dengan durasi tercatat</span></div>";
    html+="<div class='ex'><b>Perbandingan 28 hari</b><span>"+(change==null?"Belum cukup data pembanding":(change>=0?"+":"")+change.toFixed(1)+"% dibanding 28 hari sebelumnya ("+kmPrior.toFixed(1)+" km)")+"</span></div>";
    html+="<div class='ex'><b>Aktivitas lari terpanjang 28 hari · "+longRecent.toFixed(1)+" km</b><span>Mencakup latihan maupun lomba/event (termasuk BORMAR); bukan otomatis long run latihan atau target yang harus dikejar</span></div>";
    html+="<div class='ex'><b>RPE Garmin rata-rata · "+(avgRpe==null?"Belum cukup data":avgRpe.toFixed(1)+"/10")+"</b><span>"+rpeRecent.length+" dari "+recent.length+" sesi memiliki Self Evaluation yang terbaca</span></div>";
    html+="<div class='ex'><b>Respons nyeri · "+(avgPain==null?"Belum ada feedback":avgPain.toFixed(1)+"/10 rata-rata nilai tertinggi saat/setelah lari")+"</b><span>"+painRecent.length+" dari "+recent.length+" sesi memiliki catatan nyeri; nilai kosong tidak dianggap nol</span></div>";
    html+="<div class='ex'><b>Tren RPE · 28 hari</b><span>"+(avgRpe==null?"Belum ada sampel RPE":avgRpe.toFixed(1)+"/10 dari "+rpeRecent.length+" sesi")+" · pembanding "+(avgPriorRpe==null?"belum cukup data":avgPriorRpe.toFixed(1)+"/10 dari "+priorRpe.length+" sesi")+"</span></div>";
    html+="<div class='ex'><b>Tren Feeling Garmin · 28 hari</b><span>"+(feelingRecent.total?feelingRecent.weak+" lemah · "+feelingRecent.normal+" normal · "+feelingRecent.strong+" kuat dari "+feelingRecent.total+" evaluasi":"Belum ada sampel Feeling")+" · pembanding "+(feelingPrior.total?feelingPrior.weak+" lemah · "+feelingPrior.normal+" normal · "+feelingPrior.strong+" kuat dari "+feelingPrior.total:"belum cukup data")+"</span></div>";
    html+="<div class='ex'><b>Tren nyeri · 28 hari</b><span>"+(avgPain==null?"Belum ada feedback":avgPain.toFixed(1)+"/10 dari "+painRecent.length+" sesi")+" · pembanding "+(avgPriorPain==null?"belum cukup data":avgPriorPain.toFixed(1)+"/10 dari "+priorPain.length+" sesi")+"; tiap sesi memakai nilai tertinggi antara nyeri saat dan setelah lari</span></div>";
    var latest=parsed[0];
    if(latest){
      html+="<div class='ex'><b>Aktivitas terakhir · "+esc(latest.activity.activityName||"Lari")+" · "+latest.km.toFixed(2)+" km</b><span>"+esc(day(latest.activity))+" · RPE "+(latest.rpe==null?"belum tersedia":latest.rpe+"/10")+" · Feeling "+esc(latest.feeling||"belum tersedia")+" · Nyeri "+(latest.pain==null?"belum diisi":latest.pain+"/10")+"</span></div>";
    }
    html+="<div class='src'>Perbandingan respons memakai 28 hari terakhir versus 28 hari sebelumnya. Feeling ditampilkan sebagai jumlah kategori, bukan skor angka. Sampel yang kosong dikecualikan; interpretasi tetap mempertimbangkan intensitas, kondisi kaki, tidur, cuaca, dan fase latihan. Ini bukan skor Training Load Garmin atau prediksi cedera.</div></section>";
    return html;
  }
  global.CoachDashboard={render:render};
})(window);
