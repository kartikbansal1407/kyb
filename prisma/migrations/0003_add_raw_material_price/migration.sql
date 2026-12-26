-- Add an optional default price (per unit) to raw materials so costing can
-- fetch a material price automatically even without purchases or opening stock.

ALTER TABLE "RawMaterial" ADD COLUMN "price" DECIMAL(12, 2);
