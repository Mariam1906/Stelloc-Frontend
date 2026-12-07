import assert from "node:assert/strict";
const url=process.env.DEPLOYMENT_URL || "http://127.0.0.1:3001";
const base=new URL(url);
if (!["https:","http:"].includes(base.protocol)) throw new Error("Invalid DEPLOYMENT_URL protocol");
if (process.env.CI && process.env.DEPLOYMENT_URL && base.hostname!=="127.0.0.1" && base.hostname!=="localhost" && !/\.vercel\.app$/.test(base.hostname)) throw new Error("CI external smoke accepts only Vercel preview URLs");
for(const route of ["/","/help","/status","/privacy","/terms","/support"]){
 const response=await fetch(new URL(route,base),{redirect:"error",signal:AbortSignal.timeout(20000)});
 assert.equal(response.status,200,route+" unavailable");
 const html=await response.text();
 assert.match(html,/<main\b/,route+" missing main landmark");
 if(/<script[^>]+src=["']https?:\/\//i.test(html))throw new Error("Unexpected externally hosted script "+route);
 console.log("[smoke] "+route+" OK");
}
