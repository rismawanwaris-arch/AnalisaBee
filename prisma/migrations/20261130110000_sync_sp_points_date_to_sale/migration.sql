-- Realign previously imported SP activation points to their linked POS sale date
-- so points uploaded after a period cut-off stay in the sale's original period.
UPDATE "sp_activation_points" sp
SET "tanggal" = s."tanggal"
FROM "sales" s
WHERE sp."saleId" = s."id"
  AND sp."tanggal" IS DISTINCT FROM s."tanggal";
