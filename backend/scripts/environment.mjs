import fs from "node:fs";
import { randomBytes } from "node:crypto";
import { loadProfile, activateProfile, verifyProfile, requireFreePort, requireNoTunnel, requireNoBackend } from "./environment-profile.mjs";
async function main() {
  const [profile, ...args] = process.argv.slice(2);
  const local = args.includes("--local-integrations");
  const [action = "serve"] = args.filter(arg => arg !== "--local-integrations");
  if (new Set(args).size !== args.length || args.length > (local ? 2 : 1) ||
      !["serve","check"].includes(action) || (local && profile !== "original"))
    throw new Error("Use: node scripts/environment.mjs <original|final-testing|manual-testing> [check] [--local-integrations (original only)]");
  const cfg=loadProfile(profile);
  if (local) {
    for (const key of Object.keys(cfg.env)) {
      if (/^(EMAIL_|SMTP_|VNP_)/.test(key)) delete cfg.env[key];
    }
    Object.assign(cfg.env, {
      NEXSTYLE_LOCAL_INTEGRATIONS: "1", NODE_ENV: "test",
      VNP_RETURN_URL: "http://localhost:5173/payment/vnpay-return",
      JWT_SECRET: randomBytes(48).toString("hex"),
      JWT_REFRESH_SECRET: randomBytes(48).toString("hex"),
    });
  } else {
    delete cfg.env.NEXSTYLE_LOCAL_INTEGRATIONS;
  }
  requireNoTunnel(); requireNoBackend();
  await requireFreePort(5000);
  const identity=await verifyProfile(cfg);
  activateProfile(cfg);
  const {verifyStorage}=await import("../src/config/storage.js");
  const storage=verifyStorage({create:true});
  const {INDEX_PATH,MODEL_DIR,MODEL_FILES}=await import("../src/config/visual-search.js");
  for(const name of Object.keys(MODEL_FILES))if(!fs.existsSync(MODEL_DIR+"/"+name))throw new Error("Pinned model artifacts missing.");
  const {default:prisma}=await import("../src/config/prisma.js");
  try{
    const {verifyCatalogDatabase,verifyIndexCatalog}=await import("../src/utils/catalog-identity.js");
    const db=await verifyCatalogDatabase(prisma);
    if(fs.existsSync(INDEX_PATH)){
      const {loadIndex}=await import("../src/services/catalog-index.service.js");
      await verifyIndexCatalog(await loadIndex(),prisma,db);
    }else if(profile!=="original")throw new Error("The isolated testing index is required before activation.");
  }finally{await prisma.$disconnect();}
  console.log(JSON.stringify({identity,storage,workerDatabase:identity.database,externalMailAndPayments:profile==="original"&&!local?"original configuration":"disabled",action}));
  if(action==="serve"){
    const {embeddingWorker}=await import("../src/utils/image-embedding.js");
    process.once("SIGINT",()=>{void embeddingWorker.stop();});
    process.once("SIGTERM",()=>{void embeddingWorker.stop();});
    await import("../src/server.js");
  }
}
main().catch(()=>{console.error("Environment guard refused startup. Check explicit profile, local MySQL identity, migration ledger, ports, ngrok and storage/index isolation. No secret details are logged.");process.exitCode=1;});
