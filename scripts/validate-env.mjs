import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
/** Controlled env stages: local, preview, staging, production; no automatic localhost fallback remotely. */
export function validateEnv(env=process.env){
 const vercel=env.VERCEL_ENV;
 if(vercel && !["development","preview","production"].includes(vercel)) throw new Error("Invalid VERCEL_ENV");
 const stage=env.NEXT_PUBLIC_APP_STAGE || (vercel==="production"?"production":vercel==="preview"?"preview":"development");
 if(!["development","preview","staging","production"].includes(stage))throw new Error("Invalid NEXT_PUBLIC_APP_STAGE");
 if(vercel==="production" && stage!=="production")throw new Error("Production Vercel deployment must use production stage");
 if(vercel==="preview" && stage==="production")throw new Error("Preview must never use production stage");
 if(vercel==="preview" && stage==="staging" && env.VERCEL_GIT_COMMIT_REF==="main")throw new Error("main is reserved for production");
 if(env.NEXT_PUBLIC_STELLAR_NETWORK && env.NEXT_PUBLIC_STELLAR_NETWORK!=="testnet")throw new Error("Only Stellar Testnet is supported");
 if(stage==="production" && env.NEXT_PUBLIC_STELLAR_NETWORK!=="testnet")throw new Error("Production stage requires explicit testnet network");
 const value=env.NEXT_PUBLIC_BACKEND_URL;
 if(!value){
   if(stage!=="development" || vercel)throw new Error("NEXT_PUBLIC_BACKEND_URL is required for non-local builds");
   return {stage,backend:"http://127.0.0.1:3000"};
 }
 if(/\s/.test(value)||value.includes("#")||value.includes("?"))throw new Error("Backend URL must not contain whitespace, query or fragments");
 let url;try{url=new URL(value);}catch{throw new Error("NEXT_PUBLIC_BACKEND_URL must be absolute")}
 if(url.username||url.password)throw new Error("Backend URL must not contain credentials");
 if(!["http:","https:"].includes(url.protocol))throw new Error("Unsupported backend protocol");
 if(url.pathname!=="/" || url.search || url.hash)throw new Error("Backend URL must be an origin without a path");
 if(stage!=="development" && url.protocol!=="https:")throw new Error("Non-local backend URL must be HTTPS");
 if(stage!=="development" && ["localhost","127.0.0.1","0.0.0.0"].includes(url.hostname))throw new Error("Non-local backend must not point to localhost");
 const prod=env.STELLOC_PRODUCTION_BACKEND_URL;
 if(stage!=="production" && prod){
   let production;try{production=new URL(prod);}catch{throw new Error("Invalid STELLOC_PRODUCTION_BACKEND_URL")}
   if(url.origin===production.origin)throw new Error("Preview/staging/development backend matches production backend");
 }
 if(stage!=="production" && /(^|[.-])prod(uction)?([.-]|$)/i.test(url.hostname))throw new Error("Non-production stage points to a production-named backend");
 if(stage==="production" && !prod)throw new Error("Production stage requires STELLOC_PRODUCTION_BACKEND_URL verification");
 if(stage==="production" && prod && url.origin!==new URL(prod).origin)throw new Error("Production backend differs from approved production backend");
 return {stage,backend:url.origin};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 const result=validateEnv();
 console.log("Validated public frontend deployment stage:",result.stage);
}
