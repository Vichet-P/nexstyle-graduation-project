-- AlterTable
ALTER TABLE `promocode` ADD COLUMN `minimumOrderAmount` DOUBLE NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE `rewardoption` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `requiredPoints` INTEGER NOT NULL,
    `discountType` VARCHAR(191) NOT NULL DEFAULT 'FIXED_AMOUNT',
    `discountValue` DOUBLE NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `rewardoption_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Seed default reward options from the previous hard-coded tiers.
INSERT INTO `rewardoption` (`name`, `code`, `requiredPoints`, `discountType`, `discountValue`, `isActive`, `createdAt`, `updatedAt`)
VALUES
  ('50,000 VND Discount', 'SAVE50K', 50, 'FIXED_AMOUNT', 50000, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('100,000 VND Discount', 'SAVE100K', 100, 'FIXED_AMOUNT', 100000, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('200,000 VND Discount', 'SAVE200K', 200, 'FIXED_AMOUNT', 200000, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('Free Shipping', 'FREESHIP', 20, 'FREE_SHIPPING', 30000, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3));
