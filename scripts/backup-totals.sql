WITH bills AS (
  SELECT "partyId",
    SUM("grandTotal") FILTER (WHERE "isGst") AS gst,
    SUM("grandTotal") FILTER (WHERE NOT "isGst") AS non_gst
  FROM "Sale" WHERE "deletedAt" IS NULL GROUP BY "partyId"
  UNION ALL
  SELECT "partyId",
    SUM("grandTotal") FILTER (WHERE "isGst") AS gst,
    SUM("grandTotal") FILTER (WHERE NOT "isGst") AS non_gst
  FROM "Purchase" WHERE "deletedAt" IS NULL GROUP BY "partyId"
), bill_totals AS (
  SELECT "partyId", SUM(gst) AS gst, SUM(non_gst) AS non_gst
  FROM bills GROUP BY "partyId"
), payment_totals AS (
  SELECT pay."partyId",
    SUM(CASE WHEN pay."bucket" = 'GST' THEN
      CASE WHEN (pay."direction" = 'IN' AND party."type" = 'CUSTOMER')
        OR (pay."direction" = 'OUT' AND party."type" = 'SUPPLIER')
      THEN pay."amount" ELSE -pay."amount" END ELSE 0 END) AS gst,
    SUM(CASE WHEN pay."bucket" = 'NON_GST' THEN
      CASE WHEN (pay."direction" = 'IN' AND party."type" = 'CUSTOMER')
        OR (pay."direction" = 'OUT' AND party."type" = 'SUPPLIER')
      THEN pay."amount" ELSE -pay."amount" END ELSE 0 END) AS non_gst
  FROM "Payment" pay
  JOIN "Party" party ON party."id" = pay."partyId"
  WHERE pay."deletedAt" IS NULL
  GROUP BY pay."partyId"
), party_balances AS (
  SELECT party."id"::text AS party_id,
    trim_scale(
      CASE WHEN party."openingBalanceSide" = 'THEY_OWE_ME' THEN 1 ELSE -1 END * party."openingBalanceGst"
      + COALESCE(bill.gst, 0) - COALESCE(payment.gst, 0)
    )::text AS gst,
    trim_scale(
      CASE WHEN party."openingBalanceSide" = 'THEY_OWE_ME' THEN 1 ELSE -1 END * party."openingBalanceNonGst"
      + COALESCE(bill.non_gst, 0) - COALESCE(payment.non_gst, 0)
    )::text AS non_gst
  FROM "Party" party
  LEFT JOIN bill_totals bill ON bill."partyId" = party."id"
  LEFT JOIN payment_totals payment ON payment."partyId" = party."id"
), stock_balances AS (
  SELECT COALESCE("materialId", "productId")::text AS item_id, trim_scale(SUM("change"))::text AS quantity
  FROM "StockMovement" GROUP BY "materialId", "productId"
)
SELECT jsonb_build_object(
  'sales', trim_scale(COALESCE((SELECT SUM("grandTotal") FROM "Sale" WHERE "deletedAt" IS NULL), 0))::text,
  'stock', COALESCE((
    SELECT jsonb_agg(jsonb_build_object('itemId', item_id, 'quantity', quantity) ORDER BY item_id)
    FROM stock_balances
  ), '[]'::jsonb),
  'partyBalances', COALESCE((
    SELECT jsonb_agg(jsonb_build_object('partyId', party_id, 'gst', gst, 'nonGst', non_gst) ORDER BY party_id)
    FROM party_balances
  ), '[]'::jsonb)
)::text;
