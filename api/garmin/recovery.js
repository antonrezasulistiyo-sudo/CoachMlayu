// Read-only Garmin recovery data. Uses documented Garmin Personal API endpoints.
const BASE="https://personal.connectapi.garmin.com";
const { requireAccess } = require("../../lib/garmin-auth");
module.exports=async function handler(req,res){
  res.setHeader("Cache-Control","no-store");
  res.setHeader("Content-Type","application/json; charset=utf-8");
  if(req.method!=="GET"){res.setHeader("Allow","GET");return res.status(405).json({ok:false,error:"Method not allowed"});}
  if(!requireAccess(req,res))return;
  const key=process.env.GARMIN_PERSONAL_API_KEY;
  if(!key||!key.trim())return res.status(503).json({ok:false,error:"GARMIN_PERSONAL_API_KEY tidak tersedia di backend."});
  const raw=Number(req.query.days||28),days=Number.isFinite(raw)?Math.max(7,Math.min(42,Math.floor(raw))):28;
  const end=new Date(),start=new Date(end.getTime()-(days-1)*86400000);
  const iso=d=>d.toISOString().slice(0,10),from=iso(start),to=iso(end);
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),25000);
  try{
    const tr=await fetch(BASE+"/personalapitoken-service/personal-api/personal-api-key/token",{method:"POST",headers:{Authorization:"ApiKey "+key.trim(),Accept:"*/*"},signal:controller.signal});
    if(!tr.ok)return res.status(502).json({ok:false,error:"Garmin gagal menerbitkan access token (HTTP "+tr.status+")."});
    const token=(await tr.text()).trim();if(!token)return res.status(502).json({ok:false,error:"Garmin mengembalikan token kosong."});
    const headers={Authorization:"Bearer "+token,Accept:"*/*"};
    const specs={
      hrv:BASE+"/hrv-service/hrv/daily/"+from+"/"+to,
      sleep:BASE+"/sleep-service/sleep/dailySleepSummariesByDate?startDate="+from+"&endDate="+to,
      bodyBattery:BASE+"/wellness-service/wellness/bodyBattery/reports/daily?startDate="+from+"&endDate="+to,
      dailySummary:BASE+"/usersummary-service/v2/dailysummaries?startDate="+from+"&endDate="+to
    };
    const names=Object.keys(specs);
    const results=await Promise.all(names.map(async name=>{
      try{
        const rr=await fetch(specs[name],{headers,signal:controller.signal});
        if(!rr.ok)return [name,{ok:false,status:rr.status,data:null}];
        const body=await rr.json();return [name,{ok:true,status:rr.status,data:body}];
      }catch(e){return [name,{ok:false,error:e&&e.name==="AbortError"?"timeout":"request_failed",data:null}];}
    }));
    const sources={};results.forEach(([name,value])=>sources[name]=value);
    // Garmin's dailyHeartRate endpoint contains restingHeartRate for an individual calendar date.
    // Fetch the latest four dates so the newest completed day can populate the check-in.
    const heartRateDates=[];
    for(let offset=0;offset<4;offset++){const d=new Date(end.getTime()-offset*86400000);heartRateDates.push(iso(d));}
    const heartRateResults=await Promise.all(heartRateDates.map(async date=>{
      try{
        const rr=await fetch(BASE+"/wellness-service/wellness/dailyHeartRate?date="+date,{headers,signal:controller.signal});
        if(!rr.ok)return {date,ok:false,status:rr.status,data:null};
        const body=await rr.json();return {date,ok:true,status:rr.status,data:body};
      }catch(e){return {date,ok:false,error:e&&e.name==="AbortError"?"timeout":"request_failed",data:null};}
    }));
    const heartRateRows=heartRateResults.filter(x=>x.ok&&x.data).map(x=>{
      const body=x.data;
      if(Array.isArray(body))return body.map(v=>Object.assign({calendarDate:x.date},v));
      if(body&&Array.isArray(body.dailyHeartRateDTO))return body.dailyHeartRateDTO.map(v=>Object.assign({calendarDate:x.date},v));
      return [Object.assign({calendarDate:x.date},body)];
    }).flat();
    sources.heartRateDaily={
      ok:heartRateRows.length>0,
      status:heartRateRows.length?200:(heartRateResults.find(x=>!x.ok)||{}).status||null,
      data:heartRateRows,
      errors:heartRateResults.filter(x=>!x.ok).map(x=>({date:x.date,status:x.status||null,error:x.error||null}))
    };
    return res.status(200).json({ok:true,from,to,days,fetchedAt:new Date().toISOString(),sources});
  }catch(e){return res.status(502).json({ok:false,error:e&&e.name==="AbortError"?"Permintaan recovery Garmin timeout.":"Tidak dapat mengambil data recovery Garmin."});}
  finally{clearTimeout(timeout);}
};
