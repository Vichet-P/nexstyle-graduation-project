import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { orderPayload } from "./fixtures.mjs";
import { SECRET, signedCallback } from "./vnpay.mjs";

export async function exerciseVariants({ db, concurrent, stage }) {
  process.env.VNP_HASHSECRET = SECRET;
  process.env.VNP_TMNCODE = "STEP1TEST";
  const { createProductService, updateProductService, getProductByIdService } = await import("../../src/services/product.service.js");
  const { createProductColor, updateProductColor, setProductImageColor } = await import("../../src/services/productColor.service.js");
  const { addProductSizeService, updateProductSizeService, deleteProductSizeService, transferVariantStock, getInventoryService } =
    await import("../../src/services/productSize.service.js");
  const { addToCartService, getCartService, removeCartItemService } = await import("../../src/services/cart.service.js");
  const { createOrderService, cancelOrderService, getOrderByIdService } = await import("../../src/services/order.service.js");
  const { lockOrder, cancelAllocation, expireReservation, confirmReturnService } = await import("../../src/services/order-lifecycle.service.js");
  const { handleVnpayIpnService } = await import("../../src/services/payment.service.js");

  const product = await createProductService({
    name: "New colored shirt", description: "Disposable stock fixture", categoryId: 71,
    price: 250_000, stock: 0, images: ["/uploads/products/synthetic-red.png", "/uploads/products/synthetic-shared.png"],
  });
  const buyer = await db.user.create({ data: { name: "Fixture buyer", email: "color-buyer@example.test", role: "CUSTOMER" } });
  const admin = await db.user.create({ data: { name: "Fixture administrator", email: "color-admin@example.test", role: "ADMIN" } });
  let red, blue, redM, blueM;
  const quantity = async (id, client = db) => (await client.productSize.findUniqueOrThrow({ where: { id } })).stock;
  const parent = async () => (await db.product.findUniqueOrThrow({ where: { id: product.id } })).stock;
  const newSize = async (color, size = "M") => {
    const created = await addProductSizeService(product.id, [{ colorId: color.id, size }]);
    return created.sizes.find(variant => variant.colorId === color.id && variant.size === size);
  };
  const add = (variant, units = 1) => addToCartService(buyer.id, product.id, undefined, units, variant.id);
  const order = method => createOrderService(buyer.id, orderPayload(method));
  const lines = id => db.orderItem.findMany({ where: { orderId: id }, orderBy: { id: "asc" } });
  const outcome = async (r, b, total = r + b) => {
    assert.deepEqual([await quantity(redM.id), await quantity(blueM.id), await parent()], [r,b,total]);
  };

  await stage("Named colors, same sizes, metadata validation, stable image IDs and duplicate rejection", async () => {
    red = await createProductColor(product.id, { key: "red", name: "Red", hex: "#df0012" });
    blue = await createProductColor(product.id, { key: "blue", name: "Blue" });
    assert.equal(red.hex, "#DF0012");
    await assert.rejects(async () => createProductColor(product.id, { key: "unspecified", name: "Reserved" }), /INVALID_COLOR/);
    await assert.rejects(async () => createProductColor(product.id, { key: "invalid", name: "Invalid", hex: "#342" }), /INVALID_COLOR/);
    await assert.rejects(addProductSizeService(product.id, [{ colorId: red.id, size: "M", stock: 2 }]), /NEW_VARIANT_REQUIRES_ZERO_STOCK/);
    redM = await newSize(red);
    blueM = await newSize(blue);
    assert.notEqual(redM.id, blueM.id);
    await assert.rejects(addProductSizeService(product.id, [{ colorId: red.id, size: "M" }]), /DUPLICATE_VARIANT/);
    await assert.rejects(db.productSize.create({ data: { productId: product.id, colorId: red.id, size: "m", stock: 0 } }), { code: "P2002" });
    await setProductImageColor(product.id, product.images[0].id, red.id);
    await updateProductService(product.id, { images: product.images.map(image => image.imageUrl) });
    const detail = await getProductByIdService(product.id);
    assert.deepEqual(detail.images.map(image => [image.id, image.colorId]), [[product.images[0].id,red.id],[product.images[1].id,null]]);
    assert.equal(detail.colors.length,3);
    assert.equal(detail.sizes.length,2);
    await outcome(0,0);
  });

  await stage("Cross-product foreign keys reject color, photo, cart and order variant references", async () => {
    const other = { productId: 61, colorId: red.id };
    await assert.rejects(db.productSize.create({ data: { ...other, size: "XL", stock: 0 } }), { code: "P2003" });
    await assert.rejects(db.productImage.update({ where: { id: 41 }, data: { colorId: red.id } }), { code: "P2003" });
    await assert.rejects(db.cartItem.update({ where: { id: 21 }, data: { productSizeId: redM.id } }), { code: "P2003" });
    await assert.rejects(db.orderItem.update({ where: { id: 1 }, data: { productSizeId: blueM.id } }), { code: "P2003" });
    await assert.rejects(addToCartService(buyer.id, 61, undefined, 1, redM.id), /VARIANT_RESELECTION_REQUIRED/);
  });

  await stage("Independent stock, transfer and parent recalculation, rollback if parent total overflows", async () => {
    await updateProductSizeService(redM.id, 7);
    await updateProductSizeService(blueM.id, 5);
    await outcome(7,5);
    await transferVariantStock(product.id, { fromVariantId: redM.id, toVariantId: blueM.id, quantity: 2 });
    await outcome(5,7);
    await assert.rejects(updateProductSizeService(redM.id, 2147483647), /INVALID_STOCK/);
    await outcome(5,7);
    await assert.rejects(transferVariantStock(product.id, { fromVariantId: redM.id, toVariantId: 51, quantity: 1 }), /SIZE_NOT_FOUND/);
    await outcome(5,7);
    await updateProductService(product.id, { stock: 99 });
    await outcome(5,7);
  });

  let cod;
  await stage("Same-size colors are different cart lines and COD consumes their exact stock", async () => {
    await add(redM, 2);
    await add(blueM);
    await assert.rejects(addToCartService(buyer.id, product.id, "M", 1), /VARIANT_RESELECTION_REQUIRED/);
    const cart = await getCartService(buyer.id);
    assert.deepEqual(cart.items.sort((a, b) => a.id - b.id).map(item=>[item.productSizeId,item.size,item.color.name,item.quantity]),
      [[redM.id,"M","Red",2],[blueM.id,"M","Blue",1]]);
    cod = await order("COD");
    await outcome(3,6);
    assert.deepEqual((await lines(cod.id)).map(item=>[item.productSizeId,item.size,item.colorName]),[[redM.id,"M","Red"],[blueM.id,"M","Blue"]]);
    assert.equal((await getCartService(buyer.id)).items.length,0);
  });

  await stage("Unresolved allocation and referenced variant deletion protection", async () => {
    await assert.rejects(deleteProductSizeService(redM.id), /SIZE_HAS_OUTSTANDING_ALLOCATION/);
    await assert.rejects(deleteProductSizeService(51), /SIZE_HAS_OUTSTANDING_ALLOCATION/);
    await assert.rejects(deleteProductSizeService(52), /SIZE_HAS_OUTSTANDING_ALLOCATION/);
    await assert.rejects(cancelOrderService(13,81), /LEGACY_ALLOCATION_REVIEW_REQUIRED/);
    assert.equal(await quantity(52),2);
    assert.equal((await db.order.findUniqueOrThrow({ where:{id:13} })).status,"PENDING");
    const unused=await newSize(red,"XL");
    await deleteProductSizeService(unused.id);
    assert.equal(await db.productSize.findUnique({ where:{id:unused.id} }),null);
    await outcome(3,6);
  });

  await stage("Color rename preserves purchased names, cancellation restores each line once", async () => {
    await updateProductColor(product.id, red.id, { name: "Ruby", hex: null });
    const detail = await getOrderByIdService(cod.id,buyer.id);
    assert.deepEqual(detail.items.map(item=>item.colorName),["Red","Blue"]);
    await cancelOrderService(cod.id,buyer.id);
    await assert.rejects(cancelOrderService(cod.id,buyer.id), /ORDER_NOT_CANCELLABLE/);
    await outcome(5,7);
  });

  await stage("VNPAY reservations and expiry affect only the selected color; late payment never reallocates", async () => {
    await add(blueM,2);
    const held = await order("VNPAY");
    await outcome(5,5);
    const saved = await db.order.findUniqueOrThrow({ where: { id: held.id } });
    assert.equal(saved.inventoryAllocationState,"RESERVED");
    assert.equal(saved.reservationExpiresAt - saved.createdAt, 15 * 60_000);
    assert.equal(await expireReservation(held.id), false);
    await db.order.update({ where:{id:held.id}, data:{reservationExpiresAt:new Date("2020-01-01")} });
    assert.equal(await expireReservation(held.id), true);
    assert.equal(await expireReservation(held.id), false);
    assert.equal((await lines(held.id))[0].productSizeId, blueM.id);
    await outcome(5,7);
    await handleVnpayIpnService(signedCallback(held.id,{amount:held.totalAmount,transaction:"10101"}));
    await outcome(5,7);
    assert.equal((await db.order.findUniqueOrThrow({where:{id:held.id}})).status,"CANCELLED");
    assert.equal(await db.paymentTransaction.count({where:{orderId:held.id}}),1);
  });

  await stage("Verified payment commits the existing reservation without a second deduction", async () => {
    await add(redM);
    const held = await order("VNPAY");
    const callback = signedCallback(held.id, { amount: held.totalAmount, transaction: "10102" });
    await outcome(4,7);
    await handleVnpayIpnService(callback);
    await handleVnpayIpnService(callback);
    const stored = await db.order.findUniqueOrThrow({ where: { id: held.id } });
    assert.equal(stored.paymentStatus, "PAID");
    assert.equal(stored.inventoryAllocationState, "COMMITTED");
    assert.equal(await db.paymentTransaction.count({where:{orderId:held.id}}),1);
    await outcome(4,7);
  });

  await stage("Verified unreserved payment allocates only the exact recorded variant", async () => {
    const pending = await db.order.create({ data: {
      userId: buyer.id, status: "PENDING", paymentMethod: "VNPAY", paymentStatus: "PENDING",
      inventoryAllocationState: "NONE", promotionAllocationState: "NONE", totalAmount: 250000,
      orderItems: { create: { productId: product.id, productSizeId: blueM.id, size: "M", colorName: "Blue", quantity: 1, price: 250000 } },
    } });
    const callback = signedCallback(pending.id, { amount: 250000, transaction: "10103" });
    await handleVnpayIpnService(callback);
    await handleVnpayIpnService(callback);
    assert.equal((await db.order.findUniqueOrThrow({ where: { id: pending.id } })).paymentStatus, "PAID");
    await outcome(4,6);
    await updateProductSizeService(blueM.id,7);
  });

  await stage("Return confirmation restores only the purchased color once", async () => {
    await add(redM,2);
    const shipped = await order("COD");
    await outcome(2,7);
    await db.order.update({ where:{id:shipped.id},data:{status:"SHIPPED"} });
    await db.$transaction(async tx=>cancelAllocation(tx,await lockOrder(tx,shipped.id),"STAFF",admin.id));
    await outcome(2,7);
    await confirmReturnService(shipped.id,admin.id,"Fixture checked resellable");
    await assert.rejects(confirmReturnService(shipped.id,admin.id,"Repeated fixture confirmation"),/RETURN_NOT_PENDING/);
    await outcome(4,7);
  });

  await stage("Legacy cart, unmatched item rejection and size-only COD checkout", async () => {
    const initial = await getCartService(81);
    assert.deepEqual(initial.items.sort((a, b) => a.id - b.id)
      .map(item => [item.productSizeId, item.requiresVariantReselection]), [[51, false], [null, true], [null, true]]);
    await assert.rejects(createOrderService(81,orderPayload("COD")),/VARIANT_RESELECTION_REQUIRED/);
    assert.equal(await quantity(51),8);
    await removeCartItemService(22,81);
    await removeCartItemService(23,81);
    await addToCartService(81,61,"M",1);
    const legacy = await createOrderService(81,orderPayload("COD"));
    const [line] = await lines(legacy.id);
    assert.deepEqual([line.productSizeId,line.size,line.colorName,Number(line.price)],[51,"M",null,150000]);
    assert.equal(await quantity(51),6);
    assert.equal(await quantity(52),2);
    const inventory = await getInventoryService();
    assert.equal(inventory.find(row=>row.id===51).soldQuantity,5);
  });

  await stage("Concurrent product lock: inventory edit and checkout serialize without losing either write", async () => {
    await add(redM,2);
    let acquired, release;
    const locked = new Promise(resolve=>{ acquired=resolve; });
    const hold = new Promise(resolve=>{ release=resolve; });
    const blocker=concurrent.$transaction(async tx=>{
      await tx.$queryRawUnsafe("SELECT id FROM Product WHERE id = ? FOR UPDATE",product.id);
      acquired();
      await hold;
    });
    try {
      await Promise.race([locked, blocker, delay(2000).then(()=>{ throw new Error("Fixture lock timed out"); })]);
      let checkoutSettled = false, editSettled = false;
      const checkout = order("COD").finally(()=>{ checkoutSettled=true; });
      const edit = updateProductSizeService(blueM.id,9).finally(()=>{ editSettled=true; });
      const both = Promise.all([checkout,edit]);
      await delay(160);
      const waited = !checkoutSettled && !editSettled;
      release();
      await both;
      assert.ok(waited);
      await outcome(2,9);
    } finally {
      release();
      await blocker;
    }
  });
}
