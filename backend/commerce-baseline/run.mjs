import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { HARNESS,BACKEND,RUNTIME,MYSQL,BLOCKED_URL,cleanEnv,preflight,readJson,writeJson,runPath,verifyIntegrity,json,hash } from './support/preflight.mjs';
process.env.DATABASE_URL=BLOCKED_URL;
process.env.DIRECT_URL=BLOCKED_URL;
process.env.SHADOW_DATABASE_URL=BLOCKED_URL;
process.env.NODE_ENV='test';
const {initInstance,stopInstance,ownerFor}=await import('./support/mysql-instance.mjs');
const {createScenario,committedState,targetFor,urlFor}=await import('./support/database.mjs');
const {seed}=await import('./support/fixtures.mjs');
const {invoke,orderedRace}=await import('./support/barriers.mjs');

const command=process.argv[2],options={};
for(let i=3;i<process.argv.length;i++){
 const key=process.argv[i];if(!key.startsWith('--'))throw new Error('INVALID_ARGUMENT');
 options[key.slice(2)]=process.argv[i+1]&&!process.argv[i+1].startsWith('--')?process.argv[++i]:true;
}
const runId=String(options.run||'review001');
const baselinePath=()=>path.join(options.run&&runId!=='review001'?runPath(runId):RUNTIME,'baseline.json');
const reportPath=()=>path.join(runPath(runId),'results.json');
const readReport=()=>fs.existsSync(reportPath())?readJson(reportPath()):{run:runId,createdAt:new Date().toISOString(),cases:[],capabilities:[
 {classification:'CAPABILITY_ABSENT',name:'15-minute expiry and expiry/payment race',criterion:'Hold before 15 minutes; release unpaid reservation and promotion once at expiry.'},
 {classification:'CAPABILITY_ABSENT',name:'Returned goods receipt',criterion:'Restore only verified resellable returned quantities once.'},
 {classification:'CAPABILITY_ABSENT',name:'Refund review and manual reward handling',criterion:'Record manual review; no automatic point reversal or debt.'}
]};
function parseTap(output,status){return {exitCode:status,tests:Number(output.match(/^# tests (\d+)/m)?.[1]||0),pass:Number(output.match(/^# pass (\d+)/m)?.[1]||0),
 fail:Number(output.match(/^# fail (\d+)/m)?.[1]||0),skipped:Number(output.match(/^# skipped (\d+)/m)?.[1]||0),output};}
function existingTests(extraArgs,files,env){
 const args=['--test','--test-reporter=tap',...extraArgs,...files];
 const r=spawnSync(process.execPath,args,{cwd:BACKEND,env,encoding:'utf8',windowsHide:true,timeout:60000,maxBuffer:8*1024*1024});
 if(r.error)throw r.error;
 return {...parseTap((r.stdout||'')+(r.stderr||''),r.status),command:[process.execPath,...args],node:process.version};
}
function checkDatabaseOutcomes(outcomes){
 const problem=outcomes.find(x=>!x.ok&&/^P\d+$/.test(x.error?.code||''));
 if(problem){const e=new Error(problem.error.message);e.classification='DATABASE_EXECUTION_ERROR';e.code=problem.error.code;throw e;}
 if(outcomes.some(x=>!x.ok&&/BARRIER_DEADLINE/.test(x.error?.message||'')))throw new Error('SCHEDULING_DEADLINE');
}
async function runCase(spec,repetition=1){
 const result={id:spec.id,name:spec.name,kind:spec.kind,repetition,startedAt:new Date().toISOString(),outcomes:[],evidence:{},
  sourceHashes:Object.fromEntries(['services/order.service.js','services/redeem.service.js','services/staff.service.js','services/payment.service.js','controllers/payment.controller.js','utils/transaction-retry.js']
    .filter(p=>fs.existsSync(path.join(BACKEND,'src',p))).map(p=>[p,hash(fs.readFileSync(path.join(BACKEND,'src',p)))]))};
 let db;
 try{
  const created=await createScenario(runId,spec.id,repetition,spec.migrationMode);db=created.db;result.database=created.database;result.connection=created.identity;
  const fixture=await seed(db,spec.seed);
  const c={db,database:created.database,runId,fixture,evidence:result.evidence,
   capture:async()=>result.actual=await committedState(db),
   invoke:async(op,args,fault)=>{const r=await invoke(runId,created.database,op,args,fault);result.outcomes.push(r);checkDatabaseOutcomes([r]);return r;},
   race:async(a,b,barrier)=>{const r=await orderedRace(runId,created.database,a,b,barrier);result.evidence.schedule=r.identities;
    result.outcomes.push(...r.actors);checkDatabaseOutcomes(r.actors);
    const ids=r.actors.map(x=>x.trace.filter(t=>t.transaction).map(t=>String(t.transaction.connectionId)));
    if(ids[0].length&&ids[1].length)assert.equal(ids[0].some(id=>ids[1].includes(id)),false,'Transactions must use different database sessions');
    return r;}
  };
  c.success=async(op,args)=>{const r=await c.invoke(op,args);if(!r.ok){const e=new Error('UNEXPECTED_APPLICATION_REJECTION: '+r.error.message);e.classification='APPLICATION_ERROR';throw e;}return r.value;};
  await spec.run(c);result.classification='PASS';
 }catch(e){
  result.classification=e.classification||(e.code==='ERR_ASSERTION'?(spec.kind==='POLICY_GAP'?'POLICY_GAP':spec.kind==='CONTROL'?'CONTROL_FAILURE':'DEFECT'):'INFRASTRUCTURE_ERROR');
  result.error={name:e.name,code:e.code||null,message:e.message,expected:e.expected,actual:e.actual};
 }finally{
  if(db){try{result.actual=await committedState(db);}catch(e){result.captureError=e.message;result.classification='INFRASTRUCTURE_ERROR';}await db.$disconnect();}
 }
 result.finishedAt=new Date().toISOString();
 const report=readReport();report.cases.push(result);writeJson(reportPath(),report);
 console.log(result.classification+' '+spec.id+' r'+repetition+' '+spec.name+(result.error?' — '+result.error.message.slice(0,180):''));
 return result;
}
function requireVerified(){const owner=ownerFor(runId);if(!owner.isolationVerified)throw new Error('ISOLATION_VERIFICATION_REQUIRED');return owner;}
function writeReport(){
 const report=readReport(),owner=ownerFor(runId);
 if(runId==='review005') report.capabilities=[
  {classification:'VERIFIED',name:'Persistent expiry and payment races',evidence:'Lifecycle 152-157 and 166; real MySQL order locks, database clock and startup workers.'},
  {classification:'VERIFIED',name:'Whole-order resellable return confirmation',evidence:'Lifecycle 158; authenticated permission check and concurrent once-only restoration.'},
  {classification:'VERIFIED',name:'Manual payment reconciliation',evidence:'Lifecycle 161,167,170; audited classification, receipt retry validation and reviewed cancellation. Financial refunds and reward adjustments remain manual.'}
 ];
 report.integrity=verifyIntegrity(owner.integrity);
 report.instance={...owner.identity,pid:owner.pid,serverPid:owner.serverPid,status:owner.status,port:owner.port};
 report.baseline=fs.existsSync(baselinePath())?readJson(baselinePath()):null;
 report.execution=fs.existsSync(path.join(owner.folder,'execution.json'))?readJson(path.join(owner.folder,'execution.json')):null;
 report.scopePreservation=fs.existsSync(path.join(owner.folder,'preservation.json'))?readJson(path.join(owner.folder,'preservation.json')):null;
 report.coverage=fs.existsSync(path.join(owner.folder,'coverage.json'))?readJson(path.join(owner.folder,'coverage.json')):null;
 report.compatibility=fs.existsSync(path.join(owner.folder,'compatibility.json'))?readJson(path.join(owner.folder,'compatibility.json')):null;
 const summarize=cases=>cases.reduce((a,c)=>(a[c.classification]=(a[c.classification]||0)+1,a),{});
 report.originalRegressionSummary=summarize(report.cases.filter(c=>Number(c.id)>0&&Number(c.id)<60&&c.repetition<=5));
 report.paymentConsistencySummary=summarize(report.cases.filter(c=>Number(c.id)>=60&&Number(c.id)<80&&(c.repetition<=5||c.repetition>=21)));
 report.atomicCommerceSummary=summarize(report.cases.filter(c=>Number(c.id)>=80&&Number(c.id)<120&&(c.repetition<=5||c.repetition>=21)));
 report.lifecycleSummary=summarize(report.cases.filter(c=>Number(c.id)>=150&&(c.repetition<=3||c.repetition>=21)));
 report.cartPreservationSummary=summarize(report.cases.filter(c=>Number(c.id)>=120&&Number(c.id)<140&&(c.repetition<=5||c.repetition>=21)));
 report.incrementalSummary=summarize(report.cases.filter(c=>c.repetition>5&&c.repetition<21));
 report.recoverySummary=summarize(report.cases.filter(c=>c.repetition>=21));
 report.regressionSummary=report.cases.filter(c=>c.id!=='000').reduce((a,c)=>(a[c.classification]=(a[c.classification]||0)+1,a),{});
 report.concurrencySummary=[...new Set(report.cases.filter(c=>c.evidence.schedule).map(c=>c.id))].map(id=>({id,
  runs:report.cases.filter(c=>c.id===id).map(c=>({repetition:c.repetition,classification:c.classification,
   sessions:c.evidence.schedule?.map(x=>x.connectionId),transactionSessions:c.outcomes.flatMap(x=>x.trace?.filter(t=>t.transaction).map(t=>t.transaction.connectionId)||[])}))}));
 report.summary=report.cases.reduce((a,c)=>(a[c.classification]=(a[c.classification]||0)+1,a),{});
 writeJson(reportPath(),report);
 const rows=report.cases.map(c=>'| '+c.id+' | '+c.repetition+' | '+c.classification+' | '+c.name+' |').join('\n');
 const baseline=report.baseline;
 const cell=value=>JSON.stringify(value)?.replace(/\|/g,'/').replace(/\n/g,' ')||'';
 const failures=report.cases.filter(c=>c.error).filter((c,i,all)=>all.findIndex(x=>x.id===c.id&&x.classification===c.classification)===i)
  .map(c=>'| '+c.id+' | '+c.classification+' | '+cell(c.error.expected)+' | '+cell(c.error.actual)+' | '+cell(c.error.message.split('\n')[0])+' |').join('\n');
 const execution=report.execution?'Executed commands and setup corrections:\n\n'+report.execution.commands.map(x=>'    '+x).join('\n')+'\n\n'+
  report.execution.notes.map(x=>'- '+x).join('\n')+'\n\n':'';
 const md='# Commerce regression report ('+runId+')\n\nGenerated: '+new Date().toISOString()+'\n\n'+
  'Existing database-independent tests: '+(baseline?baseline.pass+' passed, '+baseline.fail+' failed; '+baseline.excluded+' excluded.':'not run')+'\n\n'+
  'Existing database-dependent tests: '+(report.existingDbTests?report.existingDbTests.pass+' passed, '+report.existingDbTests.fail+' failed.':'not run')+'\n\n'+
  (report.coverage?'Required coverage (explicit recovery mapping; all raw attempts retained below):\n\n~~~json\n'+json(report.coverage.summary)+'\n~~~\n\n':'')+
  (report.compatibility?'Fixture-policy changes, retained setup failures, frontend checks and separate deployment prerequisites: [compatibility.json](compatibility.json).\n\n':'')+
  'Summary: '+JSON.stringify(report.summary)+'\n\n'+
  'Regression-only totals: '+JSON.stringify(report.regressionSummary)+'\n\n'+
  'Original commerce cases: '+JSON.stringify(report.originalRegressionSummary)+'\n\n'+
  'Focused payment cases: '+JSON.stringify(report.paymentConsistencySummary)+'\n\n'+
  'Focused atomic-commerce cases: '+JSON.stringify(report.atomicCommerceSummary)+'\n\n'+
  'Lifecycle cases: '+JSON.stringify(report.lifecycleSummary)+'\n\n'+
  'Focused cart-preservation cases: '+JSON.stringify(report.cartPreservationSummary)+'\n\n'+
  'Incremental verification (separate fresh databases): '+JSON.stringify(report.incrementalSummary)+'\n\n'+
  'Recovery executions (included in focused totals; original errors retained): '+JSON.stringify(report.recoverySummary)+'\n\n'+
  execution+
  'Owned MySQL:\n\n~~~json\n'+json(report.instance)+'\n~~~\n\n'+
  'Preservation check (raw differences from initialization):\n\n~~~json\n'+json(report.integrity)+'\n~~~\n\n'+
  (report.scopePreservation?'Approved-scope preservation verification:\n\n~~~json\n'+json(report.scopePreservation)+'\n~~~\n\n':'')+
  '| Case | Repetition | Result | Assertion |\n|---|---:|---|---|\n'+rows+'\n\n'+
  'Expected versus actual (first execution per distinct failed case/classification):\n\n| Case | Classification | Expected | Actual | Assertion / setup error |\n|---|---|---|---|---|\n'+failures+'\n\n'+
  'Detailed synthetic committed state, operation errors, independent session IDs and transaction traces: .runtime/'+runId+'/results.json.\n\n'+
  (runId==='review005'?'Not executed: existing unfinished browser E2E cases, live VNPay processing, real financial refunds/reward adjustments and deployed database compatibility. Frontend build/lint and synthetic isolated API/service workflows were verified; no live application server or application database was used.\n\n':'Not executed: 15 unfinished browser E2E cases; expiry worker and 15-minute boundary/race; physical return receipt; refund/manual reward review; live VNPay processing; deployed database compatibility. No implementation entry points exist for the listed lifecycle capabilities.\n\n')+
  'Acceptance policies: VNPay reserves at checkout; expires after 15 minutes; releases unused promotion slots; shipped cancellation awaits return receipt; refunded points are handled manually. No automatic reversal/debt is proposed or tested.\n\n'+
  'Failure interpretation: DEFECT = persisted invariant violation; POLICY_GAP = missing approved behavior; INFRASTRUCTURE_ERROR = setup/scheduling failure; DATABASE_EXECUTION_ERROR = transaction/query abort; CONTROL_FAILURE requires investigation, not reclassification as a pass; INTERRUPTED means the runner stopped before a test outcome was available.\n\n'+
  (runId==='review005'?'Step 2D implements the approved allocation, expiry, promotion, return and cart-transfer lifecycle. Only isolated migration rehearsals are authorized. Historical Decimal migration discrepancies remain a deployment prerequisite. See coverage and preservation evidence.\n':runId==='review004'?'Step 2C Package A is partial: settlement clears only ordered variants, preserving unrelated products and sizes. Same-variant additions and edits remain unresolved without durable cart provenance or an approved order-time cart-transfer policy. Package B is planning-only; no schema changes or migrations.\n':runId==='review003'?'Step 2B: guarded inventory, promotion and point acquisition; conditional staff transitions and COD awards; transactional notifications. Step 2A payment files are unchanged. No schema changes or migrations. Remaining cancellation/reservation policies and cart preservation are outside this slice.\n':runId==='review001'?'Step 1 was analysis and harness work only.\n':'Step 2A changes are limited to payment.service.js and payment.controller.js. Receipt storage and guarded settlement use the existing schema; no migrations were generated. Remaining Step 2B candidates: allocation-aware cancellation/reservations, shared stock/promotion/point acquisition, staff transition/COD award guards, unrelated notification rollback and cart preservation.\n');
 fs.writeFileSync(runId==='review001'?path.join(HARNESS,'BASELINE.md'):path.join(runPath(runId),'REPORT.md'),md);
 console.log(json({summary:report.summary,integrity:report.integrity,instance:report.instance}));
}
try{
 if(['review003','review004','review005'].includes(runId)&&fs.existsSync(path.join(runPath(runId),'owner.json'))){
  const logPath=path.join(runPath(runId),'execution.json');
  const log=fs.existsSync(logPath)?readJson(logPath):{commands:[],notes:[]};
  log.commands.push('node backend/commerce-baseline/run.mjs '+process.argv.slice(2).join(' '));writeJson(logPath,log);
 }
 switch(command){
  case 'preflight':{const r=preflight(options.mysqld||MYSQL);writeJson(path.join(RUNTIME,'preflight.json'),r);console.log(json(r));break;}
  case 'baseline':{
   const files=['src/tests','tests'].flatMap(d=>fs.readdirSync(path.join(BACKEND,d)).filter(n=>n.endsWith('.test.js')).map(n=>d+'/'+n)).sort();
   const r=existingTests(['--test-skip-pattern=^STAFF (without assigned permissions is denied|with assigned permission is allowed)$'],files,cleanEnv());
   r.excluded=2;writeJson(baselinePath(),r);console.log(json({...r,output:undefined}));process.exitCode=r.exitCode;break;
  }
  case 'init':console.log(json(await initInstance(runId,Number(options.port||34306),options.mysqld||MYSQL)));break;
  case 'verify-isolation':{
   const [spec]=(await import('./cases/harness.case.mjs')).default;
   const r=await runCase(spec);
   if(r.classification==='PASS'){const owner=ownerFor(runId);owner.isolationVerified=true;writeJson(path.join(owner.folder,'owner.json'),owner);}
   else process.exitCode=2;break;
  }
  case 'existing-db-tests':{
   requireVerified();const c=await createScenario(runId,'001',1);
   try{await seed(c.db);const url=urlFor(targetFor(runId,c.database));
    const r=existingTests(['--test-name-pattern=^STAFF (without assigned permissions is denied|with assigned permission is allowed)$'],
      ['src/tests/permission.test.js'],cleanEnv({DATABASE_URL:url}));
    const report=readReport();report.existingDbTests={...r,database:c.database};writeJson(reportPath(),report);
    console.log(json({...r,output:undefined}));process.exitCode=r.exitCode;
   }finally{await c.db.$disconnect();}break;
  }
  case 'lifecycle':
  case 'cart-preservation':
  case 'atomic-commerce':
  case 'payment-consistency':
  case 'regressions':{
   requireVerified();const repeat=Number(options.repeat||5);
   if(!Number.isInteger(repeat)||repeat<1||repeat>5)throw new Error('REPEAT_MUST_BE_1_TO_5');
   const first=Number(options['repetition-start']||1);
   if(!Number.isInteger(first)||first<1||first+repeat-1>99)throw new Error('INVALID_REPETITION_START');
   const only=options.only?String(options.only).split(','):null;
   if(only?.some(id=>!/^\d{3}$/.test(id)))throw new Error('INVALID_CASE_SELECTION');
   const names=command==='lifecycle'?['lifecycle']:command==='cart-preservation'?['cart-preservation']:command==='atomic-commerce'?['atomic-commerce']:command==='payment-consistency'?['payment-consistency']:['cancellation','payment-replay','resource-contention','payment-recovery','fulfillment-rewards'];
   const suites=await Promise.all(names.map(async name=>(await import('./cases/'+name+'.case.mjs')).default));
   if(only?.some(id=>!suites.flat().some(spec=>spec.id===id)))throw new Error('UNKNOWN_CASE_SELECTION');
   let failed=false;
   for(const suite of suites){
    for(const spec of suite){
     if(only&&!only.includes(spec.id))continue;
     for(let r=first;r<first+(spec.concurrent?repeat:1);r++){const result=await runCase(spec,r);if(result.classification!=='PASS')failed=true;
      if(['INFRASTRUCTURE_ERROR','DATABASE_EXECUTION_ERROR'].includes(result.classification))throw new Error('STOPPED_AFTER_'+result.classification+': '+spec.id+' r'+r);}
    }
   }
   process.exitCode=failed?1:0;break;
  }
  case 'report':writeReport();break;
  case 'stop':console.log(json(await stopInstance(runId)));if(fs.existsSync(reportPath()))writeReport();break;
  default:throw new Error('Expected preflight|baseline|init|verify-isolation|existing-db-tests|regressions|payment-consistency|atomic-commerce|cart-preservation|report|stop');
 }
}catch(e){console.error(json({classification:'INFRASTRUCTURE_ERROR',message:e.message,code:e.code||null}));process.exitCode=2;}
