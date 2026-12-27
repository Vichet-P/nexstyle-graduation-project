-- AlterTable
ALTER TABLE `category` ADD COLUMN `imageUrl` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `supportmessage` ALTER COLUMN `updatedAt` DROP DEFAULT;

