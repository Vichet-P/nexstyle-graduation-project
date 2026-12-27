import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import express from "express";
import { loadProfile,activateProfile,verifyProfile,BACKEND } from "../scripts/environment-profile.mjs";

test("final-testing storage and catalog boundaries (explicit opt-in; synthetic files only)", {
  skip:process.env.NEXSTYLE_ISOLATION_CHECK!=="1"
}, async t=>{
  process.env.DATABASE_URL="mysql://blocked:blocked@127.0.0.1:1/WRONG_DATABASE";
  const cfg=loadProfile("final-testing");
  await verifyProfile(cfg);
  assert.equal(new URL(cfg.env.DATABASE_URL).pathname,"/nexstyle_final_testing");
  assert.equal(cfg.env.EMAIL_USER,"");assert.equal(cfg.env.VNP_HASHSECRET,"");
  activateProfile(cfg);
  const storage=await import("../src/config/storage.js");
  storage.verifyStorage({create:true});
  const {INDEX_PATH,MODEL_DIR,MODEL,MODEL_KEY}=await import("../src/config/visual-search.js");
  assert.ok(INDEX_PATH.startsWith(storage.TEST_RESOURCE_ROOT));
  assert.equal(MODEL_DIR,path.join(BACKEND,".visual-search/model"));
  assert.notEqual(INDEX_PATH,path.join(BACKEND,".visual-search/catalog-index.json"));
  const {uploadImage}=await import("../src/middlewares/upload.middleware.js");
  const {readCatalogImage}=await import("../src/utils/catalog-image.js");
  const {verifyCatalogDatabase,verifyIndexCatalog}=await import("../src/utils/catalog-identity.js");
  const {buildIndex}=await import("../src/services/catalog-index.service.js");
  await t.test("testing email has no network delivery transport",async()=>{
    const {transporter}=await import("../src/utils/email.js");
    assert.equal(transporter.transporter.name,"JSONTransport");
  });
  await t.test("application health and testing provider-initiation guard",async()=>{
    const {default:app}=await import("../src/app.js");
    const server=app.listen(0,"127.0.0.1");await new Promise(r=>server.once("listening",r));
    const base="http://127.0.0.1:"+server.address().port;
    try {
      assert.equal((await fetch(base+"/api/health")).status,200);
      const res=await fetch(base+"/api/payments/vnpay/create",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
      assert.equal(res.status,503);assert.equal((await res.json()).code,"TEST_PAYMENT_DISABLED");
    } finally {await new Promise(r=>server.close(r));}
  });
  const identity={database:"nexstyle_final_testing",serverUuid:"8ba4b839-19b0-11ef-b036-005056c00001"};
  const db={$queryRawUnsafe:async()=>[{db:identity.database,uuid:identity.serverUuid,port:3306,version:"8.0.44"}]};
  await t.test("database and index mismatch rejected",async()=>{
    assert.deepEqual(await verifyCatalogDatabase(db),identity);
    await assert.rejects(verifyCatalogDatabase({$queryRawUnsafe:async()=>[{db:"ecommerce_recommendation"}]}),/MISMATCH/);
    await assert.rejects(verifyIndexCatalog({images:[]},db,identity),/IDENTITY_REQUIRED/);
    await assert.rejects(verifyIndexCatalog({catalogIdentity:{...identity,database:"ecommerce_recommendation"}},db,identity),/MISMATCH/);
    await verifyIndexCatalog({catalogIdentity:identity},db,identity);
  });
  await t.test("compatible incremental index reuse retains catalog identity",async()=>{
    const vector=Array.from({length:512},(_,i)=>Number(i===0));
    const fingerprint="a".repeat(64);
    const previous={format:1,model:MODEL,modelKey:MODEL_KEY,catalogIdentity:identity,
      images:[{imageId:1,productId:1,imageUrl:"/uploads/products/fixture.png",fingerprint,embedding:vector}]};
    const result=await buildIndex([{id:1,productId:1,imageUrl:"/uploads/products/fixture.png"}],{
      previous,catalogIdentity:identity,readImage:async()=>({fingerprint}),
      embed:async()=>{throw Error("unchanged vector must be reused");}
    });
    assert.equal(result.summary.reused,1);assert.equal(result.summary.generated,0);
    assert.deepEqual(result.catalogIdentity,identity);
    await assert.rejects(buildIndex([],{previous,catalogIdentity:{...identity,database:"wrong"}}),/MISMATCH/);
  });
  const originalFile=path.join(BACKEND,"uploads/products/1781686832500-910618396.jpg");
  const hash=async file=>createHash("sha256").update(await fs.readFile(file)).digest("hex");
  const originalHash=await hash(originalFile);
  assert.ok(storage.TEMP_ROOT.startsWith(storage.TEST_RESOURCE_ROOT));
  const {INFERENCE_LOCK,BUILD_LOCK}=await import("../src/utils/visual-search-lock.js");
  assert.ok(INFERENCE_LOCK.startsWith(storage.TEST_RESOURCE_ROOT));assert.ok(BUILD_LOCK.startsWith(storage.TEST_RESOURCE_ROOT));
  const sharp=(await import("sharp")).default;
  const png=await sharp({create:{width:2,height:2,channels:3,background:"#123456"}}).png().toBuffer();
  const app=express();
  app.locals.uploadDirectory=storage.uploadDirectory;
  app.post("/synthetic/:folder",uploadImage.single("image"),(req,res)=>res.json({name:req.file.filename}));
  app.use("/uploads",express.static(storage.UPLOAD_ROOT));
  app.use((error,req,res,next)=>{void next;res.status(400).json({error:error.message});});
  const server=app.listen(0,"127.0.0.1");await new Promise(r=>server.once("listening",r));
  const base="http://127.0.0.1:"+server.address().port;
  const created=[];
  try {
    await t.test("all upload folders write, serve and clean only selected storage",async()=>{
      for(const folder of ["products","profiles","categories","homepage"]){
        const form=new FormData();form.append("image",new Blob([png],{type:"image/png"}),"sample.png");
        const response=await fetch(base+"/synthetic/"+folder,{method:"POST",body:form});
        assert.equal(response.status,200);const {name}=await response.json();
        const target=path.join(storage.uploadDirectory(folder),name);created.push(target);
        assert.deepEqual(await fs.readFile(target),png);
        const served=await fetch(base+"/uploads/"+folder+"/"+name);
        assert.equal(served.status,200);assert.deepEqual(Buffer.from(await served.arrayBuffer()),png);
        if(folder==="products")assert.equal((await readCatalogImage("/uploads/products/"+name)).fingerprint,await hash(target));
        await fs.unlink(target);assert.equal((await fetch(base+"/uploads/"+folder+"/"+name)).status,404);
      }
    });
    await t.test("invalid upload and path traversal rejected without touching originals",async()=>{
      const form=new FormData();form.append("image",new Blob(["invalid bytes"]),"bad.png");
      assert.equal((await fetch(base+"/synthetic/products",{method:"POST",body:form})).status,400);
      assert.throws(()=>storage.uploadDirectory("../products"),/INVALID_UPLOAD_FOLDER/);
      await assert.rejects(readCatalogImage("/uploads/products/../secret.jpg"),/UNSAFE_IMAGE_PATH/);
      assert.equal(await hash(originalFile),originalHash);
      assert.equal((await fetch(base+"/uploads/profiles/1781622835673-740677357.jpg")).status,404);
    });
  }finally{
    await new Promise(r=>server.close(r));
    for(const file of created)await fs.unlink(file).catch(e=>{if(e.code!=="ENOENT")throw e;});
  }
});
