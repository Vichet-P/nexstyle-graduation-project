import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";

const prisma = new PrismaClient();

function readSeedPassword() {
  const password = process.env.ADMIN_SEED_PASSWORD;
  let message;

  if (typeof password !== "string" || !password.trim()) {
    message = "ADMIN_SEED_PASSWORD is required; supply it explicitly for this manual seed.";
  } else {
    const bytes = Buffer.byteLength(password, "utf8");
    if (bytes < 12 || bytes > 72) {
      message = "ADMIN_SEED_PASSWORD must contain 12 to 72 UTF-8 bytes.";
    }
  }

  if (message) {
    const error = new Error(message);
    error.code = "SEED_CONFIGURATION";
    throw error;
  }

  return password;
}

async function main() {
  const seedPassword = readSeedPassword();
  const adminEmail = "admin@nexstyle.com";

  const existingAdmin = await prisma.user.findUnique({
    where: { email: adminEmail },
  });

  if (!existingAdmin) {
    const hashedPassword = await bcrypt.hash(seedPassword, 12);

    await prisma.user.create({
      data: {
        name: "Super Admin",
        email: adminEmail,
        password: hashedPassword,
        role: "ADMIN",
      },
    });
    console.log("Default Admin created successfully!");
  } else {
    console.log("Admin user already exists.");
  }
}

main()
  .catch((e) => {
    console.error(
      e?.code === "SEED_CONFIGURATION"
        ? e.message
        : "Administrator seed failed. Check database configuration and access.",
    );
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
