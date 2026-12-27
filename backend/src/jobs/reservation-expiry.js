import { expireReservations } from "../services/order-lifecycle.service.js";

// Database predicates provide correctness across processes; busy only avoids
// redundant scans in this process. Each scan is bounded and restart-safe.
export const startReservationExpiry = () => {
  let stopped=false,active=null;
  const tick=()=>{
    if(stopped||active)return;
    active=expireReservations().catch(error=>console.error("[Reservation scan]",error.message))
      .finally(()=>{active=null;});
  };
  const timer=setInterval(tick,30000);timer.unref();tick();
  return async ()=>{stopped=true;clearInterval(timer);if(active)await active;};
};
