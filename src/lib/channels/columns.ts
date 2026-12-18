// Column names seen in each marketplace's downloadable reports. Report layouts change
// from time to time, so the import screen always shows the detected mapping and lets
// the user pick a different column for any field before importing.

export type ImportKindKey = "ORDERS" | "RETURNS";

export type FieldDef = { key: string; label: string; required?: boolean; aliases: string[] };

export const ORDER_FIELDS: FieldDef[] = [
  { key: "orderId", label: "Order ID", required: true, aliases: [
    "amazon-order-id", "order-id", "order id", "orderid", "order_id", "sub order no", "suborder number", "sub order number", "suborder no",
  ] },
  { key: "orderItemId", label: "Order item ID", aliases: ["order-item-id", "order item id", "order_item_id", "orderitemid"] },
  { key: "orderDate", label: "Order date", required: true, aliases: [
    "purchase-date", "order date", "ordered on", "order_date", "order-date", "orderdate", "created on",
  ] },
  { key: "sku", label: "SKU", required: true, aliases: ["sku", "seller sku", "seller_sku", "merchant sku", "sku id", "supplier sku"] },
  { key: "title", label: "Product name", aliases: ["product-name", "product name", "product", "product_title", "product title", "title"] },
  { key: "qty", label: "Quantity", aliases: ["quantity-purchased", "quantity", "qty", "quantity_ordered"] },
  { key: "price", label: "Price (line total)", aliases: [
    "item-price", "invoice amount", "selling price", "final selling price", "price", "supplier discounted price (incl gst and commision)",
    "supplier discounted price", "supplier listed price (incl. gst + commission)", "supplier listed price", "total", "amount",
  ] },
  { key: "status", label: "Status", aliases: [
    "order-status", "item-status", "order state", "order_item_status", "order status", "status", "reason for credit entry",
  ] },
  { key: "city", label: "Buyer city", aliases: ["ship-city", "city", "customer city", "shipping city"] },
  { key: "state", label: "Buyer state", aliases: ["ship-state", "state", "customer state", "shipping state"] },
];

export const RETURN_FIELDS: FieldDef[] = [
  { key: "orderId", label: "Order ID", required: true, aliases: [
    "order id", "order-id", "order_id", "amazon-order-id", "sub order no", "suborder number", "sub order number", "suborder no",
  ] },
  { key: "orderItemId", label: "Order item ID", aliases: ["order item id", "order_item_id", "order-item-id"] },
  { key: "sku", label: "SKU", aliases: ["sku", "merchant sku", "seller sku", "seller_sku", "supplier sku"] },
  { key: "returnId", label: "Return ID", aliases: [
    "return id", "return_id", "amazon rma id", "rma id", "return-id", "awb number", "awb", "license-plate-number",
  ] },
  { key: "qty", label: "Quantity", aliases: ["return quantity", "quantity", "qty"] },
  { key: "reason", label: "Reason", aliases: ["return reason", "reason", "return_reason", "detailed-disposition", "return sub reason"] },
  { key: "returnType", label: "Return type", aliases: ["return type", "return_type", "type", "return status", "return request status"] },
  { key: "returnDate", label: "Return date", aliases: [
    "return request date", "return date", "return-date", "return requested date", "return_created_on", "return created date", "created on",
  ] },
  { key: "refund", label: "Refund amount", aliases: ["refunded amount", "refund amount", "refund", "refund_amount"] },
];

export function fieldsFor(kind: ImportKindKey) {
  return kind === "ORDERS" ? ORDER_FIELDS : RETURN_FIELDS;
}

export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Pick a column for every field by matching header names against the aliases. */
export function suggestMapping(headers: string[], kind: ImportKindKey): Record<string, string> {
  const byNorm = new Map(headers.map((h) => [norm(h), h]));
  const used = new Set<string>();
  const mapping: Record<string, string> = {};
  for (const f of fieldsFor(kind)) {
    for (const alias of f.aliases) {
      const h = byNorm.get(norm(alias));
      if (h && !used.has(h)) {
        mapping[f.key] = h;
        used.add(h);
        break;
      }
    }
  }
  return mapping;
}

export function missingRequired(mapping: Record<string, string>, kind: ImportKindKey) {
  return fieldsFor(kind).filter((f) => f.required && !mapping[f.key]).map((f) => f.label);
}
