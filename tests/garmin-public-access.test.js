"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");

const root=path.join(__dirname,"..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");

test("Garmin profile no longer asks for a separate Vercel access code",()=>{
 const html=read("index.html");
 assert.doesNotMatch(html,/garmin-access-code|saveGarminAccessCode|clearGarminAccessCode|coachmlayu_access_code|COACHMLAYU_ACCESS_CODE/);
 assert.match(html,/function garminHeaders\(\)\{return \{"Accept":"application\/json"\};\}/);
 assert.match(html,/Uji koneksi Garmin/);
});

test("all Garmin read-only endpoints are free of the removed app access gate",()=>{
 for(const file of ["activities.js","activity-feedback.js","hr-zones.js","recovery.js","status.js"]){
  const source=read("api/garmin/"+file);
  assert.doesNotMatch(source,/requireAccess|garmin-auth/,"unexpected access gate in "+file);
  assert.match(source,/GARMIN_PERSONAL_API_KEY/,"server-side Garmin key should remain in "+file);
 }
 assert.equal(fs.existsSync(path.join(root,"lib","garmin-auth.js")),false);
});
