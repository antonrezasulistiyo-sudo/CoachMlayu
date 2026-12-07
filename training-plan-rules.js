/* Pure date and race-week rules for CoachMlayu. */
(function(global){
 "use strict";
 var DAY=86400000,WEEK=7*DAY;
 function parseDate(value){
  var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value||""));
  if(!m)return null;
  var y=Number(m[1]),mo=Number(m[2]),d=Number(m[3]),t=Date.UTC(y,mo-1,d),x=new Date(t);
  return x.getUTCFullYear()===y&&x.getUTCMonth()===mo-1&&x.getUTCDate()===d?{key:String(value),time:t,day:x.getUTCDay()}:null;
 }
 function keyAt(t){var x=new Date(t);return x.getUTCFullYear()+"-"+String(x.getUTCMonth()+1).padStart(2,"0")+"-"+String(x.getUTCDate()).padStart(2,"0");}
 function mondayKey(value){var x=parseDate(value);if(!x)return "";return keyAt(x.time-((x.day+6)%7)*DAY);}
 function addDays(value,n){var x=parseDate(value);return x?keyAt(x.time+n*DAY):"";}
 function resolveBlock(input){
  input=input||{};
  var c=input.config||{},def=Number(c.def),min=Number(c.mn),max=Number(c.mx);
  if(!def||!min||!max||min>max)return {start:"",weeks:0,auto:false,error:"Konfigurasi durasi program tidak valid."};
  var race=String(input.race||""),manual=String(input.blockStart||""),auto=!!input.auto;
  if(race&&!parseDate(race))return {start:"",weeks:def,auto:auto,error:"Tanggal race tidak valid."};
  if(manual&&!parseDate(manual))return {start:"",weeks:def,auto:false,error:"Tanggal mulai training block tidak valid."};
  if(race){
   var raceMonday=mondayKey(race),start,weeks;
   if(auto||!manual){weeks=def;start=addDays(raceMonday,-(weeks-1)*7);auto=true;}
   else{
    start=mondayKey(manual);
    var delta=(parseDate(raceMonday).time-parseDate(start).time)/WEEK;
    weeks=Math.round(delta)+1;
    if(delta<0)return {start:start,weeks:weeks,auto:false,error:"Tanggal mulai training block harus berada sebelum minggu race."};
    if(weeks<min||weeks>max)return {start:start,weeks:weeks,auto:false,error:"Jarak tanggal mulai ke race menghasilkan "+weeks+" minggu. Untuk "+(c.n||"jarak ini")+", durasi harus "+(min===max?min:(min+"–"+max))+" minggu agar race week berada di akhir program."};
   }
   return {start:start,weeks:weeks,auto:auto};
  }
  return {start:manual?mondayKey(manual):"",weeks:def,auto:false};
 }
 function raceWeekSchedule(raceDate,raceLabel,easyItems){
  var race=parseDate(raceDate);
  if(!race)return {days:[],easyCount:0,error:"Tanggal race tidak valid."};
  var names=["Sen","Sel","Rab","Kam","Jum","Sab","Min"],raceIndex=(race.day+6)%7;
  var days=names.map(function(n){return [n,"R","Istirahat / persiapan race"];});
  days[raceIndex]=[names[raceIndex],"L","HARI RACE "+String(raceLabel||"race")+" · ikuti strategi pacing dan fueling"];
  if(raceIndex>0)days[raceIndex-1]=[names[raceIndex-1],"R","Istirahat / persiapan race"];
  if(raceIndex<6)days[raceIndex+1]=[names[raceIndex+1],"R","Istirahat setelah race"];
  var items=Array.isArray(easyItems)?easyItems:[];
  var easyCount=0;
  [5,4,3,2].forEach(function(offset){
   var ix=raceIndex-offset;
   if(ix>=0&&ix<7&&easyCount<3){
    days[ix]=[names[ix],"E",String(items[easyCount]||"20–30 menit shakeout/easy sangat ringan · tanpa kualitas")];
    easyCount++;
   }
  });
  return {days:days,easyCount:easyCount,raceIndex:raceIndex};
 }
 global.TrainingPlanRules={parseDate:parseDate,mondayKey:mondayKey,addDays:addDays,resolveBlock:resolveBlock,raceWeekSchedule:raceWeekSchedule};
})(window);
