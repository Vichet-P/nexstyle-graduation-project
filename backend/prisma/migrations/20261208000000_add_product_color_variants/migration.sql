-- Add and backfill references before dropping the size-only unique keys.
CREATE TABLE ProductColor (
    id INTEGER NOT NULL AUTO_INCREMENT,
    productId INTEGER NOT NULL,
    `key` VARCHAR(191) NOT NULL,
    name VARCHAR(191) NULL,
    hex CHAR(7) NULL,
    UNIQUE INDEX ProductColor_productId_key_key(productId, `key`),
    UNIQUE INDEX ProductColor_productId_id_key(productId, id),
    PRIMARY KEY (id),
    CONSTRAINT ProductColor_productId_fkey FOREIGN KEY (productId) REFERENCES Product(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE ProductSize ADD COLUMN colorId INTEGER NULL;
ALTER TABLE ProductImage ADD COLUMN colorId INTEGER NULL;
ALTER TABLE CartItem ADD COLUMN productSizeId INTEGER NULL;
ALTER TABLE OrderItem ADD COLUMN productSizeId INTEGER NULL, ADD COLUMN colorName VARCHAR(191) NULL;

INSERT INTO ProductColor(productId, `key`) SELECT id, 'unspecified' FROM Product;
UPDATE ProductSize s JOIN ProductColor c ON c.productId = s.productId AND c.`key` = 'unspecified'
SET s.colorId = c.id;
-- A matching size added after an old cart line may be a replacement.
UPDATE CartItem i JOIN ProductSize s ON s.productId = i.productId AND s.size = i.size AND s.createdAt <= i.createdAt
SET i.productSizeId = s.id;
-- Never infer identity for unknown allocations or a size row created after purchase.
UPDATE OrderItem i JOIN `Order` o ON o.id = i.orderId
JOIN ProductSize s ON s.productId = i.productId AND s.size = i.size AND s.createdAt <= o.createdAt
SET i.productSizeId = s.id
WHERE o.inventoryAllocationState <> 'LEGACY_UNKNOWN';

ALTER TABLE ProductSize
    MODIFY colorId INTEGER NOT NULL,
    ADD UNIQUE INDEX ProductSize_productId_id_key(productId, id),
    ADD UNIQUE INDEX ProductSize_productId_colorId_size_key(productId, colorId, size),
    ADD CONSTRAINT ProductSize_productId_colorId_fkey FOREIGN KEY (productId, colorId)
        REFERENCES ProductColor(productId, id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE ProductSize DROP INDEX ProductSize_productId_size_key;

ALTER TABLE ProductImage
    ADD INDEX ProductImage_productId_colorId_idx(productId, colorId),
    ADD CONSTRAINT ProductImage_productId_colorId_fkey FOREIGN KEY (productId, colorId)
        REFERENCES ProductColor(productId, id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE CartItem
    ADD UNIQUE INDEX CartItem_cartId_productSizeId_key(cartId, productSizeId),
    ADD INDEX CartItem_productId_productSizeId_idx(productId, productSizeId),
    ADD CONSTRAINT CartItem_productId_productSizeId_fkey FOREIGN KEY (productId, productSizeId)
        REFERENCES ProductSize(productId, id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE CartItem DROP INDEX CartItem_cartId_productId_size_key;
ALTER TABLE OrderItem
    ADD INDEX OrderItem_productId_productSizeId_idx(productId, productSizeId),
    ADD CONSTRAINT OrderItem_productId_productSizeId_fkey FOREIGN KEY (productId, productSizeId)
        REFERENCES ProductSize(productId, id) ON DELETE RESTRICT ON UPDATE CASCADE;
