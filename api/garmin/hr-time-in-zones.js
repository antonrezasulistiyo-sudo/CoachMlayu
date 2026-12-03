// Read per-activity HR time-in-zone data. Garmin key/token remain server-side.
const BASE = "https://personal.connectapi.garmin.com";
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "GET") { res.setHeader("Allow","GET"); return res.status(405).json({ok:false,error:"Method not allowed"}); }
  const raw = String(req.query.ids || "");
  const ids = [...new Set(raw.split(",").map(x=>x.trim()).filter(x=>/^\d{1,20}$/.test(x)))].slice(0,30);
  if (!ids.length) return res.status(400).json({ok:false,error:"Tidak ada activity ID yang valid."});
  const key=process.env.GARMIN_PERSONAL_API_KEY;
  if(!key || !key.trim()) return res.status(503).json({ok:false,error:"GARMIN_PERSONAL_API_KEY tidak tersedia di backend."});
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),55000);
  try {
    const tr=await fetch(BASE+"/personalapitoken-service/personal-api/personal-api-key/token",{method:"POST",headers:{Authorization:"ApiKey "+key.trim(),Accept:"*/*"},signal:controller.signal});
    if(!tr.ok) return res.status(502).json({ok:false,error:"Garmin gagal menerbitkan access token (HTTP "+tr.status+")."});
    const token=(await tr.text()).trim();
    if(!token) return res.status(502).json({ok:false,error:"Garmin mengembalikan token kosong."});
    const results=new Array(ids.length); let cursor=0;
    async function worker(){
      while(true){
        const ix=cursor++; if(ix>=ids.length)return;
        const id=ids[ix];
        try{
          const rr=await fetch(BASE+"/activity-service/activity/"+id+"/hrTimeInZones",{headers:{Authorization:"Bearer "+token,Accept:"*/*"},signal:controller.signal});
          if(!rr.ok){results[ix]={activityId:id,ok:false,status:rr.status};continue;}
          const zones=await rr.json();
          results[ix]={activityId:id,ok:true,zones:Array.isArray(zones)?zones:[]};
        }catch(e){results[ix]={activityId:id,ok:false,error:e&&e.name==="AbortError"?"timeout":"request_failed"};}
      }
    }
    await Promise.all([worker(),worker(),worker()]);
    const ok=results.filter(x=>x&&x.ok).length;
    const failures={};results.forEach(x=>{if(x&&!x.ok){const reason=x.status?"HTTP_"+x.status:(x.error||"unknown");failures[reason]=(failures[reason]||0)+1;}});
    return res.status(200).json({ok:true,requested:ids.length,succeeded:ok,failed:ids.length-ok,failures,fetchedAt:new Date().toISOString(),activities:results});
  }catch(e){
    return res.status(502).json({ok:false,error:e&&e.name==="AbortError"?"Permintaan zona HR timeout.":"Tidak dapat mengambil zona HR aktivitas."});
  }finally{clearTimeout(timeout);}
};
