CREATE TABLE `HomepageContent` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `section` VARCHAR(191) NOT NULL,
  `title` VARCHAR(191) NOT NULL,
  `eyebrow` VARCHAR(191) NULL,
  `description` TEXT NULL,
  `imageUrl` TEXT NULL,
  `ctaLabel` VARCHAR(191) NULL,
  `ctaLink` TEXT NULL,
  `secondaryCtaLabel` VARCHAR(191) NULL,
  `secondaryCtaLink` TEXT NULL,
  `displayOrder` INTEGER NOT NULL DEFAULT 0,
  `isActive` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  INDEX `HomepageContent_section_isActive_idx`(`section`, `isActive`),
  INDEX `HomepageContent_displayOrder_idx`(`displayOrder`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
