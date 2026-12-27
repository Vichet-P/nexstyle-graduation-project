-- Additive only. Existing allocations and cart history remain unknown.
-- Monetary column definitions and historical migration files are intentionally untouched.
ALTER TABLE `Order`
 ADD COLUMN `inventoryAllocationState` ENUM('LEGACY_UNKNOWN','NONE','RESERVED','COMMITTED','RELEASED','RETURN_PENDING') NOT NULL DEFAULT 'LEGACY_UNKNOWN',
 ADD COLUMN `promotionAllocationState` ENUM('LEGACY_UNKNOWN','NONE','HELD','CONSUMED','RELEASED') NOT NULL DEFAULT 'LEGACY_UNKNOWN',
 ADD COLUMN `cartConsumptionState` ENUM('LEGACY_UNKNOWN','CONSUMED') NOT NULL DEFAULT 'LEGACY_UNKNOWN',
 ADD COLUMN `reservationExpiresAt` DATETIME(3) NULL,
 ADD COLUMN `cancellationReason` ENUM('CUSTOMER','STAFF','RESERVATION_EXPIRED') NULL;
CREATE INDEX `Order_allocation_expiry_idx` ON `Order`(`inventoryAllocationState`,`reservationExpiresAt`,`id`);
CREATE TABLE `OrderLifecycleEvent` (
 `id` INTEGER NOT NULL AUTO_INCREMENT,
 `orderId` INTEGER NOT NULL,
 `actorId` INTEGER NULL,
 `kind` ENUM('ALLOCATION_ACQUIRED','PAYMENT_SETTLED','PROMOTION_CONSUMED','CANCELLED','EXPIRED','RETURN_CONFIRMED','LEGACY_CLASSIFIED') NOT NULL,
 `note` TEXT NULL,
 `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 PRIMARY KEY (`id`),
 INDEX `OrderLifecycleEvent_order_time_idx`(`orderId`,`createdAt`),
 CONSTRAINT `OrderLifecycleEvent_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE INDEX `PaymentTransaction_reconciliation_idx` ON `PaymentTransaction`(`paymentMethod`,`responseCode`,`createdAt`,`id`);
