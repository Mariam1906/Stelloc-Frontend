import { mkdirSync,writeFileSync } from "node:fs";
mkdirSync("release-evidence",{recursive:true});
writeFileSync("release-evidence/manifest.json",JSON.stringify({schema:1,commit:process.env.GITHUB_SHA||"local",run:process.env.GITHUB_RUN_ID||"local",environment:process.env.VERCEL_ENV||"ci-testnet",timestamp:new Date().toISOString(),checks:["unit","lint","typecheck","build","accessibility","responsive","visual","dependency-audit","deployment-smoke"],note:"Checks run in mocked/local CI; no real Stellar settlement or production uptime has been proven."},null,2)+"\n");
