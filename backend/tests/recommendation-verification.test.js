import { signalReader } from "./recommendation-signal-fixture.js";
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
assert.match(process.env.DATABASE_URL || '', /^disabled:/, 'Synthetic tests require a disabled database URL');
const NOW = Date.UTC(2026, 10, 25, 12);
const day = 86400000;
const age = days => new Date(NOW - days * day);
let products, behaviors, reads;
const product = (id, extra = {}) => ({ id, name: 'Synthetic ' + id, categoryId: 10, category: { id: 10, name: 'Category' }, brand: 'alpha', gender: 'men', price: 200000, discountPrice: null, isActive: true, stock: 5, sizes: [{ size: 'M', stock: 5 }], images: [], reviews: [], _count: {}, isFeatured: false, createdAt: age(100), ...extra });
const event = (p, actionType = 'VIEW', days = 2, userId = 1) => ({ product: p, productId: p.id, actionType, createdAt: age(days), userId });
function matches(p, w = {}) {
 if (w.isActive !== undefined && p.isActive !== w.isActive) return false;
 if (w.stock?.gt !== undefined && p.stock <= w.stock.gt) return false;
 if (w.sizes?.some && !p.sizes.some(s => s.stock > w.sizes.some.stock.gt)) return false;
 if (w.id?.not === p.id || w.id?.notIn?.includes(p.id)) return false;
 for (const key of ['categoryId', 'brand', 'gender']) {
  if (w[key]?.in && !w[key].in.some(v => String(v).toLowerCase() === String(p[key]).toLowerCase())) return false;
  if (typeof w[key] === 'string' && w[key].toLowerCase() !== String(p[key]).toLowerCase()) return false;
  if (typeof w[key] === 'number' && w[key] !== p[key]) return false;
 }
 if (w.price?.gte !== undefined && p.price < w.price.gte) return false;
 if (w.price?.lte !== undefined && p.price > w.price.lte) return false;
 return !w.OR || w.OR.some(c => matches(p, c));
}
globalThis.prisma = {
  $queryRaw: signalReader(() => products, () => behaviors, row => reads.push(row)),
 userBehavior: { findMany: async args => {
  reads.push({ model: 'behavior', ...args });
  assert.equal(typeof args.where.userId, 'number');
  return behaviors.filter(b => b.userId === args.where.userId).sort((a,b) => b.createdAt-a.createdAt).slice(0,args.take);
 } },
 product: {
  findMany: async args => {
   reads.push({ model: 'product', ...args });
   assert.ok(Number.isInteger(args.take) && args.take > 0 && args.take <= 192);
   return products.filter(p => matches(p,args.where)).sort((a,b) => b.createdAt-a.createdAt).slice(0,args.take);
  },
  findUnique: async ({where}) => products.find(p => p.id === where.id) || null,
 },
};
const {getRecommendationsService: recommend, getRelatedProductsService: related} = await import('../src/services/recommendation.service.js');
beforeEach(t => { products=[]; behaviors=[]; reads=[]; t.mock.method(Date,'now',()=>NOW); });
const ids = rows => rows.map(p=>p.id);
function workedExample() {
 const h1=product(101), h2=product(102,{price:300000}), h3=product(103,{categoryId:20,brand:'beta',gender:'women',price:400000});
 behaviors=[event(h1,'PURCHASE',2),event(h2,'WISHLIST',20),event(h3,'VIEW',100)];
 products=[
  product(1,{price:240000,createdAt:age(20),isFeatured:true,reviews:[{rating:4},{rating:5}],_count:{orderItems:2,wishlist:1,cartItems:1,reviews:2,userBehaviors:5}}),
  product(2,{brand:'beta',price:300000}),
  product(3,{categoryId:20,brand:'beta',gender:'women',price:400000,createdAt:age(5),reviews:[{rating:5},{rating:5}],_count:{orderItems:10,reviews:2}}),
 ];
}
test('worked example: independently calculated profile, popularity, rating, price and recency produce 80.70 > 41.65 > 31.80', async () => {
 workedExample();
 const result=await recommend(1,3);
 assert.deepEqual(result.map(p=>[p.id,p.recommendationScore]),[[1,80.7],[2,41.65],[3,31.8]]);
 assert.ok(result.every(p=>p.recommendationSource==='PERSONALIZED' && Number.isFinite(p.recommendationScore)));
});
test('contrasting users receive different ranking; changes to a different user profile do not leak into this profile', async () => {
 workedExample();
 const before=(await recommend(1,3)).map(p=>[p.id,p.recommendationScore]);
 const h=product(104,{categoryId:20,brand:'beta',gender:'women',price:400000});
 behaviors.push(...Array.from({length:3},()=>event(h,'PURCHASE',2,2)));
 const other=await recommend(2,3);
 assert.deepEqual(other.map(p=>[p.id,p.recommendationScore]),[[3,146],[2,36.5],[1,23.7]]);
 assert.deepEqual((await recommend(1,3)).map(p=>[p.id,p.recommendationScore]),before);
 assert.ok(reads.filter(r=>r.model==='behavior').every(r=>[1,2].includes(r.userId)));
});
test('all five action weights affect personalization exactly, independently of statistics endpoint', async () => {
 products=[product(1)];
 for(const [action,weight] of [['VIEW',1],['CLICK',2],['CART',4],['WISHLIST',5],['PURCHASE',10]]) {
  behaviors=Array.from({length:3},(_,i)=>event(product(100+i),action,2));
  assert.equal((await recommend(1,1))[0].recommendationScore, Number((10.8*weight+8).toFixed(2)),action);
 }
});
test('behavior age cutoffs are inclusive at 7, 30, 90 and 180 days', async () => {
 products=[product(1)];
 for(const [days,expected] of [[7,18.8],[7.01,17],[30,17],[30.01,15.2],[90,15.2],[90.01,13.4],[180,13.4],[180.01,11.6]]) {
  behaviors=Array.from({length:3},(_,i)=>event(product(100+i),'VIEW',days));
  assert.equal((await recommend(1,1))[0].recommendationScore,expected,String(days));
 }
});
test('price similarity cutoffs use relative base-price difference and never alter sale prices', async () => {
 behaviors=Array.from({length:3},(_,i)=>event(product(100+i),'VIEW',100));
 for(const [price,bonus] of [[230000,8],[230001,5],[260000,5],[260001,2],[300000,2],[300001,0],[170000,8],[140000,5],[100000,2],[0,0]]) {
  products=[product(1,{price,discountPrice:12345})];
  const [p]=await recommend(1,1);
  assert.equal(p.recommendationScore,Number((5.4+bonus).toFixed(2)),String(price));
  assert.equal(p.price,price); assert.equal(p.discountPrice,12345);
 }
});
test('cold-start formula includes capped popularity, rounded rating, featured boost and product-age boundaries', async () => {
 for(const [days,recency] of [[14,4],[14.01,3],[30,3],[30.01,1.5],[90,1.5],[90.01,0]]) {
  products=[product(1,{createdAt:age(days),isFeatured:true,reviews:[{rating:4},{rating:4},{rating:5}],_count:{orderItems:100,reviews:3}})];
  const [p]=await recommend(1,1);
  assert.equal(p.averageRating,4.3);
  assert.equal(p.recommendationScore,Number((20+5.16+4+recency).toFixed(2)));
 }
});
test('two events use cold start; third event enables personalization', async () => {
 products=[product(1)]; behaviors=[event(product(100)),event(product(100), "VIEW",3)];
 assert.equal((await recommend(1,1))[0].recommendationScore,0);
 behaviors.push(event(product(100), "VIEW",4));
 assert.equal((await recommend(1,1))[0].recommendationScore,18.8);
});
test('primary candidates and backfill exclude seen and already selected IDs without duplicates', async () => {
 const seen=product(100); behaviors=Array.from({length:3},(_,i)=>event(seen,'VIEW',i+1));
 products=[seen,product(1),product(2,{categoryId:20,brand:'beta',gender:'women'}),product(3,{categoryId:30,brand:'gamma',gender:'other'})];
 const result=await recommend(1,3);
 assert.deepEqual(ids(result),[1,2,3]); assert.equal(new Set(ids(result)).size,result.length);
 const q=reads.filter(r=>r.model==='product');
 assert.equal(q.length,2); assert.equal(q[0].take,24); assert.equal(q[1].take,12);
 assert.deepEqual(q[1].where.id.notIn,[100,1]);
});
test('history cap discards older preference and maximum result window remains bounded', async () => {
 const recent=product(100),old=product(101,{categoryId:20,brand:'beta',gender:'women'});
 behaviors=[event(old,'PURCHASE',20),...Array.from({length:150},(_,i)=>event({...recent,id:1000+i},'VIEW',2))];
 products=Array.from({length:30},(_,i)=>product(i+1));
 const out=await recommend(1,1000);
 assert.equal(out.length,24); assert.ok(out.every(p=>p.recommendationScore===548));
 assert.match(reads[0].sql,/LIMIT 150/); assert.match(reads[0].sql,/ORDER BY s.createdAt DESC/);
 assert.equal(reads[1].take,192);
});
test('only top three profile attributes enter primary retrieval; backfill stays at 4K', async () => {
 behaviors=[1,2,3,4].map(i=>event(product(100+i,{categoryId:i,brand:'b'+i,gender:'g'+i}),'VIEW',i));
 await recommend(1,24);
 const q=reads.filter(r=>r.model==='product');
 assert.ok(q[0].where.OR.every(clause=>Object.values(clause)[0].in.length===3));
 assert.deepEqual(q.map(r=>r.take),[192,96,96]);
});
test('no unseen candidates falls back to global cold-start products, with finite scores and bounded queries', async () => {
 const p=product(1);products=[p];behaviors=Array.from({length:3},(_,i)=>event(p,'VIEW',i+1));
 const out=await recommend(1,2);
 assert.deepEqual(ids(out),[1]);assert.equal(out[0].recommendationSource,'COLD_START');
 assert.deepEqual(reads.filter(r=>r.model==='product').map(r=>r.take),[16,8,8]);
 products=[];assert.deepEqual(await recommend(1,2),[]);
});
test('equal scores preserve candidate query order; newer input comes first without invented ID tie-break', async () => {
 products=[product(9,{createdAt:age(110)}),product(7,{createdAt:age(101)}),product(2,{createdAt:age(101)})];
 assert.deepEqual(ids(await recommend(1,3)),[7,2,9]);
});
test('related score combines exact content matches, price similarity and global boosts', async () => {
 workedExample();const source=product(100,{price:240000});products.push(source);
 const result=await related(100,3);
 assert.deepEqual(result.map(p=>[p.id,p.recommendationScore]),[[1,57.7],[2,27]]);
 assert.ok(!ids(result).includes(100));
});
