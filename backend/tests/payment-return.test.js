import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {paymentReturnHtml} from '../src/utils/payment-return.js';
assert.match(process.env.DATABASE_URL || '',/^disabled:/);
process.env.VNP_TMNCODE='SYNTHETIC';
process.env.VNP_HASHSECRET='isolated-presentation-test-secret';
globalThis.prisma=new Proxy({}, {get(){throw Error('Payment presentation tests must not query a database');}});
const {handleVnpayReturn}=await import('../src/controllers/payment.controller.js');
async function request(accept) {
 const app=express();app.get('/return',handleVnpayReturn);
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 try{const res=await fetch('http://127.0.0.1:'+server.address().port+'/return',{headers:{Accept:accept}});return{status:res.status,type:res.headers.get('content-type'),cache:res.headers.get('cache-control'),body:await res.text()};}
 finally{await new Promise(resolve=>server.close(resolve));}
}
test('unsigned browser return stays rejected with useful HTML and no-store',async()=>{
 const r=await request('text/html,application/xhtml+xml');assert.equal(r.status,400);assert.match(r.type,/text\/html/);assert.match(r.body,/Payment could not be verified/);assert.match(r.body,/http:\/\/localhost:5173\/my-orders/);assert.equal(r.cache,'no-store');
});
test('JSON, wildcard and JSON-preferred return requests preserve the existing error contract',async()=>{
 for(const accept of ['application/json','*/*','application/json,text/html;q=0.5']){const r=await request(accept);assert.equal(r.status,400);assert.match(r.type,/application\/json/);assert.deepEqual(JSON.parse(r.body),{success:false,message:'Payment signature is invalid.'});}
});
test('presentation distinguishes settled from recorded but unsettled payment evidence',()=>{
 assert.match(paymentReturnHtml({settled:true,orderId:9}),/Payment recorded/);
 assert.match(paymentReturnHtml({settled:true,orderId:9}),/localhost:5173\/orders\/9/);
 assert.match(paymentReturnHtml({settled:false,receiptRecorded:true,orderId:9}),/Payment needs review/);
 assert.doesNotMatch(paymentReturnHtml({settled:false,receiptRecorded:true}),/Payment recorded/);
 assert.match(paymentReturnHtml({settled:false}),/Payment not confirmed/);
});
test('callback text and invalid identifiers cannot inject active content into the return page',()=>{
 const text=paymentReturnHtml({orderId:'"><script>alert(1)</script>',message:'<script>alert(2)</script>',bankCode:'<img onerror=alert(3)>'});assert.doesNotMatch(text,/<script|onerror|alert\(/);assert.match(text,/localhost:5173\/my-orders/);
});
