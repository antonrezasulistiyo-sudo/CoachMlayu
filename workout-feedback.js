/* Isolated Workout Feedback renderer for CoachMlayu. */
(function(w){
  "use strict";
  function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function render(activities,records){
    var all=Array.isArray(activities)?activities:[];
    function isRun(a){
      if(w.EnduranceBridge&&typeof w.EnduranceBridge.isRun==="function")return w.EnduranceBridge.isRun(a);
      var types=[a&&a.activityType,a&&a.activityTypeDTO,a&&a.activityTypeDto,a&&a.sportTypeDTO],keys=[];
      types.forEach(function(t){if(typeof t==="string")keys.push(t);else if(t&&typeof t==="object")keys.push(t.typeKey,t.typeName,t.sportType,t.name);});
      keys.push(a&&a.activityTypeKey,a&&a.sportTypeKey,a&&a.sportType);
      return keys.some(function(v){return /run|trail|treadmill/i.test(String(v||""));});
    }
    var runs=all.filter(isRun).slice().sort(function(a,b){
      return String(b.startTimeLocal||b.startTimeGMT||"").localeCompare(String(a.startTimeLocal||a.startTimeGMT||""));
    }).slice(0,8);
    records=records||{};
    var h="<h2>Workout Feedback · respons setelah lari</h2><p class='mu'>Aktivitas dan jarak dibaca dari Garmin. RPE/feeling otomatis ditampilkan bila Garmin menyediakan Self Evaluation. Nyeri tetap perlu kamu isi sendiri.</p>";
    if(!runs.length)return h+"<div class='warn'>Belum ada aktivitas lari yang diterima. Tekan Sinkronisasi Garmin, lalu periksa kembali.</div>";
    runs.forEach(function(a){
      var id=String(a.activityId||a.activityIdPk||a.id||"");
      if(!id)return;
      var v=records[id]||{},g=a.garminSelfEvaluation||{};
      var name=esc(a.activityName||"Lari");
      var date=esc(String(a.startTimeLocal||a.startTimeGMT||"").replace("T"," ").slice(0,16));
      var km=((Number(a.distance)||0)/1000).toFixed(2);
      var rpe=g.rpe==null?"Belum tersedia":esc(Number(g.rpe).toFixed(1).replace(/\.0$/,"")+"/10");
      var feeling=g.feeling?esc(g.feeling):"Belum tersedia";
      h+="<article class='ex'><b>"+name+" · "+km+" km</b><span>"+date+"</span>";
      h+="<div class='ex'><b>RPE Garmin: "+rpe+"</b><span>Feeling Garmin: "+feeling+"</span></div>";
      if(!g.available)h+="<p class='mu'>Data Self Evaluation belum terbaca dari sinkronisasi Garmin.</p>";
      else if(!g.evaluated)h+="<p class='mu'>Belum ada Self Evaluation untuk aktivitas ini. Atur Self Evaluation pada jam ke Always agar dapat dicatat.</p>";
      h+="<div class='lgrow'><label>Nyeri saat lari 0–10<input type='number' min='0' max='10' step='1' data-activity-id='"+esc(id)+"' data-feedback-field='painDuring' placeholder='Belum diisi' value='"+esc(v.painDuring==null?"":v.painDuring)+"' onchange='saveWorkoutFeedback(this.dataset.activityId,this.dataset.feedbackField,this.value)'></label>";
      h+="<label>Nyeri setelah lari 0–10<input type='number' min='0' max='10' step='1' data-activity-id='"+esc(id)+"' data-feedback-field='painAfter' placeholder='Belum diisi' value='"+esc(v.painAfter==null?"":v.painAfter)+"' onchange='saveWorkoutFeedback(this.dataset.activityId,this.dataset.feedbackField,this.value)'></label></div></article>";
    });
    return h;
  }
  w.WorkoutFeedback={render:render};
})(window);
