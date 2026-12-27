import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";

import {
  requirePermission,
  requireAnyPermission,
} from "../middlewares/permission.middleware.js";

async function checkCustomerAccess(middleware) {
  const req = {
    user: {
      id: "invalid-user-id",
      role: "CUSTOMER",
    },
  };

  const res = {
    statusCode: 200,
    body: null,

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(body) {
      this.body = body;
      return this;
    },
  };

  let nextCalled = false;

  await middleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(res.statusCode, 403);
  assert.equal(res.body.success, false);
  assert.equal(nextCalled, false);
}

test("CUSTOMER cannot use MANAGE_ORDERS", async () => {
  await checkCustomerAccess(requirePermission("MANAGE_ORDERS"));
});

test("CUSTOMER cannot use staff permissions", async () => {
  await checkCustomerAccess(
    requireAnyPermission(["MANAGE_ORDERS", "MANAGE_PRODUCTS"]),
  );
});


test("ADMIN bypasses permission checks", async () => {
  const req = {
    user: {
      id: 1,
      role: "ADMIN",
    },
  };

  const middlewares = [
    requirePermission("MANAGE_ORDERS"),
    requireAnyPermission([
      "MANAGE_ORDERS",
      "MANAGE_PRODUCTS",
    ]),
  ];

  for (const middleware of middlewares) {
    let nextCalled = false;

    const res = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json() {
        return this;
      },
    };

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(res.statusCode, 200);
  }
});


test("Permission middleware rejects missing user", async () => {
  const req = {};

  const middlewares = [
    requirePermission("MANAGE_ORDERS"),
    requireAnyPermission(["MANAGE_PRODUCTS"]),
  ];

  for (const middleware of middlewares) {
    let nextCalled = false;

    const res = {
      statusCode: 200,
      body: null,

      status(code) {
        this.statusCode = code;
        return this;
      },

      json(body) {
        this.body = body;
        return this;
      },
    };

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 401);
    assert.equal(res.body.success, false);
    assert.equal(nextCalled, false);
  }
});


test("STAFF without assigned permissions is denied", async () => {
  const req = {
    user: {
      id: -1,
      role: "STAFF",
    },
  };

  const middlewares = [
    requirePermission("MANAGE_ORDERS"),
    requireAnyPermission([
      "MANAGE_ORDERS",
      "MANAGE_PRODUCTS",
    ]),
  ];

  for (const middleware of middlewares) {
    let nextCalled = false;

    const res = {
      statusCode: 200,
      body: null,

      status(code) {
        this.statusCode = code;
        return this;
      },

      json(body) {
        this.body = body;
        return this;
      },
    };

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 403);
    assert.equal(res.body.success, false);
    assert.equal(nextCalled, false);
  }
});


test("STAFF with assigned permission is allowed", async (t) => {
  const prisma = new PrismaClient();

  t.after(async () => {
    await prisma.$disconnect();
  });

  // Read an existing permission assignment
  const assignment = await prisma.staffPermission.findFirst({
    include: {
      permission: true,
    },
  });

  if (!assignment) {
    t.skip("No permission assignments found in database");
    return;
  }

  const req = {
    user: {
      id: assignment.userId,
      role: "STAFF",
    },
  };

  const permissionName = assignment.permission.name;

  const middlewares = [
    requirePermission(permissionName),
    requireAnyPermission([permissionName]),
  ];

  for (const middleware of middlewares) {
    let nextCalled = false;

    const res = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        this.body = body;
        return this;
      },
    };

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(res.statusCode, 200);
  }
});
