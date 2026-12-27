-- AlterTable
ALTER TABLE `promocode` ADD COLUMN `usageCount` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `usageLimit` INTEGER NULL;
