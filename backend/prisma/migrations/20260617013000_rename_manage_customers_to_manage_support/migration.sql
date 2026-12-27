/*  */-- Rename permission used for staff support access
UPDATE `Permission`
SET
  `name` = 'MANAGE_SUPPORT',
  `description` = 'View and reply to customer support conversations.'
WHERE `name` = 'MANAGE_CUSTOMERS';

UPDATE `Permission`
SET
  `description` = 'View and reply to customer support conversations.'
WHERE `name` = 'MANAGE_SUPPORT';
