// Read-only Garmin recovery data. Uses documented Garmin Personal API endpoints.
const BASE="https://personal.connectapi.garmin.com";
module.exports=async function handler(req,res){
  res.setHeader("Cache-Control","no-store");
  res.setHeader("Content-Type","application/json; charset=utf-8");
  if(req.method!=="GET"){res.setHeader("Allow","GET");return res.status(405).json({ok:false,error:"Method not allowed"});}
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
    return res.status(200).json({ok:true,from,to,days,fetchedAt:new Date().toISOString(),sources});
  }catch(e){return res.status(502).json({ok:false,error:e&&e.name==="AbortError"?"Permintaan recovery Garmin timeout.":"Tidak dapat mengambil data recovery Garmin."});}
  finally{clearTimeout(timeout);}
};
