import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {validateEnv} from "../scripts/validate-env.mjs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("build-time stage validation isolates preview from production",()=>{
 const base={NEXT_PUBLIC_STELLAR_NETWORK:"testnet",NEXT_PUBLIC_BACKEND_URL:"https://preview.api.example",STELLOC_PRODUCTION_BACKEND_URL:"https://api.example"};
 assert.equal(validateEnv({...base,VERCEL_ENV:"preview",NEXT_PUBLIC_APP_STAGE:"preview"}).stage,"preview");
 assert.throws(()=>validateEnv({...base,VERCEL_ENV:"preview",NEXT_PUBLIC_APP_STAGE:"production"}));
 assert.throws(()=>validateEnv({...base,VERCEL_ENV:"preview",NEXT_PUBLIC_APP_STAGE:"preview",NEXT_PUBLIC_BACKEND_URL:"https://api.example"}));
 assert.throws(()=>validateEnv({...base,VERCEL_ENV:"preview",NEXT_PUBLIC_APP_STAGE:"preview",NEXT_PUBLIC_BACKEND_URL:"http://127.0.0.1:3000"}));
 assert.throws(()=>validateEnv({...base,VERCEL_ENV:"production",NEXT_PUBLIC_APP_STAGE:"production"}));
 assert.equal(validateEnv({...base,VERCEL_ENV:"production",NEXT_PUBLIC_APP_STAGE:"production",NEXT_PUBLIC_BACKEND_URL:"https://api.example"}).stage,"production");
 assert.throws(()=>validateEnv({VERCEL_ENV:"preview",NEXT_PUBLIC_APP_STAGE:"preview"}));
 assert.throws(()=>validateEnv({...base,NEXT_PUBLIC_STELLAR_NETWORK:"public"}));
});
test("only allowlisted event names without arbitrary user fields",()=>{
 const route=read("app/api/analytics/route.ts");
 const client=read("app/analytics.ts");
 for(const event of ["help_opened","help_topic_viewed","wallet_connect_clicked","allocation_started","payment_started"]){
   assert.ok(route.includes(event));assert.ok(client.includes(event));
 }
 assert.match(route,/Object\.keys\(item\)\.length !== 2/);
 assert.match(route,/status:204/);
 assert.match(client,/localStorage\.removeItem/);
 assert.doesNotMatch(client,/walletAddress|paymentId|connectionCode|userId/);
});
test("public pages avoid pretending deployment is production-ready",()=>{
 for(const path of ["app/help/page.tsx","app/status/page.tsx","app/privacy/page.tsx","app/terms/page.tsx","app/support/page.tsx"])assert.ok(read(path).includes("export default"));
 assert.match(read("app/status/page.tsx"),/no incident feed is connected/);
 assert.match(read("app/workspace-context.tsx"),/href="\/privacy"/);
});
