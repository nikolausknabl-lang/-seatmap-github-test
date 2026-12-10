import { chromium } from 'playwright';
import fs from 'node:fs';
const origin = 'https://tickets.staatstheater.bayern/rth.webshop/';
const events = [43269,43271,43372,43451];
const count = (rows, key) => rows.reduce((out, row) => { const k = String(key(row)); out[k]=(out[k]||0)+1;return out; },{});
const browser = await chromium.launch({headless:true});
const context = await browser.newContext({timezoneId:'Europe/Berlin'});
const page = await context.newPage();
const result = [];
let bodies = {}, target = null, paths = new Set();
page.on('response',async r=>{
 const u=new URL(r.url());
 if (!u.pathname.includes('/seatmap/api/public/')) return;
 const event=target; const kind=u.pathname.split('/').at(-2);
 if (!u.pathname.split('/').at(-1).endsWith(`-${event}`)) return;
 paths.add(kind);
 try {const body=await r.json(); if(event===target&&body&&typeof body==='object')bodies[kind]=body;}catch{}
});
try {
 await page.goto(origin,{waitUntil:'domcontentloaded',timeout:30000});
 for (const id of events) {
  target=id; bodies={}; paths=new Set();
  try {
   await page.goto(`${origin}webticket/selectseat?eventId=${id}&el=true`,{waitUntil:'domcontentloaded',timeout:30000});
   await page.locator('#seatmap[ready=true], #substitutePlanPreview, #selectionSubmit').first().waitFor({state:'attached',timeout:12000}).catch(()=>{});
   for(let i=0;i<12;i++){if(bodies.mapping&&bodies.availability||page.url().includes('bestseatselect'))break; await page.waitForTimeout(500);}
   if(page.url().includes('bestseatselect')) await page.locator('img[src*="substituteplans"]').first().waitFor({state:'attached',timeout:8000}).catch(()=>{});
   const ui=await page.evaluate(()=>({title:document.querySelector('h1')?.textContent.trim(),freeCircles:document.querySelectorAll('#seatmap [data-role=seat]').length,hasPreview:!!document.querySelector('img[src*=substituteplans]'),previewFile:[...document.images].find(e=>e.src.includes('substituteplans'))?.src.split('/').at(-1),priceOffers:[...document.querySelectorAll('input[id^=amount]')].map(e=>({label:e.getAttribute('data-salestypetext'),price:e.getAttribute('data-price'),max:e.max})),hasInteractive:!!document.querySelector('#seatmap svg'),hasPlanLink:[...document.querySelectorAll('a')].some(a=>a.textContent.includes('Zur Saalplanbuchung'))}));
   const before = bodies.availability ? {expired:bodies.availability.expired, timestamp:bodies.availability.timestamp, expiresIn:bodies.availability.expiresIn, expiryTimestamp:bodies.availability.expiryTimestamp} : null;
   if (before?.expired === true) {
    bodies={}; await page.reload({waitUntil:'domcontentloaded',timeout:30000});
    await page.locator('#seatmap[ready=true]').waitFor({state:'attached',timeout:12000}).catch(()=>{});
    for(let i=0;i<20;i++){if(bodies.mapping&&bodies.availability)break;await page.waitForTimeout(500);}
   }
   const a=bodies.availability,m=bodies.mapping,g=bodies.seatmap;
   let crossTab=null; let geometrySample=null;
   if(a?.seats?.length && m?.seats?.length){let sid=0; const codes=new Map(a.seats.map(t=>[sid+=t[0],t[1]]));sid=0;crossTab=count(m.seats,t=>`${t[1]} / ${codes.get(sid+=t[0])}`);}
   if(g?.areas?.length){const area=g.areas[0],block=area.blocks?.find(b=>b.rows?.length)||{},row=block.rows?.[0]||{},group=row.seatGroups?.[0]||{}; geometrySample={blockKeys:Object.keys(block),rowKeys:Object.keys(row),groupKeys:Object.keys(group),seatKeys:Object.keys(group.seats?.[0]||{})};}
   const item={event:id,before,after:a?{expired:a.expired,timestamp:a.timestamp,expiresIn:a.expiresIn,expiryTimestamp:a.expiryTimestamp}:null,crossTab,geometrySample,route:new URL(page.url()).pathname,ui,publicResources:[...paths],availability:a?{keys:Object.keys(a),seats:a.seats?.length,types:count(a.seats||[],s=>Array.isArray(s)?`tuple${s.length}`:typeof s),statusHistogram:count(a.seats||[],s=>Array.isArray(s)?s[1]:'free-id'),generalAdmissions:a.generalAdmissions?.length}:null,mapping:m?{keys:Object.keys(m),seats:m.seats?.length,statusHistogram:count(m.seats||[],s=>Array.isArray(s)?s[1]:s.status),tupleLengths:count(m.seats||[],s=>Array.isArray(s)?s.length:0),holdCount:(m.seats||[]).filter(s=>Array.isArray(s)?s[3]?.length:s.holdId).length,generalAdmissions:m.generalAdmissions?.length,priceCategoryKeys:Object.keys(m.priceCategories?.[0]||{})}:null,geometry:g?{keys:Object.keys(g),areas:g.areas?.length,areaKeys:Object.keys(g.areas?.[0]||{})}:null};
   result.push(item);console.log(JSON.stringify(item));
  }catch(e){result.push({event:id,error:String(e.message).slice(0,150)});}
 }
}finally{await browser.close();fs.mkdirSync('seatmap-output',{recursive:true});fs.writeFileSync('seatmap-output/public-inventory-audit.json',JSON.stringify(result,null,2));}
