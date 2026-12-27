import fs from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { loadProfile, activateProfile, verifyProfile, requireNoTunnel } from "./environment-profile.mjs";

async function main() {
  const args=process.argv.slice(2);
  // No arguments preserves the historical original-environment CLI behavior.
  const profile=args.length===0?"original":args.length===1&&args[0].startsWith("--environment=")?args[0].split("=")[1]:null;
  const cfg=loadProfile(profile);
  requireNoTunnel();
  await verifyProfile(cfg);
  activateProfile(cfg);
  const {verifyStorage}=await import("../src/config/storage.js");
  verifyStorage({create:true});
  const {INDEX_PATH,MAX_INDEX_IMAGES}=await import("../src/config/visual-search.js");
  const {verifyCatalogDatabase,verifyIndexCatalog}=await import("../src/utils/catalog-identity.js");
  const {loadIndex,buildIndex,writeIndex}=await import("../src/services/catalog-index.service.js");
  const {embeddingWorker}=await import("../src/utils/image-embedding.js");
  const {acquireVisualLock}=await import("../src/utils/visual-search-lock.js");
  const db=new PrismaClient({datasources:{db:{url:cfg.env.DATABASE_URL}},log:[]});
  let release;
  try {
    const identity=await verifyCatalogDatabase(db);
    await fs.mkdir(path.dirname(INDEX_PATH),{recursive:true});
    release=acquireVisualLock(INDEX_PATH+".lock","cli-catalog-refresh");
    const images=await db.productImage.findMany({select:{id:true,productId:true,imageUrl:true},
      orderBy:[{productId:"asc"},{id:"asc"}],take:MAX_INDEX_IMAGES+1});
    let previous;
    try {previous=await loadIndex();await verifyIndexCatalog(previous,db,identity);}
    catch(error){if(error.code!=="ENOENT")throw error;}
    const started=performance.now();
    const index=await buildIndex(images,{previous,catalogIdentity:identity,embed:(bytes,ext)=>embeddingWorker.embed(bytes,ext)});
    await writeIndex(index);
    console.log(JSON.stringify({catalogIdentity:identity,...index.summary,products:new Set(index.images.map(i=>i.productId)).size,
      elapsedMs:Math.round(performance.now()-started),indexBytes:(await fs.stat(INDEX_PATH)).size}));
  } finally {await embeddingWorker.stop();release?.();await db.$disconnect();}
}
main().catch(error=>{console.error("Index generation refused or failed: "+(/^[A-Z_]+$/.test(error.message)?error.message:"check profile, database identity, storage and model"));process.exitCode=1;});
