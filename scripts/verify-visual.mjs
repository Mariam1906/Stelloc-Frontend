import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync,writeFileSync } from "node:fs";
const browser=await chromium.launch({headless:true});
mkdirSync("release-evidence/visual",{recursive:true});
try{
 for(const [name,width,height] of [["mobile",375,812],["desktop",1280,800]]){
   const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce"});
   const page=await context.newPage();
   await page.goto("http://127.0.0.1:3001/help",{waitUntil:"networkidle"});
   await page.screenshot({path:"release-evidence/visual/"+name+"-help.png",fullPage:true,animations:"disabled"});
   assert.equal(await page.locator("h1").count(),1);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,"Horizontal layout overflow");
   await context.close();
 }
 writeFileSync("release-evidence/visual/README.txt","Two deterministic viewport screenshots captured for reviewer visual comparison. Baseline approval is manual; screenshots alone are not automated pixel-diff regression testing.\n");
 console.log("Visual evidence captured at mobile and desktop widths.");
}finally{await browser.close();}
