-- AlterTable
ALTER TABLE `order` ADD COLUMN `contactMethod` VARCHAR(191) NULL,
    ADD COLUMN `contactValue` VARCHAR(191) NULL,
    ADD COLUMN `deliveryMethod` VARCHAR(191) NULL,
    ADD COLUMN `discountAmount` DOUBLE NOT NULL DEFAULT 0,
    ADD COLUMN `note` TEXT NULL,
    ADD COLUMN `promoCodeSnapshot` VARCHAR(191) NULL,
    ADD COLUMN `shippingAddress` TEXT NULL,
    ADD COLUMN `shippingFee` DOUBLE NOT NULL DEFAULT 0,
    ADD COLUMN `shippingName` VARCHAR(191) NULL,
    ADD COLUMN `shippingPhone` VARCHAR(191) NULL,
    ADD COLUMN `subtotalAmount` DOUBLE NOT NULL DEFAULT 0;
