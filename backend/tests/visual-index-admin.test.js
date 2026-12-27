import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import express from "express";
import { RUNTIME_DIR, MODEL_KEY } from "../src/config/visual-search.js";
import { fingerprint } from "../src/utils/catalog-image.js";
import { writeIndex, loadIndex } from "../src/services/catalog-index.service.js";
import { acquireVisualLock, assertSearchAvailable } from "../src/utils/visual-search-lock.js";
import { EmbeddingWorker } from "../src/utils/image-embedding.js";

process.env.JWT_SECRET = "synthetic-step6d-unit-test-only";
const users = new Map([[1,{id:1,role:"ADMIN",isActive:true,password:"synthetic-hash"}],
  [2,{id:2,role:"STAFF",isActive:true,password:"synthetic-hash"}],
  [3,{id:3,role:"CUSTOMER",isActive:true,password:"synthetic-hash"}],
  [4,{id:4,role:"ADMIN",isActive:false,password:"synthetic-hash"}]]);
globalThis.prisma = { user: { findUnique: async ({where}) => users.get(where.id) } };
const { createIndexManager } = await import("../src/services/visual-index-admin.service.js");
const { createVisualIndexRouter } = await import("../src/routes/visual-index.routes.js");
const { generateAccessToken, passwordVersion } = await import("../src/utils/jwt.js");
const { visualSearchService } = await import("../src/services/visual-search.service.js");
await fs.mkdir(RUNTIME_DIR,{recursive:true});
const dir = await fs.mkdtemp(path.join(RUNTIME_DIR, "step6d-tests-"));
const bytes = Buffer.from("synthetic-image-bytes-only"), hash = fingerprint(bytes);
const vector = Array.from({length:512},(_,i)=>Number(i===0));
const image = (id=37,productId=18,url="/uploads/products/test.jpg") => ({imageId:id,productId,imageUrl:url,fingerprint:hash,embedding:vector});
const index = images => ({format:1,modelKey:MODEL_KEY,builtAt:"2026-11-27T00:00:00.000Z",images,summary:{skipped:[]}});
const readImage = async () => ({bytes,fingerprint:hash,extension:".jpg"});
const ready = async () => ({artifactsVerified:true,memoryAvailable:true,loaded:false});
let n=0;
async function fixture({images=[image()],products,rows,embed,readiness=ready,publish,budgetMs}={}) {
  const indexPath=path.join(dir, "index-"+(++n)+".json");
  await writeIndex(index(images), indexPath);
  products ||= [{id:18,isActive:true,stock:2,sizes:[{stock:2}],images:[{id:901,imageUrl:images[0]?.imageUrl}]}];
  const db={product:{count:async opts=>opts?3:5,findMany:async()=>products},
    productImage:{findMany:async()=>rows||[{id:901,productId:18,imageUrl:images[0]?.imageUrl}]}};
  let calls=0;
  const worker={embed:async(...args)=>{calls++;return embed?embed(...args):{embedding:vector,metrics:{inferenceMs:1}};}};
  return {manager:createIndexManager({db,indexPath,worker,readiness,readImage,publish,budgetMs}),db,indexPath,calls:()=>calls};
}
test("status uses current eligibility, counts, file size, current image associations and actual index timestamp",async()=>{
  const f=await fixture({images:[image(),image(38),image(40,19)]});
  const status=await f.manager.status();
  assert.equal(status.totalProducts,5);assert.equal(status.availableProducts,3);
  assert.equal(status.indexedProducts,2);assert.equal(status.indexedImages,3);assert.equal(status.eligibleIndexedProducts,1);
  assert.equal(status.coverage.indexedOfCatalog,2/5);assert.equal(status.coverage.eligibleOfAvailable,1/3);
  assert.equal(status.indexBytes,(await fs.stat(f.indexPath)).size);assert.equal(status.lastSuccessfulRefresh,"2026-11-27T00:00:00.000Z");
});
test("refresh returns queued immediately; duplicate managers and CLI lock conflict; progress completes incrementally",async()=>{
  let unblock;const gate=new Promise(r=>unblock=r);
  const f=await fixture({readiness:async()=>{await gate;return ready();}});
  assert.equal(f.manager.start().state,"queued");
  assert.throws(()=>f.manager.start(),/VISUAL_SEARCH_BUSY/);
  assert.throws(()=>acquireVisualLock(f.indexPath+".lock","cli"),/VISUAL_SEARCH_BUSY/);
  assert.throws(()=>assertSearchAvailable(f.indexPath+".lock"),/VISUAL_SEARCH_BUSY/);
  unblock();await f.manager.wait();const job=f.manager.getJob();
  assert.equal(job.state,"succeeded");assert.equal(job.processed,1);assert.equal(job.reused,1);assert.equal(f.calls(),0);
  assert.equal(job.active,false);assertSearchAvailable(f.indexPath+".lock");
});
test("failed model readiness preserves the previous index byte-for-byte and releases build lock",async()=>{
  const f=await fixture({readiness:async()=>({artifactsVerified:false})}),before=await fs.readFile(f.indexPath);
  f.manager.start();await f.manager.wait();assert.equal(f.manager.getJob().state,"failed");
  assert.deepEqual(await fs.readFile(f.indexPath),before);assert.equal(f.manager.getJob().active,false);
});
test("inference failure preserves the previous index",async()=>{
  const f=await fixture({images:[],rows:[{id:77,productId:18,imageUrl:"new"}],embed:async()=>{throw Error("VISUAL_SEARCH_TIMEOUT");}});
  const before=await fs.readFile(f.indexPath);f.manager.start();await f.manager.wait();
  assert.equal(f.manager.getJob().state,"failed");assert.match(f.manager.getJob().error,/timed out/);
  assert.deepEqual(await fs.readFile(f.indexPath),before);
});
test("publication failure never replaces old file",async()=>{
  const f=await fixture({publish:async()=>{throw Error("disk unavailable");}}),before=await fs.readFile(f.indexPath);
  f.manager.start();await f.manager.wait();assert.equal(f.manager.getJob().state,"failed");
  assert.deepEqual(await fs.readFile(f.indexPath),before);
});
test("time-budget exhaustion preserves old index",async()=>{
  const f=await fixture({budgetMs:-1}),before=await fs.readFile(f.indexPath);
  f.manager.start();await f.manager.wait();assert.equal(f.manager.getJob().state,"failed");
  assert.match(f.manager.getJob().error,/five-minute/);assert.deepEqual(await fs.readFile(f.indexPath),before);
});
test("fresh publication is visible to the next search without restart",async()=>{
  const f=await fixture({images:[],rows:[{id:901,productId:18,imageUrl:"/uploads/products/new.jpg"}],
    products:[{id:18,isActive:true,stock:2,price:100,images:[{id:901,imageUrl:"/uploads/products/new.jpg"}],sizes:[{stock:2}]}]});
  f.manager.start();await f.manager.wait();assert.equal(f.calls(),1);
  const result=await visualSearchService(bytes,".jpg",3,{db:f.db,readIndex:()=>loadIndex(f.indexPath),readImage,
    embed:async()=>({embedding:vector,metrics:{inferenceMs:1}})});
  assert.deepEqual(result.products.map(p=>p.id),[18]);assert.equal(result.products[0].matchedImageId,901);
});
test("stale or external build lock is visible and never stolen",async()=>{
  const f=await fixture(),release=acquireVisualLock(f.indexPath+".lock","cli-refresh");
  try {assert.equal((await f.manager.status()).refresh.externalLock,true);assert.throws(()=>f.manager.start(),/VISUAL_SEARCH_BUSY/);}
  finally{release();}
});
test("inference lease excludes another process and worker, then becomes reusable",async()=>{
  const lease=path.join(dir,"resource.lock"),release=acquireVisualLock(lease,"test-owner");
  const helper=path.join(dir,"claim.mjs"),moduleUrl=new URL("../src/utils/visual-search-lock.js",import.meta.url).href;
  await fs.writeFile(helper,`import { acquireVisualLock } from ${JSON.stringify(moduleUrl)};try{const release=acquireVisualLock(process.argv[2],"other");release();process.exitCode=1;}catch(e){process.exitCode=e.message==="VISUAL_SEARCH_BUSY"?0:2;}`);
  const exit=await new Promise((resolve,reject)=>{const child=spawn(process.execPath,[helper,lease],{windowsHide:true,stdio:"ignore"});child.on("exit",resolve);child.on("error",reject);});
  assert.equal(exit,0);
  const worker=new EmbeddingWorker({resourceLockPath:lease});
  await assert.rejects(worker.embed(bytes,".jpg"),/VISUAL_SEARCH_BUSY/);assert.equal(worker.child,null);
  release();const again=acquireVisualLock(lease,"available");again();
});
test("admin routes enforce real authentication/role middleware and reject arbitrary refresh options",async()=>{
  const f=await fixture();const app=express();app.use(express.json());app.use("/index",createVisualIndexRouter(f.manager));
  const server=await new Promise(resolve=>{const s=app.listen(0,"127.0.0.1",()=>resolve(s));});
  const url="http://127.0.0.1:"+server.address().port+"/index";
  const headers=id=>({Authorization:"Bearer "+generateAccessToken({userId:id,sid:"test-session-"+id,pv:passwordVersion("synthetic-hash")}),"Content-Type":"application/json"});
  try{
    for(const method of ["GET","POST"]){
      const target=url+(method==="POST"?"/refresh":"");
      assert.equal((await fetch(target,{method})).status,401);
      assert.equal((await fetch(target,{method,headers:{Authorization:"Bearer invalid"}})).status,401);
      for(const id of [2,3,4])assert.equal((await fetch(target,{method,headers:headers(id)})).status,403);
    }
    const status=await fetch(url,{headers:headers(1)});assert.equal(status.status,200);assert.equal((await status.json()).totalProducts,5);
    assert.equal((await fetch(url+"/refresh",{method:"POST",headers:headers(1),body:JSON.stringify({path:"arbitrary"})})).status,400);
    assert.equal((await fetch(url+"/refresh?url=https://invalid.test",{method:"POST",headers:headers(1),body:"{}"})).status,400);
    assert.equal(f.manager.getJob().state,"idle");
    const response=await fetch(url+"/refresh",{method:"POST",headers:headers(1),body:"{}"});assert.equal(response.status,202);
    await f.manager.wait();assert.equal(f.manager.getJob().state,"succeeded");
  }finally{await new Promise(r=>server.close(r));}
});


test("worker lease lasts until native child exits and can be used by the next worker",async()=>{
  const lease=path.join(dir,"worker-live.lock"),fake=path.join(dir,"echo-worker.mjs");
  await fs.writeFile(fake,'process.on("message",m=>setTimeout(()=>process.send({id:m.id,embedding:Array.from({length:512},(_,i)=>Number(i===0)),metrics:{inferenceMs:1}}),30));process.on("disconnect",()=>process.exit(0));');
  const a=new EmbeddingWorker({workerUrl:new URL("file:///"+fake.replaceAll("\\\\","/")),resourceLockPath:lease});
  const b=new EmbeddingWorker({workerUrl:new URL("file:///"+fake.replaceAll("\\\\","/")),resourceLockPath:lease});
  try{
    const result=await a.embed(bytes,".jpg");assert.equal(result.embedding.length,512);assert.equal(a.modelReady,true);
    await assert.rejects(b.embed(bytes,".jpg"),/VISUAL_SEARCH_BUSY/);
    const pid=a.child.pid;await a.embed(bytes,".jpg");assert.equal(a.child.pid,pid);
    await a.stop();assert.equal(a.modelReady,false);
    assert.equal((await b.embed(bytes,".jpg")).embedding.length,512);
  }finally{await a.stop();await b.stop();}
  await assert.rejects(fs.stat(lease),{code:"ENOENT"});
});
test("HTTP duplicate refresh returns 409 while first accepted job is still running",async()=>{
  let release;const gate=new Promise(r=>release=r),f=await fixture({readiness:async()=>{await gate;return ready();}});
  const app=express();app.use(express.json());app.use("/index",createVisualIndexRouter(f.manager));
  const server=await new Promise(resolve=>{const s=app.listen(0,"127.0.0.1",()=>resolve(s));});
  const url="http://127.0.0.1:"+server.address().port+"/index/refresh";
  const headers={Authorization:"Bearer "+generateAccessToken({userId:1,sid:"test-api-job",pv:passwordVersion("synthetic-hash")}),"Content-Type":"application/json"};
  try{
    assert.equal((await fetch(url,{method:"POST",headers,body:"{}"})).status,202);
    assert.equal((await fetch(url,{method:"POST",headers,body:"{}"})).status,409);
  }finally{release();await f.manager.wait();await new Promise(r=>server.close(r));}
});

