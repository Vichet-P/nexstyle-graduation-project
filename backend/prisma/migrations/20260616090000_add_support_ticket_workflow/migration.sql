-- AlterTable
ALTER TABLE `SupportMessage`
  ADD COLUMN `status` ENUM('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED') NOT NULL DEFAULT 'OPEN',
  ADD COLUMN `priority` ENUM('LOW', 'NORMAL', 'HIGH', 'URGENT') NOT NULL DEFAULT 'NORMAL',
  ADD COLUMN `isReadByStaff` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `staffReply` TEXT NULL,
  ADD COLUMN `repliedAt` DATETIME(3) NULL,
  ADD COLUMN `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);

-- Backfill existing support messages into the new staff workflow.
UPDATE `SupportMessage`
SET
  `isReadByStaff` = `isRead`,
  `status` = CASE WHEN `isRead` = true THEN 'RESOLVED' ELSE 'OPEN' END;

-- CreateTable
CREATE TABLE `SupportReply` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `supportMessageId` INTEGER NOT NULL,
  `staffId` INTEGER NULL,
  `message` TEXT NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  INDEX `SupportReply_supportMessageId_idx`(`supportMessageId`),
  INDEX `SupportReply_staffId_idx`(`staffId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `SupportReply`
  ADD CONSTRAINT `SupportReply_supportMessageId_fkey`
  FOREIGN KEY (`supportMessageId`) REFERENCES `SupportMessage`(`id`)
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SupportReply`
  ADD CONSTRAINT `SupportReply_staffId_fkey`
  FOREIGN KEY (`staffId`) REFERENCES `User`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;
