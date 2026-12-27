import prisma from "../config/prisma.js";

async function seedPermissions() {
  const permissions = [
    {
      name: "MANAGE_ORDERS",
      description: "Manage customer orders",
    },
    {
      name: "MANAGE_PRODUCTS",
      description: "Manage products",
    },
    {
      name: "MANAGE_SUPPORT",
      description: "View and reply to customer support conversations",
    },
    {
      name: "VIEW_INVENTORY",
      description: "View stock levels and inventory health",
    },
    {
      name: "MANAGE_INVENTORY",
      description: "Update product stock counts",
    },
    {
      name: "VIEW_REPORTS",
      description: "View reports",
    },
    {
      name: "MANAGE_PROMOTIONS",
      description: "Manage promotions",
    },
  ];

  for (const permission of permissions) {
    await prisma.permission.upsert({
      where: {
        name: permission.name,
      },

      update: {},

      create: permission,
    });
  }

  console.log("Permissions seeded successfully");
}

seedPermissions()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });

await prisma.permission.upsert({
  where: {
    name: "MANAGE_PRODUCTS",
  },

  update: {},

  create: {
    name: "MANAGE_PRODUCTS",
    description: "Create update delete products",
  },
});
