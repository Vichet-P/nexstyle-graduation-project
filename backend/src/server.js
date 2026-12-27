import app from "./app.js";
import prisma from "./config/prisma.js";
import { startReservationExpiry } from "./jobs/reservation-expiry.js";

const PORT = process.env.PORT || 5000;
let stopExpiry=async()=>{};
const localOnly = process.env.NEXSTYLE_ENV === "manual-testing" || process.env.NEXSTYLE_LOCAL_INTEGRATIONS === "1";
const host = localOnly ? "127.0.0.1" : undefined;
const server = app.listen(PORT, host, () => {
  stopExpiry=startReservationExpiry();
  console.log(`Server running on port ${PORT}`);
});
let closing=false;
const shutdown=async()=>{
  if(closing)return;
  closing=true;
  const closed=new Promise(resolve=>server.close(resolve));
  await stopExpiry();
  await closed;
  await prisma.$disconnect();
};
process.once("SIGTERM",()=>{void shutdown().catch(console.error);});
process.once("SIGINT",()=>{void shutdown().catch(console.error);});
