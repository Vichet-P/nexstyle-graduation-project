import test from "node:test";
import assert from "node:assert/strict";
import { MODEL, MODEL_KEY, EMBEDDING_PIPELINE } from "../src/config/visual-search.js";
import { buildIndex, validateIndex } from "../src/services/catalog-index.service.js";
import { assertEmbeddingRuntime } from "../src/utils/visual-pipeline.js";
const vector=Array.from({length:512},(_,i)=>Number(i===0));
const empty=()=>({format:1,model:MODEL,modelKey:MODEL_KEY,images:[]});
test("index identity rejects old and altered generation pipelines",()=>{
  assert.equal(validateIndex(empty()).modelKey,MODEL_KEY);
  const {pipeline,preprocessingConfigSha256,...legacy}=MODEL;
  assert.throws(()=>validateIndex({...empty(),model:legacy,modelKey:JSON.stringify(legacy)}),/INVALID_VISUAL_INDEX/);
  for(const key of Object.keys(EMBEDDING_PIPELINE)) {
    const model={...MODEL,pipeline:{...pipeline,[key]:"other"}};
    assert.throws(()=>validateIndex({...empty(),model,modelKey:JSON.stringify(model)}),/INVALID_VISUAL_INDEX/);
    assert.throws(()=>validateIndex({...empty(),model}),/INVALID_VISUAL_INDEX/);
  }
});
test("installed worker pipeline must match the index generation identity",()=>{
  assertEmbeddingRuntime({...EMBEDDING_PIPELINE});
  for(const key of Object.keys(EMBEDDING_PIPELINE))assert.throws(()=>assertEmbeddingRuntime({...EMBEDDING_PIPELINE,[key]:"other"}),/PIPELINE_MISMATCH/);
});
test("fingerprints reuse embeddings only within a compatible pipeline",async()=>{
  let calls=0;const images=[{id:1,productId:18,imageUrl:"/uploads/products/synthetic.jpg"}];
  const options={readImage:async()=>({bytes:Buffer.from("synthetic"),extension:".jpg",fingerprint:"a".repeat(64)}),embed:async()=>{calls++;return {embedding:vector};}};
  const first=await buildIndex(images,options);const next=await buildIndex(images,{...options,previous:first});
  assert.equal(calls,1);assert.equal(next.summary.reused,1);assert.equal(next.summary.generated,0);
  await assert.rejects(buildIndex(images,{...options,previous:{...first,modelKey:"old"}}),/INVALID_VISUAL_INDEX/);
  assert.equal(calls,1);
});

// Narrow regression for the separately approved Express transitive patch.
test("proxy-addr patch does not trust arbitrary IPv4 clients via malformed mapped subnet",async()=>{
  const {default:proxy}=await import("proxy-addr");
  const {default:express}=await import("express");
  assert.equal(express().get("trust proxy"),false);
  assert.equal(proxy.compile("10.0.0.0/8")("10.1.2.3"),true);
  assert.equal(proxy.compile("10.0.0.0/8")("203.0.113.9"),false);
  let accepted=false;try{accepted=proxy.compile("::ffff:10.0.0.0/8")("203.0.113.9");}catch{}
  assert.equal(accepted,false);
});
