/* CoachMlayu workout intensity guidance.
 * Pace is a range derived from the saved goal; HR uses personal Garmin zone floors.
 * RPE/talk-test remain primary when pace and HR disagree.
 */
(function(global){
 "use strict";
 function seconds(value){
  if(typeof value==="number"&&isFinite(value))return value;
  var m=/^(\d{1,2}):(\d{2})$/.exec(String(value||"").trim());
  return m?Number(m[1])*60+Number(m[2]):null;
 }
 function paceText(sec){
  if(sec==null||!isFinite(sec))return "";
  var s=Math.round(sec);return Math.floor(s/60)+":"+String(s%60).padStart(2,"0");
 }
 function range(anchor,fast,slow){
  var parts=String(anchor||"").split(/[–-]/),lo=seconds(parts[0]),hi=parts.length>1?seconds(parts[1]):lo;
  return lo==null||hi==null?"":paceText(lo+fast)+"–"+paceText(hi+slow)+"/km";
 }
 function zoneFloors(zones){
  var f=Array.isArray(zones)?zones:zones&&Array.isArray(zones.floors)?zones.floors:null;
  return f&&f.length>=5&&f.slice(0,5).every(function(x,i){return isFinite(Number(x))&&Number(x)>0&&(i===0||Number(x)>Number(f[i-1]));})?f.slice(0,5).map(Number):null;
 }
 function hrText(zone,zones){
  var f=zoneFloors(zones);if(!f)return "Belum tersedia · gunakan talk test dan RPE";
  var map={Z1:"Z1 · ≤"+(f[1]-1)+" bpm",Z2:"Z2 · "+f[1]+"–"+(f[2]-1)+" bpm",Z3:"Z3 · "+f[2]+"–"+(f[3]-1)+" bpm",Z4:"Z4 · "+f[3]+"–"+(f[4]-1)+" bpm",Z5:"Z5 · ≥"+f[4]+" bpm"};
  if(zone==="Z1–Z2")return "Z1–Z2 · "+f[0]+"–"+(f[2]-1)+" bpm";
  if(zone==="Z3–Z4")return "Z3–Z4 · "+f[2]+"–"+(f[4]-1)+" bpm";
  if(zone==="Z4–Z5")return "Z4–Z5 · ≥"+f[3]+" bpm";
  return map[zone]||"Tidak dijadikan target";
 }
 function classify(type,description,distance){
  var t=String(type||"").toUpperCase(),d=String(description||"").toLowerCase(),dist=String(distance||"");
  if(t==="R"||/\brest\b|istirahat penuh|tanpa lari/.test(d))return "rest";
  if(/hari race|race day/.test(d))return "race";
  if(/recovery easy|recovery run|recovery jog/.test(d)||t==="RECOVERY")return "recovery";
  if(/tanjakan|hill repeat/.test(d))return "hills";
  if(/marathon effort|\bmp\b/.test(d))return "marathon";
  if(/steady/.test(d))return "steady";
  if(/threshold|tempo/.test(d))return "threshold";
  if(t==="Q"&&dist==="5"&&/[×x]/.test(d))return "5k";
  if(t==="Q"&&dist==="10"&&/[×x]/.test(d))return "10k";
  if(/600 m|4×1 km/.test(d))return "5k";
  if(/5×1 km|interval|repetisi/.test(d))return "10k";
  if(t==="Q")return "threshold";
  if(t==="L"||/long easy|long run/.test(d))return "long";
  if(/strides/.test(d))return "easy";
  return "easy";
 }
 function build(input){
  input=input||{};var kind=input.kind||"easy",p=input.paces||{},zones=input.hrZones||null;
  var pace="",hrZone="",rpe="",cue="",action=String(input.adaptiveAction||"").toUpperCase();
  if(action==="REST")return {kind:"rest",adaptiveAction:action,pace:"Tidak ada target pace · istirahat",hr:"Tidak ada target HR",hrSource:"—",rpe:"—",cue:"Adaptive Readiness: tunda sesi lari. Evaluasi gejala; jangan mengganti sesi yang terlewat dengan latihan tambahan."};
  if(action==="MODIFY"){
   var quality=["steady","threshold","10k","5k","marathon","hills","race"].indexOf(kind)>-1;
   var baseEasy=range(p.easy,15,30);
   var f=zoneFloors(zones);
   return {kind:quality?"recovery":"easy",adaptiveAction:action,pace:baseEasy||"Easy sangat ringan · tanpa target pace",hr:quality?hrText("Z1",zones):hrText("Z1–Z2",zones),hrSource:input.hrSource||"zona HR pribadi",rpe:"2–3/10",cue:quality?"Adaptive Readiness MODIFY: tunda tempo/interval/MP/hill dan evaluasi ulang race effort. Ganti dengan istirahat atau 20–40 menit sangat ringan hanya jika berjalan normal, nyeri tidak meningkat, dan pemanasan nyaman.": "Adaptive Readiness MODIFY: turunkan tuntutan; pace boleh lebih lambat dari rentang ini. Hentikan bila gejala bertambah.",};
  }
  if(kind==="rest")return {kind:kind,pace:"Tidak ada target pace",hr:"Tidak ada target HR",hrSource:"—",rpe:"—",cue:"Istirahat atau mobilitas ringan sesuai kenyamanan."};
  if(kind==="race")return {kind:kind,pace:"Ikuti strategi race yang disimpan",hr:"Pantau respons; jangan mengejar HR/pace saat kondisi tidak mendukung",hrSource:input.hrSource||"zona HR pribadi",rpe:"Terkontrol sesuai strategi race",cue:"Mulai konservatif dan sesuaikan dengan rute, cuaca, serta kondisi tubuh."};
  if(kind==="easy"){pace=p.easy?(String(p.easy).indexOf("/km")>-1?p.easy:p.easy+"/km"):"";hrZone="Z2";rpe="3–4/10";cue="Bisa berbicara dalam kalimat penuh; turunkan pace bila HR melewati batas easy pribadi.";}
  else if(kind==="recovery"){pace=range(p.easy,15,30);hrZone="Z1";rpe="2–3/10";cue="Sangat ringan dan terasa pulih; boleh lebih lambat atau run-walk.";}
  else if(kind==="long"){pace=range(p.easy,0,15);hrZone="Z2";rpe="3–4/10";cue="Tetap conversational; HR bukan untuk dikejar dan usahakan tidak masuk Z3 berkepanjangan.";}
  else if(kind==="steady"){pace=range(p.mp,30,60);hrZone="Z3";rpe="5/10";cue="Mantap tetapi masih terkendali; bukan tempo keras.";}
  else if(kind==="threshold"){pace=range(p.tempo,-5,10);hrZone="Z3–Z4";rpe="6–7/10";cue="Kuat-terkendali; hanya beberapa kata per napas, jangan sprint.";}
  else if(kind==="10k"){pace=range(p.p10,-5,5);hrZone="Z4";rpe="7–8/10";cue="Keras tetapi stabil; HR dapat terlambat naik, gunakan RPE untuk repetisi pendek.";}
  else if(kind==="5k"){pace=range(p.p5,-5,5);hrZone="Z4–Z5";rpe="8–9/10";cue="Repetisi cepat dengan teknik tetap rapi; HR sering tertinggal, jangan memaksakan angka HR.";}
  else if(kind==="marathon"){pace=range(p.mp,-5,10);hrZone="Z3";rpe="5–6/10";cue="Marathon effort terkendali; bukan target pace wajib, terutama saat panas atau tanjakan.";}
  else if(kind==="hills"){pace="Berbasis usaha · abaikan pace/km";hrZone="Z3–Z4";rpe="7–8/10";cue="Jaga langkah dan usaha; turunan tetap ringan, jangan mengejar kecepatan.";}
  else {pace=p.easy||"";hrZone="Z2";rpe="3–4/10";cue="Gunakan talk test dan kendalikan usaha.";}
  return {kind:kind,adaptiveAction:action||"MAINTAIN",pace:pace||"Tidak ditetapkan · gunakan effort",hr:hrText(hrZone,zones),hrSource:input.hrSource||"zona HR pribadi",rpe:rpe,cue:(action==="PROGRESS"?"Adaptive Readiness PROGRESS: pace tetap mengikuti target race; progresi hanya pada dosis latihan yang disetujui. ":action==="MAINTAIN"?"Adaptive Readiness MAINTAIN: pertahankan dosis; jangan mempercepat pace. ":"")+cue};
 }
 global.WorkoutGuidance={build:build,classify:classify,zoneFloors:zoneFloors};
})(window);
