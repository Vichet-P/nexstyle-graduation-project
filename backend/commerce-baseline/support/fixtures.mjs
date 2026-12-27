export async function seed(db, { stock = 5, points = 0, secondProduct = false, promo = false, adminActor = false } = {}) {
  const a = await db.user.create({ data: { name: 'Customer A', email: 'a@example.test', role: 'CUSTOMER', points, address: 'Test address', phone: '012345678' } });
  const b = await db.user.create({ data: { name: 'Customer B', email: 'b@example.test', role: 'CUSTOMER', address: 'Test address', phone: '012345679' } });
  const staff = await db.user.create({ data: { name: 'Test Staff', email: 'staff@example.test', role: adminActor ? 'ADMIN' : 'STAFF' } });
  const admin = adminActor ? staff : null;
  const inventoryPermission=await db.permission.upsert({where:{name:'MANAGE_INVENTORY'},create:{name:'MANAGE_INVENTORY'},update:{}});
  await db.staffPermission.create({data:{userId:staff.id,permissionId:inventoryPermission.id}});
  const permission = await db.permission.upsert({ where: { name: 'MANAGE_ORDERS' }, create: { name: 'MANAGE_ORDERS' }, update: {} });
  await db.staffPermission.create({ data: { userId: staff.id, permissionId: permission.id } });
  const category = await db.category.create({ data: { name: 'Test category' } });
  const makeProduct = async name => {
    const product = await db.product.create({ data: { name, description: 'Synthetic fixture', price: 250000, stock, categoryId: category.id } });
    const color = await db.productColor.create({ data: { productId: product.id, key: 'unspecified' } });
    const size = await db.productSize.create({ data: { productId: product.id, colorId: color.id, size: 'M', stock } });
    return { ...product, sizes: [size] };
  };
  const product = await makeProduct('Test shirt');
  const productB = secondProduct ? await makeProduct('Second shirt') : product;
  for (const [user, item] of [[a, product], [b, productB]]) {
    await db.cart.create({ data: { userId: user.id, cartItems: { create: {
      productId: item.id, productSizeId: item.sizes[0].id, quantity: 1, size: 'M',
    } } } });
  }
  await db.rewardOption.create({ data: { name: '20 point reward', code: 'TEST20', requiredPoints: 20, discountType: 'FIXED_AMOUNT', discountValue: 30000 } });
  const promotion = promo ? await db.promoCode.create({ data: { code: 'ONCE', discountType: 'FIXED_AMOUNT', discountValue: 10000,
    minimumOrderAmount: 0, usageLimit: 1, usageCount: 0, startDate: new Date(Date.now() - 86400000), endDate: new Date(Date.now() + 86400000) } }) : null;
  return { a, b, staff, admin, product, productB, promotion };
}
export const orderPayload = (method = 'COD', promoCode) => ({
  paymentMethod: method, deliveryMethod: 'DELIVERY', shippingName: 'Test customer', shippingPhone: '012345678',
  shippingAddress: 'Synthetic test address', contactMethod: 'PHONE', promoCode, saveAddressToProfile: false
});
export async function pendingOrder(db, fixture, method = 'VNPAY', status = 'PENDING') {
  // These direct fixtures model explicitly verified historical allocation, not inferred production history.
  return db.order.create({ data: { userId: fixture.a.id, paymentMethod: method, status,
    inventoryAllocationState:method==="COD"?"COMMITTED":"NONE",promotionAllocationState:"NONE",cartConsumptionState:"LEGACY_UNKNOWN",
    subtotalAmount: 250000, totalAmount: 250000, orderItems: { create: { productId: fixture.product.id, productSizeId: fixture.product.sizes[0].id, size: 'M', quantity: 1, price: 250000 } } } });
}
