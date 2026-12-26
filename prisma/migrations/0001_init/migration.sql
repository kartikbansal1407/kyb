-- CreateEnum
CREATE TYPE "MaterialUnit" AS ENUM ('KG', 'METRE', 'PIECE');

-- CreateEnum
CREATE TYPE "GstRate" AS ENUM ('ZERO', 'FIVE', 'TWELVE', 'EIGHTEEN', 'TWENTY_EIGHT');

-- CreateEnum
CREATE TYPE "PartyType" AS ENUM ('SUPPLIER', 'CUSTOMER');

-- CreateEnum
CREATE TYPE "OpeningBalanceSide" AS ENUM ('THEY_OWE_ME', 'I_OWE_THEM');

-- CreateEnum
CREATE TYPE "PaymentDirection" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "PaymentBucket" AS ENUM ('GST', 'NON_GST');

-- CreateEnum
CREATE TYPE "StockAdjustmentReason" AS ENUM ('OPENING', 'PHYSICAL_COUNT', 'DAMAGE', 'OTHER');

-- CreateEnum
CREATE TYPE "StockMovementReason" AS ENUM ('PURCHASE', 'SALE', 'PRODUCTION_USE', 'PRODUCTION_OUTPUT', 'ADJUSTMENT', 'REVERSAL');

-- CreateEnum
CREATE TYPE "StockMovementRefType" AS ENUM ('PURCHASE', 'SALE', 'BATCH', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('LOGIN_SUCCESS', 'LOGIN_FAILURE', 'CREATE', 'UPDATE', 'DELETE', 'RESTORE', 'ARCHIVE', 'LOGOUT_ALL', 'RECOVERY_CLI');

-- CreateTable
CREATE TABLE "Settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "businessName" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "gstin" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "invoicePrefix" TEXT NOT NULL DEFAULT 'KYB',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RawMaterial" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "unit" "MaterialUnit" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RawMaterial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "sellingPrice" DECIMAL(12,2) NOT NULL,
    "pieceRate" DECIMAL(12,2) NOT NULL,
    "hsnCode" TEXT NOT NULL,
    "gstRate" "GstRate" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Party" (
    "id" UUID NOT NULL,
    "type" "PartyType" NOT NULL,
    "name" TEXT NOT NULL,
    "nameNormalized" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "gstin" TEXT,
    "address" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "openingBalanceGst" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "openingBalanceNonGst" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "openingBalanceSide" "OpeningBalanceSide" NOT NULL,
    "openingBalanceDate" DATE NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Party_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Worker" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Worker_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Purchase" (
    "id" UUID NOT NULL,
    "partyId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "supplierBillNo" TEXT,
    "isGst" BOOLEAN NOT NULL,
    "pricesIncludeGst" BOOLEAN NOT NULL,
    "roundOff" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "grandTotal" DECIMAL(16,2) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Purchase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseItem" (
    "id" UUID NOT NULL,
    "purchaseId" UUID NOT NULL,
    "materialId" UUID NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "rate" DECIMAL(12,2) NOT NULL,
    "gstRate" "GstRate" NOT NULL,
    "taxableValue" DECIMAL(16,2) NOT NULL,
    "cgst" DECIMAL(16,2) NOT NULL,
    "sgst" DECIMAL(16,2) NOT NULL,
    "igst" DECIMAL(16,2) NOT NULL,
    "lineTotal" DECIMAL(16,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PurchaseItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Sale" (
    "id" UUID NOT NULL,
    "partyId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "invoiceNo" TEXT NOT NULL,
    "financialYear" TEXT NOT NULL,
    "isGst" BOOLEAN NOT NULL,
    "pricesIncludeGst" BOOLEAN NOT NULL,
    "placeOfSupplyState" TEXT NOT NULL,
    "roundOff" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "grandTotal" DECIMAL(16,2) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Sale_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaleItem" (
    "id" UUID NOT NULL,
    "saleId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "qty" DECIMAL(12,3) NOT NULL,
    "weight" DECIMAL(12,3),
    "price" DECIMAL(12,2) NOT NULL,
    "gstRate" "GstRate" NOT NULL,
    "taxableValue" DECIMAL(16,2) NOT NULL,
    "cgst" DECIMAL(16,2) NOT NULL,
    "sgst" DECIMAL(16,2) NOT NULL,
    "igst" DECIMAL(16,2) NOT NULL,
    "lineTotal" DECIMAL(16,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SaleItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvoiceCounter" (
    "id" UUID NOT NULL,
    "financialYear" TEXT NOT NULL,
    "lastNumber" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InvoiceCounter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" UUID NOT NULL,
    "partyId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "direction" "PaymentDirection" NOT NULL,
    "bucket" "PaymentBucket" NOT NULL,
    "isRefund" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductionBatch" (
    "id" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "workerId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "qtyMade" DECIMAL(12,3) NOT NULL,
    "labourCost" DECIMAL(16,2) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductionBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BatchMaterial" (
    "id" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "materialId" UUID NOT NULL,
    "quantityUsed" DECIMAL(12,3) NOT NULL,
    "wastage" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BatchMaterial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LabourPayment" (
    "id" UUID NOT NULL,
    "workerId" UUID NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LabourPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockAdjustment" (
    "id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "materialId" UUID,
    "productId" UUID,
    "change" DECIMAL(12,3) NOT NULL,
    "unitRate" DECIMAL(12,2),
    "reason" "StockAdjustmentReason" NOT NULL,
    "note" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "materialId" UUID,
    "productId" UUID,
    "change" DECIMAL(12,3) NOT NULL,
    "reason" "StockMovementReason" NOT NULL,
    "refType" "StockMovementRefType" NOT NULL,
    "refId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthState" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "passwordHash" TEXT NOT NULL,
    "sessionVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuthState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginAttempt" (
    "id" UUID NOT NULL,
    "success" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoginAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" UUID NOT NULL,
    "action" "AuditAction" NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "before" JSONB,
    "after" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Party_type_nameNormalized_key" ON "Party"("type", "nameNormalized");

-- CreateIndex
CREATE UNIQUE INDEX "Sale_invoiceNo_key" ON "Sale"("invoiceNo");

-- CreateIndex
CREATE UNIQUE INDEX "InvoiceCounter_financialYear_key" ON "InvoiceCounter"("financialYear");

-- CreateIndex
CREATE INDEX "StockMovement_materialId_date_idx" ON "StockMovement"("materialId", "date");

-- CreateIndex
CREATE INDEX "StockMovement_productId_date_idx" ON "StockMovement"("productId", "date");

-- CreateIndex
CREATE INDEX "StockMovement_refType_refId_idx" ON "StockMovement"("refType", "refId");

-- CreateIndex
CREATE INDEX "LoginAttempt_success_createdAt_idx" ON "LoginAttempt"("success", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entity_createdAt_idx" ON "AuditLog"("entity", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "Party"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseItem" ADD CONSTRAINT "PurchaseItem_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseItem" ADD CONSTRAINT "PurchaseItem_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "RawMaterial"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "Party"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "Party"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionBatch" ADD CONSTRAINT "ProductionBatch_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionBatch" ADD CONSTRAINT "ProductionBatch_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Worker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BatchMaterial" ADD CONSTRAINT "BatchMaterial_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ProductionBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BatchMaterial" ADD CONSTRAINT "BatchMaterial_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "RawMaterial"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabourPayment" ADD CONSTRAINT "LabourPayment_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Worker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "RawMaterial"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "RawMaterial"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- KYB proposal: run after the Prisma migration creates the tables and enums.
-- No credentials are committed here. kyb setup assigns generated passwords.
--
-- PostgreSQL's CREATEDB role attribute is cluster-wide, not scoped to one
-- database. This proposal deliberately does not grant it to kyb_backup.
-- Scheduled restore checks use a separate local PostgreSQL 19 process inside
-- the backup container; it has no connection to the live database data files.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kyb_app') THEN
    CREATE ROLE kyb_app NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kyb_backup') THEN
    CREATE ROLE kyb_backup NOLOGIN;
  END IF;
END
$$;

REVOKE ALL ON DATABASE kyb FROM PUBLIC;
GRANT CONNECT ON DATABASE kyb TO kyb_app, kyb_backup;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO kyb_app, kyb_backup;

GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO kyb_app;
REVOKE DELETE ON ALL TABLES IN SCHEMA public FROM kyb_app;
GRANT DELETE ON TABLE "PurchaseItem", "SaleItem", "BatchMaterial", "LoginAttempt" TO kyb_app;
REVOKE UPDATE, DELETE ON TABLE "StockMovement", "AuditLog" FROM kyb_app;

GRANT SELECT ON ALL TABLES IN SCHEMA public TO kyb_backup;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON ALL TABLES IN SCHEMA public FROM kyb_backup;
REVOKE CREATE ON SCHEMA public FROM kyb_app, kyb_backup;

ALTER DEFAULT PRIVILEGES FOR ROLE kyb_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE ON TABLES TO kyb_app;
ALTER DEFAULT PRIVILEGES FOR ROLE kyb_owner IN SCHEMA public
  REVOKE DELETE ON TABLES FROM kyb_app;
ALTER DEFAULT PRIVILEGES FOR ROLE kyb_owner IN SCHEMA public
  GRANT SELECT ON TABLES TO kyb_backup;

-- Directly expressible domain constraints. Context-dependent unit limits are
-- validated by the triggers below as well as by strict server-side Zod schemas.
ALTER TABLE "Settings"
  ADD CONSTRAINT "Settings_singleton_id" CHECK ("id" = 1);
ALTER TABLE "AuthState"
  ADD CONSTRAINT "AuthState_singleton_id" CHECK ("id" = 1);
ALTER TABLE "Product"
  ADD CONSTRAINT "Product_sellingPrice_range" CHECK ("sellingPrice" > 0 AND "sellingPrice" <= 1000000),
  ADD CONSTRAINT "Product_pieceRate_range" CHECK ("pieceRate" > 0 AND "pieceRate" <= 10000);
ALTER TABLE "Party"
  ADD CONSTRAINT "Party_openingBalanceGst_range" CHECK ("openingBalanceGst" >= 0 AND "openingBalanceGst" <= 10000000),
  ADD CONSTRAINT "Party_openingBalanceNonGst_range" CHECK ("openingBalanceNonGst" >= 0 AND "openingBalanceNonGst" <= 10000000);
ALTER TABLE "Purchase"
  ADD CONSTRAINT "Purchase_roundOff_range" CHECK ("roundOff" BETWEEN -1.00 AND 1.00),
  ADD CONSTRAINT "Purchase_grandTotal_nonnegative" CHECK ("grandTotal" >= 0);
ALTER TABLE "PurchaseItem"
  ADD CONSTRAINT "PurchaseItem_quantity_range" CHECK ("quantity" > 0 AND "quantity" <= 1000000),
  ADD CONSTRAINT "PurchaseItem_rate_range" CHECK ("rate" > 0 AND "rate" <= 1000000),
  ADD CONSTRAINT "PurchaseItem_computed_nonnegative" CHECK (
    "taxableValue" >= 0 AND "cgst" >= 0 AND "sgst" >= 0 AND "igst" >= 0 AND "lineTotal" >= 0
  );
ALTER TABLE "Sale"
  ADD CONSTRAINT "Sale_roundOff_range" CHECK ("roundOff" BETWEEN -0.50 AND 0.50),
  ADD CONSTRAINT "Sale_grandTotal_nonnegative" CHECK ("grandTotal" >= 0);
ALTER TABLE "SaleItem"
  ADD CONSTRAINT "SaleItem_qty_range" CHECK ("qty" > 0 AND "qty" = trunc("qty") AND "qty" <= 1000000),
  ADD CONSTRAINT "SaleItem_price_range" CHECK ("price" > 0 AND "price" <= 1000000),
  ADD CONSTRAINT "SaleItem_weight_nonnegative" CHECK ("weight" IS NULL OR "weight" >= 0),
  ADD CONSTRAINT "SaleItem_computed_nonnegative" CHECK (
    "taxableValue" >= 0 AND "cgst" >= 0 AND "sgst" >= 0 AND "igst" >= 0 AND "lineTotal" >= 0
  );
ALTER TABLE "InvoiceCounter"
  ADD CONSTRAINT "InvoiceCounter_lastNumber_nonnegative" CHECK ("lastNumber" >= 0);
ALTER TABLE "Payment"
  ADD CONSTRAINT "Payment_amount_range" CHECK ("amount" > 0 AND "amount" <= 10000000);
ALTER TABLE "ProductionBatch"
  ADD CONSTRAINT "ProductionBatch_qtyMade_range" CHECK (
    "qtyMade" > 0 AND "qtyMade" = trunc("qtyMade") AND "qtyMade" <= 1000000
  ),
  ADD CONSTRAINT "ProductionBatch_labourCost_nonnegative" CHECK ("labourCost" >= 0);
ALTER TABLE "BatchMaterial"
  ADD CONSTRAINT "BatchMaterial_quantityUsed_range" CHECK (
    "quantityUsed" > 0 AND "quantityUsed" <= 1000000
  ),
  ADD CONSTRAINT "BatchMaterial_wastage_range" CHECK (
    "wastage" >= 0 AND "wastage" <= "quantityUsed"
  );
ALTER TABLE "LabourPayment"
  ADD CONSTRAINT "LabourPayment_amount_range" CHECK ("amount" > 0 AND "amount" <= 10000000),
  ADD CONSTRAINT "LabourPayment_period_order" CHECK ("periodStart" <= "periodEnd");
ALTER TABLE "StockAdjustment"
  ADD CONSTRAINT "StockAdjustment_exactly_one_target" CHECK (
    ("materialId" IS NOT NULL AND "productId" IS NULL)
    OR ("materialId" IS NULL AND "productId" IS NOT NULL)
  ),
  ADD CONSTRAINT "StockAdjustment_change_range" CHECK ("change" <> 0 AND abs("change") <= 1000000),
  ADD CONSTRAINT "StockAdjustment_unitRate_range" CHECK (
    "unitRate" IS NULL OR ("unitRate" > 0 AND "unitRate" <= 1000000)
  );
ALTER TABLE "StockMovement"
  ADD CONSTRAINT "StockMovement_exactly_one_target" CHECK (
    ("materialId" IS NOT NULL AND "productId" IS NULL)
    OR ("materialId" IS NULL AND "productId" IS NOT NULL)
  ),
  ADD CONSTRAINT "StockMovement_change_range" CHECK ("change" <> 0 AND abs("change") <= 1000000);

CREATE FUNCTION kyb_check_material_quantity() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  material_unit "MaterialUnit";
  quantity_value numeric;
BEGIN
  SELECT "unit" INTO STRICT material_unit
  FROM "RawMaterial" WHERE "id" = NEW."materialId";

  IF TG_TABLE_NAME = 'PurchaseItem' THEN
    quantity_value := NEW."quantity";
  ELSE
    quantity_value := NEW."quantityUsed";
  END IF;

  IF material_unit IN ('KG', 'METRE') THEN
    IF quantity_value > 100000 THEN
      RAISE EXCEPTION 'Raw-material quantity exceeds 100000 for %', material_unit
        USING ERRCODE = 'check_violation';
    END IF;
  ELSIF quantity_value <> trunc(quantity_value) OR quantity_value > 1000000 THEN
    RAISE EXCEPTION 'PIECE quantity must be a whole number no greater than 1000000'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER "PurchaseItem_material_quantity_check"
  BEFORE INSERT OR UPDATE OF "materialId", "quantity" ON "PurchaseItem"
  FOR EACH ROW EXECUTE FUNCTION kyb_check_material_quantity();
CREATE TRIGGER "BatchMaterial_material_quantity_check"
  BEFORE INSERT OR UPDATE OF "materialId", "quantityUsed" ON "BatchMaterial"
  FOR EACH ROW EXECUTE FUNCTION kyb_check_material_quantity();

CREATE FUNCTION kyb_check_stock_target() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  material_unit "MaterialUnit";
BEGIN
  IF NEW."materialId" IS NOT NULL THEN
    SELECT "unit" INTO STRICT material_unit
    FROM "RawMaterial" WHERE "id" = NEW."materialId";
    IF (material_unit IN ('KG', 'METRE') AND abs(NEW."change") > 100000)
      OR (material_unit = 'PIECE' AND (
        NEW."change" <> trunc(NEW."change") OR abs(NEW."change") > 1000000
      )) THEN
      RAISE EXCEPTION 'Stock change is invalid for raw-material unit %', material_unit
        USING ERRCODE = 'check_violation';
    END IF;
    IF TG_TABLE_NAME = 'StockAdjustment' THEN
      IF NEW."reason" = 'OPENING' AND NEW."unitRate" IS NULL THEN
        RAISE EXCEPTION 'Opening raw-material adjustment requires unitRate'
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  ELSIF NEW."change" <> trunc(NEW."change") THEN
    RAISE EXCEPTION 'Product stock change must be a whole number'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER "StockAdjustment_target_check"
  BEFORE INSERT OR UPDATE OF "materialId", "productId", "change", "reason", "unitRate"
  ON "StockAdjustment"
  FOR EACH ROW EXECUTE FUNCTION kyb_check_stock_target();
CREATE TRIGGER "StockMovement_target_check"
  BEFORE INSERT OR UPDATE OF "materialId", "productId", "change"
  ON "StockMovement"
  FOR EACH ROW EXECUTE FUNCTION kyb_check_stock_target();

CREATE FUNCTION kyb_prevent_material_unit_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."unit" <> OLD."unit" AND EXISTS (
    SELECT 1 FROM "StockMovement" WHERE "materialId" = OLD."id"
  ) THEN
    RAISE EXCEPTION 'Material unit cannot change after a stock movement exists'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER "RawMaterial_unit_immutable_after_movement"
  BEFORE UPDATE OF "unit" ON "RawMaterial"
  FOR EACH ROW EXECUTE FUNCTION kyb_prevent_material_unit_change();

-- Verification queries: every row must return true.
SELECT
  NOT has_table_privilege('kyb_app', '"Purchase"', 'DELETE') AS app_cannot_delete_purchase,
  NOT has_table_privilege('kyb_app', '"Sale"', 'DELETE') AS app_cannot_delete_sale,
  NOT has_table_privilege('kyb_app', '"Payment"', 'DELETE') AS app_cannot_delete_payment,
  NOT has_table_privilege('kyb_app', '"RawMaterial"', 'DELETE') AS app_cannot_delete_master,
  NOT has_table_privilege('kyb_app', '"StockMovement"', 'UPDATE') AS app_cannot_update_stock_movement,
  NOT has_table_privilege('kyb_app', '"StockMovement"', 'DELETE') AS app_cannot_delete_stock_movement,
  NOT has_table_privilege('kyb_app', '"AuditLog"', 'UPDATE') AS app_cannot_update_audit_log,
  NOT has_table_privilege('kyb_app', '"AuditLog"', 'DELETE') AS app_cannot_delete_audit_log,
  has_table_privilege('kyb_app', '"PurchaseItem"', 'DELETE') AS app_can_replace_purchase_lines,
  has_table_privilege('kyb_app', '"SaleItem"', 'DELETE') AS app_can_replace_sale_lines,
  has_table_privilege('kyb_app', '"BatchMaterial"', 'DELETE') AS app_can_replace_batch_lines,
  has_table_privilege('kyb_app', '"LoginAttempt"', 'DELETE') AS app_can_purge_login_attempts,
  NOT has_database_privilege('kyb_backup', 'kyb', 'CREATE') AS backup_cannot_create_in_live_database,
  NOT (SELECT rolcreatedb FROM pg_roles WHERE rolname = 'kyb_backup') AS backup_has_no_cluster_wide_createdb;
