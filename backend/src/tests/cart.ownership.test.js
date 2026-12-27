
import test from "node:test";
import assert from "node:assert/strict";

import {
  updateCartItemService,
  removeCartItemService,
} from "../services/cart.service.js";

function transactional(db) {
  db.$transaction=async callback=>callback(db);
  db.$queryRawUnsafe=async(sql,id)=>{assert.match(sql,/FOR UPDATE/);assert.equal(id,11);return [{id:100}];};
  return db;
}

function createMockDatabase() {
  let writeCount = 0;
  let lookupCount = 0;

  const db = {
    cart: {
      async findUnique({ where }) {
        assert.deepEqual(where, { userId: 11 });
        return { id: 100 };
      },
    },

    cartItem: {
      async findFirst({ where }) {
        assert.deepEqual(where, {
          id: 202,
          cartId: 100,
        });

        lookupCount++;
        // Item 202 does not belong to cart 100.
        return null;
      },

      async update() {
        writeCount++;
        throw new Error("Unexpected update");
      },

      async delete() {
        writeCount++;
        throw new Error("Unexpected delete");
      },
    },
  };

  return {
    db: transactional(db),
    getWriteCount: () => writeCount,
    getLookupCount: () => lookupCount,
  };
}

test("Customer cannot update another customer's cart item", async () => {
  const mock = createMockDatabase();

  await assert.rejects(
    updateCartItemService(202, 2, 11, mock.db),
    { message: "ITEM_NOT_FOUND" }
  );

  assert.equal(mock.getLookupCount(), 1);
  assert.equal(mock.getWriteCount(), 0);
});

test("Customer cannot remove another customer's cart item", async () => {
  const mock = createMockDatabase();

  await assert.rejects(
    removeCartItemService(202, 11, mock.db),
    { message: "ITEM_NOT_FOUND" }
  );

  assert.equal(mock.getLookupCount(), 1);
  assert.equal(mock.getWriteCount(), 0);
});


test("Customer can update their own cart item", async () => {
  let updateCount = 0;

  const db = {
    cart: {
      async findUnique({ where }) {
        assert.deepEqual(where, { userId: 11 });
        return { id: 100 };
      },
    },

    cartItem: {
      async findFirst({ where }) {
        assert.deepEqual(where, {
          id: 202,
          cartId: 100,
        });

        return {
          id: 202,
          cartId: 100,
          productId: 55,
          productSizeId: 31,
          size: "M",
        };
      },

      async update({ where, data }) {
        assert.deepEqual(where, { id: 202 });
        assert.deepEqual(data, { quantity: 3 });

        updateCount++;

        return {
          id: 202,
          quantity: 3,
        };
      },
    },

    productSize: {
      async findFirst({ where }) {
        assert.deepEqual(where, {
          id: 31,
          productId: 55,
          product: { isActive: true },
        });

        return { stock: 10 };
      },
    },
  };

  const result = await updateCartItemService(
    202,
    3,
    11,
    transactional(db)
  );

  assert.equal(result.quantity, 3);
  assert.equal(updateCount, 1);
});

test("Customer can remove their own cart item", async () => {
  let deleteCount = 0;

  const db = {
    cart: {
      async findUnique({ where }) {
        assert.deepEqual(where, { userId: 11 });
        return { id: 100 };
      },
    },

    cartItem: {
      async findFirst({ where }) {
        assert.deepEqual(where, {
          id: 202,
          cartId: 100,
        });

        return {
          id: 202,
          cartId: 100,
        };
      },

      async delete({ where }) {
        assert.deepEqual(where, { id: 202 });

        deleteCount++;

        return { id: 202 };
      },
    },
  };

  await removeCartItemService(202, 11, transactional(db));

  assert.equal(deleteCount, 1);
});
