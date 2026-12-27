import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import {createRequire} from "node:module";
import sharp from "sharp";
import express from "express";
import {restrictSharpDecoders} from "../src/utils/sharp-decoders.js";
import {BACKEND_ROOT, EMBEDDING_PIPELINE} from "../src/config/visual-search.js";
import {embeddingWorker} from "../src/utils/image-embedding.js";
import {readCatalogImage} from "../src/utils/catalog-image.js";
import {loadIndex} from "../src/services/catalog-index.service.js";

process.env.DATABASE_URL="disabled:step6e-tests";
process.env.JWT_SECRET="synthetic-step6e-access-test-only";
const user={id:6001,role:"ADMIN",isActive:true,password:"synthetic-only"};
globalThis.prisma={user:{findUnique:async()=>user}};
const {default:uploadRouter}=await import("../src/routes/upload.route.js");
const {generateAccessToken,passwordVersion}=await import("../src/utils/jwt.js");
const evidence=await fs.mkdtemp(path.join(BACKEND_ROOT,"commerce-baseline/.runtime/visual-dependency-"));

test("native allowlist keeps JPEG PNG WebP and raw RGB, blocks valid GIF TIFF SVG HEIF buffers",async()=>{
  sharp.cache(false);sharp.concurrency(1);
  const create=()=>sharp({create:{width:8,height:6,channels:3,background:{r:200,g:90,b:50}}});
  const good=await Promise.all(["jpeg","png","webp"].map(async format=>({format,bytes:await create().toFormat(format).toBuffer()})));
  const denied=await Promise.all(["gif","tiff","avif"].map(async format=>({format,bytes:await create().toFormat(format).toBuffer()})));
  denied.push({format:"svg",bytes:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="6"><rect width="8" height="6" fill="red"/></svg>')});
  for(const image of denied)assert.equal((await sharp(image.bytes).metadata()).width,8,"fixture must decode before restriction");
  restrictSharpDecoders(sharp);
  for(const image of good){const result=await sharp(image.bytes).raw().toBuffer({resolveWithObject:true});assert.equal(result.info.width,8);assert.equal(result.info.height,6);}
  for(const image of denied)await assert.rejects(sharp(image.bytes).raw().toBuffer(),/blocked|unsupported image format/i);
  assert.equal((await sharp(Buffer.alloc(8*6*3),{raw:{width:8,height:6,channels:3}}).resize(4,3).raw().toBuffer()).length,4*3*3);
});
test("working Transformers and application use the same Sharp package and native versions",()=>{
  const require=createRequire(import.meta.url),transformerRequire=createRequire(require.resolve("@huggingface/transformers"));
  assert.equal(transformerRequire.resolve("sharp"),require.resolve("sharp"));
  assert.equal(transformerRequire("sharp"),require("sharp"));
  assert.deepEqual(transformerRequire("sharp").versions,sharp.versions);
  assert.equal(sharp.versions.sharp,EMBEDDING_PIPELINE.sharp);
  assert.equal(sharp.versions.vips,EMBEDDING_PIPELINE.libvips);
});
test("malformed multipart returns a controlled error and upload authorization remains enforced",async()=>{
  const original=process.cwd(),directory=await fs.mkdtemp(path.join(evidence,"multipart-"));
  process.chdir(directory);
  const app=express();app.use("/api/uploads",uploadRouter);
  const server=await new Promise(resolve=>{const s=app.listen(0,"127.0.0.1",()=>resolve(s));});
  const url="http://127.0.0.1:"+server.address().port+"/api/uploads/single/products";
  const token=generateAccessToken({userId:user.id,sid:"synthetic-step6e",pv:passwordVersion(user.password)});
  try{
    assert.equal((await fetch(url,{method:"POST"})).status,401);
    const truncated='--testboundary\r\nContent-Disposition: form-data; name="image"; filename="test.jpg"\r\nContent-Type: image/jpeg\r\n\r\ntruncated';
    const response=await fetch(url,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"multipart/form-data; boundary=testboundary"},body:truncated});
    assert.equal(response.status,500);assert.deepEqual(await response.json(),{success:false,message:"Image upload failed."});
    const unknown=new FormData();unknown.append("unexpected",new Blob([Buffer.from("not an image")]),"image.jpg");
    const rejected=await fetch(url,{method:"POST",headers:{Authorization:"Bearer "+token},body:unknown});
    assert.equal(rejected.status,400);assert.equal((await rejected.json()).success,false);
    await assert.rejects(fs.stat(path.join(directory,"uploads/products")),{code:"ENOENT"});
  }finally{await new Promise(r=>server.close(r));process.chdir(original);}
});
test("restricted real CLIP worker preserves stored 512-dimensional embedding",async()=>{
  const source=await readCatalogImage("/uploads/products/1781686832500-910618396.jpg");
  const old=(await loadIndex()).images.find(i=>i.fingerprint===source.fingerprint);assert.ok(old);
  try{
    const result=await embeddingWorker.embed(source.bytes,source.extension),v=result.embedding;
    assert.equal(v.length,512);assert.ok(v.every(Number.isFinite));assert.ok(Math.abs(Math.hypot(...v)-1)<1e-6);
    const cosine=v.reduce((s,x,i)=>s+x*old.embedding[i],0),maxAbsDelta=Math.max(...v.map((x,i)=>Math.abs(x-old.embedding[i])));
    assert.ok(cosine>0.9999999);assert.ok(maxAbsDelta<1e-6);
    const report={dimensions:v.length,norm:Math.hypot(...v),cosineToStored:cosine,maxAbsDelta,metrics:result.metrics,sharp:sharp.versions.sharp,vips:sharp.versions.vips};
    await fs.writeFile(path.join(evidence,"restricted-inference.json"),JSON.stringify(report,null,2),{flag:"wx"});
    console.log("Restricted inference:",JSON.stringify(report));
  }finally{await embeddingWorker.stop();}
});


