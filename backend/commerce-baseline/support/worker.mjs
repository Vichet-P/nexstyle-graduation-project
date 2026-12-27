import { connectScenario } from './database.mjs';
import { json } from './preflight.mjs';

let startResolve,releaseResolve;
const start=new Promise(r=>startResolve=r);
process.on('message',message=>{
  if(message.type==='start')startResolve();
  if(message.type==='release'&&releaseResolve)releaseResolve();
  if(message.type==='configure')run(message).catch(e=>{process.send?.({type:'fatal',message:e.message});process.exitCode=2;process.disconnect?.();});
});
const send=(type,value)=>process.send?.(JSON.parse(json({type,...value})));
async function run(config) {
  const {db,identity}=await connectScenario(config.run,config.database);
  let hit=false,faultCount=0,faultMatches=0,barrierMatches=0;
  const inject=(key,inside,after)=>{
    if(config.fault&&key===config.fault.key&&inside===config.fault.inside&&
       Boolean(config.fault.after)===after&&faultCount<(config.fault.times||1)){
      if(++faultMatches<(config.fault.occurrence||1))return;
      faultCount++;const e=new Error('INJECTED_TEST_FAILURE');
      if(config.fault.code)e.code=config.fault.code;
      send('trace',{value:{injectedFault:{key,inside,after,attempt:faultCount,code:e.code||null}}});
      throw e;
    }
  };
  const wrap=(client,inside=false)=>new Proxy(client,{
    get(target,property) {
      if(property==='$transaction')return async (callback,options)=>{
        if(typeof callback!=='function')throw new Error('HARNESS_EXPECTS_INTERACTIVE_TRANSACTION');
        return target.$transaction(async tx=>{
          const [row]=await tx.$queryRawUnsafe('SELECT CONNECTION_ID() connectionId, @@transaction_isolation isolationLevel');
          send('trace',{value:{transaction:row}});
          return callback(wrap(tx,true));
        },options);
      };
      const member=Reflect.get(target,property,target);
      if(property==='$queryRaw')return async(...args)=>{
        const sql=args[0]?.join?.('?')||'';
        if(config.barrier?.key==='rewardTier.lock'&&!hit&&inside===config.barrier.inside&&/FROM RewardOption WHERE code = \? FOR UPDATE/i.test(sql)){
          hit=true;
          await new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>reject(new Error('BARRIER_DEADLINE')),3500);
            releaseResolve=()=>{clearTimeout(timer);resolve();};
            send('barrier',{key:'rewardTier.lock',inside});
          });
        }
        return member.apply(target,args);
      };
      if(property==='$queryRawUnsafe')return async(...args)=>{
        const key=args[0].startsWith('SELECT * FROM '+String.fromCharCode(96)+'Order')?'lifecycle.lock':
          args[0].startsWith('SELECT id FROM '+String.fromCharCode(96)+'Cart')?'cart.lock':null;
        if(config.barrier&&!hit&&config.barrier.key===key&&inside===config.barrier.inside){
          hit=true;
          await new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>reject(new Error('BARRIER_DEADLINE')),3500);
            releaseResolve=()=>{clearTimeout(timer);resolve();};
            send('barrier',{key,inside});
          });
        }
        return member.apply(target,args);
      };
      if(typeof property==='string'&&!property.startsWith('$')&&member&&typeof member==='object')return new Proxy(member,{
        get(delegate,method) {
          const fn=Reflect.get(delegate,method,delegate);
          if(typeof fn!=='function')return fn;
          return async (...args)=>{
            const key=property+'.'+String(method);
            inject(key,inside,false);
            const value=await fn.apply(delegate,args);
            if(inside&&method==='updateMany')send('trace',{value:{conditionalWrite:{key,count:value.count}}});
            inject(key,inside,true);
            if(config.barrier&&!hit&&key===config.barrier.key&&inside===config.barrier.inside&&
               ++barrierMatches===(config.barrier.occurrence||1)){
              hit=true;
              const release=new Promise((resolve,reject)=>{
                const timer=setTimeout(()=>reject(new Error('BARRIER_DEADLINE')),3500);
                releaseResolve=()=>{clearTimeout(timer);resolve();};
              });
              send('barrier',{key,inside});
              await release;
            }
            return value;
          };
        }
      });
      return typeof member==='function'?member.bind(target):member;
    }
  });
  globalThis.prisma=wrap(db);
  try {
    const lifecycle=await import('../../src/services/order-lifecycle.service.js');
    const order=await import('../../src/services/order.service.js');
    const payment=await import('../../src/services/payment.service.js');
    const staff=await import('../../src/services/staff.service.js');
    const redeem=await import('../../src/services/redeem.service.js');
    const cart=await import('../../src/services/cart.service.js');
    const controller=await import('../../src/controllers/payment.controller.js');
    const staffController=await import('../../src/controllers/staff.controller.js');
    const actions={
      cancelCaptured:()=>lifecycle.cancelCapturedService(config.args.orderId,config.args.actorId,config.args.note),
      expiryStartup:async()=>{const job=await import('../../src/jobs/reservation-expiry.js');const stop=job.startReservationExpiry();await stop();return {stopped:true};},
      expire:()=>lifecycle.expireReservation(config.args.orderId),
      expireBatch:()=>lifecycle.expireReservations(),
      confirmReturn:()=>lifecycle.confirmReturnService(config.args.orderId,config.args.actorId,config.args.note),
      classify:()=>lifecycle.classifyLegacyService(config.args.orderId,config.args.actorId,config.args.input),
      retryReceipt:()=>payment.retryRecordedPaymentService(config.args.orderId,config.args.actorId),
      review:()=>staff.getCommerceReviewService(config.args.query),
      paymentLink:()=>payment.createVnpayPaymentService(config.args.orderId,config.args.userId,'127.0.0.1'),
      returnHttp:async()=>{const res={statusCode:200,status(n){this.statusCode=n;return this;},json(body){this.body=body;return this;}};await controller.handleVnpayReturn({query:config.args.query},res);return {statusCode:res.statusCode,body:res.body};},
      create:()=>order.createOrderService(config.args.userId,config.args.payload),
      cartAdd:()=>cart.addToCartService(config.args.userId,config.args.productId,config.args.size,config.args.quantity),
      cartUpdate:()=>cart.updateCartItemService(config.args.itemId,config.args.quantity,config.args.userId),
      cartRemove:()=>cart.removeCartItemService(config.args.itemId,config.args.userId),
      cancel:()=>order.cancelOrderService(config.args.orderId,config.args.userId),
      ipn:()=>payment.handleVnpayIpnService(config.args.query),
      return:()=>payment.handleVnpayReturnService(config.args.query),
      staff:()=>staff.updateOrderStatusService(config.args.orderId,config.args.status,config.args.actorId||null,{codPaymentReceived:config.args.codPaymentReceived}),
      staffHttp:async()=>{const res={statusCode:200,status(n){this.statusCode=n;return this;},json(body){this.body=body;return this;}};await staffController.updateOrderStatus({user:{id:config.args.actorId||3},params:{id:String(config.args.orderId)},body:{status:config.args.status,codPaymentReceived:config.args.codPaymentReceived}},res);return {statusCode:res.statusCode,body:res.body};},
      redeem:()=>redeem.redeemRewardService(config.args.userId,'TEST20'),
      rollback:()=>globalThis.prisma.$transaction(async tx=>{
        await tx.user.update({where:{id:config.args.userId},data:{points:{increment:17}}});
        throw new Error('INJECTED_TEST_FAILURE');
      })
    };
    if(!actions[config.operation])throw new Error('UNKNOWN_OPERATION');
    send('ready',{identity});
    await start;
    try {send('result',{ok:true,value:await actions[config.operation]()});}
    catch(e){send('result',{ok:false,error:{name:e.name,code:e.code||null,message:e.message.replace(/mysql:\/\/\S+/g,'[redacted]')}});}
  } finally {await db.$disconnect();process.disconnect?.();}
}
