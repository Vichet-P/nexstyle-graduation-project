-- AlterTable
ALTER TABLE `order` MODIFY `paymentMethod` ENUM('COD', 'VNPAY', 'KHQR', 'VISA') NOT NULL;
