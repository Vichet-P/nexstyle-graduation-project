import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
// Exercise the actual asynchronous product-loading effect without a browser,
// credentials, HTTP requests or writes to real behavior history.
const source=fs.readFileSync(new URL('../src/pages/customer/ProductDetail.jsx',import.meta.url),'utf8').replaceAll('\r\n','\n');
const marker='  useEffect(() => {\n    let ignore = false;';
const start=source.indexOf(marker);
assert.ok(start>=0 && start===source.lastIndexOf(marker),'Identify exactly one product-loading effect');
const end=source.indexOf('  }, [id]);',start);
assert.ok(end>start,'Effect boundary must remain explicit');
const effect=source.slice(start+'  useEffect(() => {'.length,end);
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function setup({failOptional=false}={}) {
 let resolveProduct;
 const state={},events=[],requests=[],errors=[];
 const context={
  id:'7',getAvailableSizes:p=>p.sizes,
  productApi:{getProductById:()=>new Promise(resolve=>{resolveProduct=resolve;})},
  behaviorApi:{trackBehavior:async data=>{events.push(data);}},
  reviewApi:{getProductReviews:async(id,params)=>{requests.push({type:'reviews',id,params});if(failOptional) throw Error('synthetic optional error');return{reviews:[{rating:4}],averageRating:4,reviewCount:1};}},
  recommendationApi:{getRelatedProducts:async(id,params)=>{requests.push({type:'related',id,params});if(failOptional) throw Error('synthetic optional error');return{products:[{id:7},{id:8},{id:9},{id:10},{id:11},{id:12}]};}},
  toast:{error:message=>errors.push(message)},
 };
 for(const key of ['Product','SelectedImageIndex','Quantity','RelatedProducts','Reviews','AverageRating','ReviewCount','SelectedSize','Loading']) context['set'+key]=value=>{state[key]=value;};
 const cleanup=vm.runInNewContext('(() => {'+effect+'})()',context,{timeout:1000});
 const complete=async()=>{resolveProduct({product:{id:7,sizes:[{size:'M',stock:2}]}});await flush();};
 return{state,events,requests,errors,cleanup,complete};
}
test('superseded product request cannot record VIEW, request related data or update the new page',async()=>{
 const flow=setup();flow.cleanup();await flow.complete();
 assert.equal(flow.events.length,0);assert.equal(flow.requests.length,0);assert.deepEqual(flow.state,{});
});
test('active product request records VIEW and consumes bounded related products without source product',async()=>{
 const flow=setup();await flow.complete();
 assert.equal(flow.events.length,1);assert.equal(flow.events[0].actionType,'VIEW');assert.equal(flow.events[0].productId,7);
 assert.equal(flow.state.Product.id,7);assert.equal(flow.state.SelectedSize,'M');assert.equal(flow.state.Loading,false);
 assert.deepEqual(flow.state.RelatedProducts.map(p=>p.id),[8,9,10,11]);
 const request=flow.requests.find(r=>r.type==='related');assert.equal(request.id,7);assert.equal(request.params.limit,4);
 assert.equal(flow.errors.length,0);
});
test('optional related or review failures leave the valid product usable with empty recommendations',async()=>{
 const flow=setup({failOptional:true});await flow.complete();
 assert.equal(flow.state.Product.id,7);assert.equal(flow.state.Loading,false);
 assert.equal(flow.state.RelatedProducts.length,0);assert.equal(flow.errors.length,0);
 assert.ok(flow.events.every(e=>e.actionType==='VIEW'));
});
