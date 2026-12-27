import { fork } from 'node:child_process';
import path from 'node:path';
import { HARNESS, cleanEnv } from './preflight.mjs';
import { SECRET } from './vnpay.mjs';

export function launch(run, database, operation, args = {}, barrier = null, fault = null) {
  const child = fork(path.join(HARNESS, 'support/worker.mjs'), [], {
    cwd: HARNESS, env: cleanEnv({ VNP_HASHSECRET: SECRET, VNP_TMNCODE: 'STEP1TEST',
      VNP_URL: 'https://example.test/pay', VNP_RETURN_URL: 'https://example.test/return' }),
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe', 'ipc']
  });
  let resolveReady, rejectReady, resolveHit, rejectHit, resolveDone, rejectDone;
  const ready = new Promise((a,b) => { resolveReady=a; rejectReady=b; });
  const hit = new Promise((a,b) => { resolveHit=a; rejectHit=b; });
  const done = new Promise((a,b) => { resolveDone=a; rejectDone=b; });
  // Avoid unhandled rejections for sequential actors that do not await a barrier.
  ready.catch(()=>{}); hit.catch(()=>{}); done.catch(()=>{});
  const trace = []; let result, output = '';
  child.stdout.on('data', x => { output += x.toString(); });
  child.stderr.on('data', x => { output += x.toString(); });
  const timer = setTimeout(() => { child.kill(); rejectDone(new Error('WORKER_DEADLINE')); rejectHit(new Error('WORKER_DEADLINE')); rejectReady(new Error('WORKER_DEADLINE')); }, 20000);
  child.on('error', e => { rejectReady(e); rejectHit(e); rejectDone(e); });
  child.on('message', m => {
    if(m.type==='ready') resolveReady(m.identity);
    else if(m.type==='trace') trace.push(m.value);
    else if(m.type==='barrier') { trace.push(m); resolveHit(m); }
    else if(m.type==='result') result=m;
    else if(m.type==='fatal') { const e=new Error(m.message); rejectReady(e); rejectHit(e); rejectDone(e); }
  });
  child.on('exit', (code, signal) => {
    clearTimeout(timer);
    if(result) resolveDone({...result,trace,output});
    else {const e=new Error('WORKER_EXIT_' + code + '_' + signal + ': ' + output);rejectReady(e);rejectHit(e);rejectDone(e);}
    if(barrier && !trace.some(x=>x.type==='barrier')) rejectHit(new Error('EXPECTED_BARRIER_NOT_REACHED'));
  });
  child.send({type:'configure',run,database,operation,args,barrier,fault});
  return {ready,hit,done,trace,start:()=>child.send({type:'start'}),release:()=>child.send({type:'release'}),abort:()=>child.kill()};
}
export async function invoke(run,database,operation,args={},fault=null) {
  const actor=launch(run,database,operation,args,null,fault);
  try {await actor.ready;actor.start();return await actor.done;} catch(e) {actor.abort();throw e;}
}
export async function orderedRace(run,database,a,b,barrier) {
  const first=launch(run,database,a.operation,a.args,a.barrier||barrier,a.fault);
  const second=launch(run,database,b.operation,b.args,b.barrier||barrier,b.fault);
  try {
    const identities=await Promise.all([first.ready,second.ready]);
    if(String(identities[0].connectionId)===String(identities[1].connectionId))throw new Error('SHARED_WORKER_CONNECTION');
    first.start();second.start();
    await Promise.all([first.hit,second.hit]);
    first.release();
    if(barrier.releaseTogether){second.release();return {identities,actors:await Promise.all([first.done,second.done])};}
    const resultA=await first.done;
    second.release();
    const resultB=await second.done;
    return {identities,actors:[resultA,resultB]};
  } catch(e) {first.abort();second.abort();throw e;}
}
