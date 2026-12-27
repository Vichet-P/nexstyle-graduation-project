ALTER TABLE `HomepageContent`
  ADD COLUMN `status` VARCHAR(191) NOT NULL DEFAULT 'PUBLISHED',
  ADD COLUMN `startAt` DATETIME(3) NULL,
  ADD COLUMN `endAt` DATETIME(3) NULL;

CREATE INDEX `HomepageContent_section_status_isActive_idx`
  ON `HomepageContent`(`section`, `status`, `isActive`);

CREATE INDEX `HomepageContent_startAt_endAt_idx`
  ON `HomepageContent`(`startAt`, `endAt`);
