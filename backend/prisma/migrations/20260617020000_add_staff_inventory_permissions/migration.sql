-- Add inventory permissions for staff operational workflows
INSERT INTO `Permission` (`name`, `description`)
VALUES
  ('VIEW_INVENTORY', 'View stock levels and inventory health'),
  ('MANAGE_INVENTORY', 'Update product stock counts')
ON DUPLICATE KEY UPDATE
  `description` = VALUES(`description`);
