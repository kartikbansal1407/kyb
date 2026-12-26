-- Product recipes, production cost snapshots and private costing.

ALTER TABLE "BatchMaterial"
  ADD COLUMN "qtyPerPiece" DECIMAL(12,4),
  ADD COLUMN "wastagePercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN "unitRate" DECIMAL(12,2),
  ADD COLUMN "cost" DECIMAL(16,2);

ALTER TABLE "ProductionBatch"
  ADD COLUMN "materialCost" DECIMAL(16,2),
  ADD COLUMN "miscCost" DECIMAL(16,2),
  ADD COLUMN "totalCost" DECIMAL(16,2),
  ADD COLUMN "costPerPiece" DECIMAL(16,2),
  ADD COLUMN "hasMissingRate" BOOLEAN;

CREATE TABLE "ProductMaterial" (
    "id" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "materialId" UUID NOT NULL,
    "qtyPerPiece" DECIMAL(12,4) NOT NULL,
    "wastagePercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ProductMaterial_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProductMiscCost" (
    "id" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "amountPerPiece" DECIMAL(12,2) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ProductMiscCost_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BatchMiscCost" (
    "id" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "amountPerPiece" DECIMAL(12,2) NOT NULL,
    "total" DECIMAL(16,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BatchMiscCost_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProductMaterial_materialId_idx" ON "ProductMaterial"("materialId");
CREATE UNIQUE INDEX "ProductMaterial_productId_materialId_key" ON "ProductMaterial"("productId", "materialId");
CREATE INDEX "ProductMiscCost_productId_idx" ON "ProductMiscCost"("productId");
CREATE INDEX "BatchMiscCost_batchId_idx" ON "BatchMiscCost"("batchId");

ALTER TABLE "ProductMaterial" ADD CONSTRAINT "ProductMaterial_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProductMaterial" ADD CONSTRAINT "ProductMaterial_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "RawMaterial"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProductMiscCost" ADD CONSTRAINT "ProductMiscCost_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BatchMiscCost" ADD CONSTRAINT "BatchMiscCost_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ProductionBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill existing batch lines from the old manually entered quantities.
-- The per-piece quantity is derived from the net quantity (quantityUsed -
-- wastage). Current weighted-average rates are used for the historical cost,
-- and every pre-existing batch is flagged as incomplete because it never had
-- a real snapshot. New batches always write real snapshots.
WITH purchase_rates AS (
  SELECT item."materialId", SUM(item."quantity") AS qty, SUM(item."taxableValue") AS value
  FROM "PurchaseItem" item
  JOIN "Purchase" purchase ON purchase."id" = item."purchaseId"
  WHERE purchase."deletedAt" IS NULL
  GROUP BY item."materialId"
), opening_rates AS (
  SELECT adjustment."materialId", SUM(adjustment."change") AS qty,
    SUM(adjustment."change" * adjustment."unitRate") AS value
  FROM "StockAdjustment" adjustment
  WHERE adjustment."reason" = 'OPENING'
    AND adjustment."deletedAt" IS NULL
    AND adjustment."materialId" IS NOT NULL
    AND adjustment."unitRate" IS NOT NULL
  GROUP BY adjustment."materialId"
), rates AS (
  SELECT material."id" AS material_id,
    CASE
      WHEN COALESCE(purchase.qty, 0) + COALESCE(opening.qty, 0) > 0 THEN
        (COALESCE(purchase.value, 0) + COALESCE(opening.value, 0))
        / (COALESCE(purchase.qty, 0) + COALESCE(opening.qty, 0))
      ELSE NULL
    END AS rate
  FROM "RawMaterial" material
  LEFT JOIN purchase_rates purchase ON purchase."materialId" = material."id"
  LEFT JOIN opening_rates opening ON opening."materialId" = material."id"
)
UPDATE "BatchMaterial" line
SET "qtyPerPiece" = calculated.qty_per_piece,
    "wastagePercent" = calculated.wastage_percent,
    "unitRate" = ROUND(calculated.rate, 2),
    "cost" = CASE
      WHEN calculated.rate IS NULL THEN 0
      ELSE ROUND(calculated.qty_per_piece * (1 + calculated.wastage_percent / 100) * calculated.rate, 2)
    END
FROM (
  SELECT line2."id",
    batch."qtyMade",
    CASE
      WHEN line2."quantityUsed" - line2."wastage" > 0 THEN
        ROUND((line2."quantityUsed" - line2."wastage") / batch."qtyMade", 4)
      ELSE ROUND(line2."quantityUsed" / batch."qtyMade", 4)
    END AS qty_per_piece,
    CASE
      WHEN line2."quantityUsed" - line2."wastage" > 0 THEN
        ROUND(line2."wastage" / (line2."quantityUsed" - line2."wastage") * 100, 2)
      ELSE 0
    END AS wastage_percent,
    rates.rate
  FROM "BatchMaterial" line2
  JOIN "ProductionBatch" batch ON batch."id" = line2."batchId"
  LEFT JOIN rates ON rates.material_id = line2."materialId"
) calculated
WHERE line."id" = calculated."id";

UPDATE "ProductionBatch" batch
SET "materialCost" = COALESCE((
      SELECT SUM(line."cost") FROM "BatchMaterial" line WHERE line."batchId" = batch."id"
    ), 0),
    "miscCost" = 0,
    "totalCost" = COALESCE((
      SELECT SUM(line."cost") FROM "BatchMaterial" line WHERE line."batchId" = batch."id"
    ), 0) + batch."labourCost",
    "costPerPiece" = ROUND((COALESCE((
      SELECT SUM(line."cost") FROM "BatchMaterial" line WHERE line."batchId" = batch."id"
    ), 0) + batch."labourCost") / batch."qtyMade", 2),
    "hasMissingRate" = true;

ALTER TABLE "BatchMaterial"
  ALTER COLUMN "qtyPerPiece" SET NOT NULL,
  ALTER COLUMN "cost" SET NOT NULL;

ALTER TABLE "ProductionBatch"
  ALTER COLUMN "materialCost" SET NOT NULL,
  ALTER COLUMN "miscCost" SET NOT NULL,
  ALTER COLUMN "totalCost" SET NOT NULL,
  ALTER COLUMN "costPerPiece" SET NOT NULL,
  ALTER COLUMN "hasMissingRate" SET NOT NULL;

ALTER TABLE "ProductMaterial"
  ADD CONSTRAINT "ProductMaterial_qtyPerPiece_range"
    CHECK ("qtyPerPiece" > 0 AND "qtyPerPiece" <= 10000),
  ADD CONSTRAINT "ProductMaterial_wastagePercent_range"
    CHECK ("wastagePercent" >= 0 AND "wastagePercent" <= 100);

ALTER TABLE "ProductMiscCost"
  ADD CONSTRAINT "ProductMiscCost_amountPerPiece_range"
    CHECK ("amountPerPiece" > 0 AND "amountPerPiece" <= 10000);

ALTER TABLE "ProductionBatch"
  ADD CONSTRAINT "ProductionBatch_materialCost_nonnegative" CHECK ("materialCost" >= 0),
  ADD CONSTRAINT "ProductionBatch_miscCost_nonnegative" CHECK ("miscCost" >= 0),
  ADD CONSTRAINT "ProductionBatch_totalCost_nonnegative" CHECK ("totalCost" >= 0),
  ADD CONSTRAINT "ProductionBatch_costPerPiece_nonnegative" CHECK ("costPerPiece" >= 0);

ALTER TABLE "BatchMaterial"
  ADD CONSTRAINT "BatchMaterial_qtyPerPiece_range"
    CHECK ("qtyPerPiece" > 0 AND "qtyPerPiece" <= 10000),
  ADD CONSTRAINT "BatchMaterial_wastagePercent_range"
    CHECK ("wastagePercent" >= 0 AND "wastagePercent" <= 100),
  ADD CONSTRAINT "BatchMaterial_unitRate_range"
    CHECK ("unitRate" IS NULL OR ("unitRate" > 0 AND "unitRate" <= 1000000)),
  ADD CONSTRAINT "BatchMaterial_cost_nonnegative" CHECK ("cost" >= 0);

ALTER TABLE "BatchMiscCost"
  ADD CONSTRAINT "BatchMiscCost_amountPerPiece_range"
    CHECK ("amountPerPiece" > 0 AND "amountPerPiece" <= 10000),
  ADD CONSTRAINT "BatchMiscCost_total_nonnegative" CHECK ("total" >= 0);

-- Existing product OPENING adjustments may predate this rule. NOT VALID keeps
-- them readable as "estimated" while enforcing the rule on every new row/update.
ALTER TABLE "StockAdjustment"
  ADD CONSTRAINT "StockAdjustment_opening_requires_rate"
    CHECK ("reason" <> 'OPENING' OR "unitRate" IS NOT NULL) NOT VALID;

CREATE FUNCTION kyb_check_recipe_quantity() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  material_unit "MaterialUnit";
BEGIN
  SELECT "unit" INTO STRICT material_unit FROM "RawMaterial" WHERE "id" = NEW."materialId";
  IF material_unit = 'PIECE' AND NEW."qtyPerPiece" <> trunc(NEW."qtyPerPiece") THEN
    RAISE EXCEPTION 'PIECE recipe quantity must be a whole number'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER "ProductMaterial_quantity_check"
  BEFORE INSERT OR UPDATE OF "materialId", "qtyPerPiece" ON "ProductMaterial"
  FOR EACH ROW EXECUTE FUNCTION kyb_check_recipe_quantity();

GRANT DELETE ON TABLE "ProductMaterial", "ProductMiscCost", "BatchMiscCost" TO kyb_app;

SELECT
  has_table_privilege('kyb_app', '"ProductMaterial"', 'DELETE') AS app_can_delete_recipe_lines,
  has_table_privilege('kyb_app', '"ProductMiscCost"', 'DELETE') AS app_can_delete_misc_lines,
  has_table_privilege('kyb_app', '"BatchMiscCost"', 'DELETE') AS app_can_delete_batch_misc_lines;
