-- CreateIndex
CREATE INDEX `UserBehavior_userId_idx` ON `UserBehavior`(`userId`);

-- CreateIndex
CREATE INDEX `UserBehavior_productId_idx` ON `UserBehavior`(`productId`);

-- AddForeignKey
ALTER TABLE `UserBehavior` ADD CONSTRAINT `fk_user_behavior_user` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `UserBehavior` ADD CONSTRAINT `fk_user_behavior_product` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
