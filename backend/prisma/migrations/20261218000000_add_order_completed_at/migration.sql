-- AlterTable
ALTER TABLE `Order` ADD COLUMN `completedAt` DATETIME(3) NULL;

-- CreateIndex
CREATE INDEX `Order_status_completedAt_idx` ON `Order`(`status`, `completedAt`);

