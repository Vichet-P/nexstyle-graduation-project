import assert from 'node:assert/strict';
import { cleanEnv, BLOCKED_URL } from '../support/preflight.mjs';
import { connectScenario, targetFor, validateTarget } from '../support/database.mjs';
import { ownerFor } from '../support/mysql-instance.mjs';

export default [{
 id:'000',name:'Harness isolation and real rollback',kind:'CONTROL',
 async run(c){
  const previous=process.env.DATABASE_URL;
  try {
   process.env.DATABASE_URL='mysql://poison:poison@production.invalid:3306/application';
   assert.equal(cleanEnv().DATABASE_URL,BLOCKED_URL);
   const target=targetFor(c.runId,c.database),owner=ownerFor(c.runId);
   assert.throws(()=>validateTarget(owner,{...target,host:'production.invalid'}),/UNOWNED_DATABASE_TARGET/);
   assert.throws(()=>validateTarget(owner,{...target,port:3306}),/UNOWNED_DATABASE_TARGET/);
   assert.throws(()=>validateTarget(owner,{...target,database:'application'}),/UNOWNED_DATABASE_TARGET/);
   const other=await connectScenario(c.runId,c.database);
   try {
    const [mine]=await c.db.$queryRawUnsafe('SELECT CONNECTION_ID() connectionId');
    assert.notEqual(String(mine.connectionId),String(other.identity.connectionId));
    c.evidence.isolation={coordinator:mine,independent:other.identity,ambientUrlRejected:true};
   }finally{await other.db.$disconnect();}
  }finally{if(previous===undefined)delete process.env.DATABASE_URL;else process.env.DATABASE_URL=previous;}
  await assert.rejects(c.db.$queryRawUnsafe('SELECT token FROM nxs1control.owner'), e => e.code === 'P2010' && ['1142','1044'].includes(String(e.meta?.code)));
  const columns=await c.db.$queryRawUnsafe("SELECT COLUMN_NAME columnName, DATA_TYPE dataType, NUMERIC_SCALE scale FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND LOWER(TABLE_NAME)='order' AND COLUMN_NAME='totalAmount'");
  assert.equal(columns[0].dataType,'decimal');assert.equal(Number(columns[0].scale),0);
  const rollback=await c.invoke('rollback',{userId:c.fixture.a.id});
  assert.equal(rollback.ok,false);assert.equal(rollback.error.message,'INJECTED_TEST_FAILURE');
  const state=await c.capture();
  assert.equal(state.users.find(u=>u.id===c.fixture.a.id).points,0);
 }
}];
