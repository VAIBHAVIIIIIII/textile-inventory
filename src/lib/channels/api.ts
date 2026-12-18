// Marketplace API sync. This is scaffolding: it is wired into the app (Sync now button,
// /api/cron/sync, `npm run sync`) but has not been run against live seller accounts yet,
// because no credentials exist. Each connector stays switched off until its env vars are set.
//
// Amazon: Selling Partner API Orders v0, Login with Amazon refresh-token grant.
//   Needs a private developer registration in Seller Central (done by the seller account owner).
// Flipkart: Marketplace Seller APIs with a self-access app (Seller Dashboard > Manage Profile >
//   Developer Access). Client-credentials token; shipments search for recent orders.
// Meesho: no public API, so it only has report import.

import { prisma } from "../db";
import { normalizeStatus } from "./parse";
import { upsertOrders, type NormalizedOrder } from "./importer";

export interface ChannelConnector {
  code: "AMAZON" | "FLIPKART";
  configured(): boolean;
  missing(): string[];
  fetchOrders(since: Date): Promise<NormalizedOrder[]>;
}

const need = (keys: string[]) => keys.filter((k) => !process.env[k]);

export const amazon: ChannelConnector = {
  code: "AMAZON",
  missing: () => need(["AMAZON_SP_CLIENT_ID", "AMAZON_SP_CLIENT_SECRET", "AMAZON_SP_REFRESH_TOKEN"]),
  configured() { return this.missing().length === 0; },
  async fetchOrders(since) {
    const tokenRes = await fetch("https://api.amazon.com/auth/o2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: process.env.AMAZON_SP_REFRESH_TOKEN!,
        client_id: process.env.AMAZON_SP_CLIENT_ID!,
        client_secret: process.env.AMAZON_SP_CLIENT_SECRET!,
      }),
    });
    if (!tokenRes.ok) throw new Error(`Amazon sign-in failed (${tokenRes.status})`);
    const { access_token } = (await tokenRes.json()) as { access_token: string };
    const region = process.env.AMAZON_SP_REGION || "eu"; // India is served from the EU endpoint
    const base = `https://sellingpartnerapi-${region}.amazon.com`;
    const headers = { "x-amz-access-token": access_token, accept: "application/json" };
    const marketplace = process.env.AMAZON_SP_MARKETPLACE_ID || "A21TJRUUN4KGV";

    const out: NormalizedOrder[] = [];
    let nextToken: string | undefined;
    do {
      const qs = new URLSearchParams({ MarketplaceIds: marketplace, LastUpdatedAfter: since.toISOString() });
      if (nextToken) qs.set("NextToken", nextToken);
      const res = await fetch(`${base}/orders/v0/orders?${qs}`, { headers });
      if (!res.ok) throw new Error(`Amazon orders request failed (${res.status})`);
      const body = (await res.json()) as {
        payload: { Orders: AmazonOrder[]; NextToken?: string };
      };
      for (const o of body.payload.Orders) {
        if (o.FulfillmentChannel === "AFN") continue; // FBA orders ship from Amazon's stock, not the shop's racks
        const itemsRes = await fetch(`${base}/orders/v0/orders/${o.AmazonOrderId}/orderItems`, { headers });
        if (!itemsRes.ok) throw new Error(`Amazon order items request failed (${itemsRes.status})`);
        const items = ((await itemsRes.json()) as { payload: { OrderItems: AmazonItem[] } }).payload.OrderItems;
        out.push({
          platformOrderId: o.AmazonOrderId,
          orderedAt: new Date(o.PurchaseDate),
          status: normalizeStatus(o.OrderStatus),
          rawStatus: o.OrderStatus,
          buyerCity: o.ShippingAddress?.City,
          buyerState: o.ShippingAddress?.StateOrRegion,
          lines: items.map((it) => ({
            lineKey: it.OrderItemId, sku: it.SellerSKU, title: it.Title,
            qty: it.QuantityOrdered, price: it.ItemPrice?.Amount ?? 0,
          })),
          raw: { order: o, items },
        });
      }
      nextToken = body.payload.NextToken;
    } while (nextToken);
    return out;
  },
};

type AmazonOrder = {
  AmazonOrderId: string; PurchaseDate: string; OrderStatus: string; FulfillmentChannel?: string;
  ShippingAddress?: { City?: string; StateOrRegion?: string };
};
type AmazonItem = { OrderItemId: string; SellerSKU: string; Title?: string; QuantityOrdered: number; ItemPrice?: { Amount: string } };

export const flipkart: ChannelConnector = {
  code: "FLIPKART",
  missing: () => need(["FLIPKART_APP_ID", "FLIPKART_APP_SECRET"]),
  configured() { return this.missing().length === 0; },
  async fetchOrders(since) {
    const basic = Buffer.from(`${process.env.FLIPKART_APP_ID}:${process.env.FLIPKART_APP_SECRET}`).toString("base64");
    const tokenRes = await fetch(
      "https://api.flipkart.net/oauth-service/oauth/token?grant_type=client_credentials&scope=Seller_Api",
      { headers: { Authorization: `Basic ${basic}` } },
    );
    if (!tokenRes.ok) throw new Error(`Flipkart sign-in failed (${tokenRes.status})`);
    const { access_token } = (await tokenRes.json()) as { access_token: string };
    const headers = { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" };

    const out = new Map<string, NormalizedOrder>();
    for (const type of ["preDispatch", "postDispatch", "cancelled"] as const) {
      let url: string | null = "https://api.flipkart.net/sellers/v3/shipments/filter/";
      let body: string | undefined = JSON.stringify({
        filter: { type, orderDate: { from: since.toISOString(), to: new Date().toISOString() } },
      });
      while (url) {
        const res: Response = await fetch(url, { method: body ? "POST" : "GET", headers, body });
        if (!res.ok) throw new Error(`Flipkart shipments request failed (${res.status})`);
        const page = (await res.json()) as { shipments: FlipkartShipment[]; hasMore?: boolean; nextPageUrl?: string };
        for (const s of page.shipments ?? []) {
          for (const it of s.orderItems ?? []) {
            const o = out.get(it.orderId) ?? {
              platformOrderId: it.orderId, orderedAt: new Date(it.orderDate), status: normalizeStatus(it.status),
              rawStatus: it.status, buyerCity: s.deliveryAddress?.city, buyerState: s.deliveryAddress?.state, lines: [], raw: [],
            };
            o.lines.push({
              lineKey: it.orderItemId, sku: it.sku, title: it.title, qty: it.quantity,
              price: it.priceComponents?.totalPrice ?? it.priceComponents?.sellingPrice ?? 0,
            });
            (o.raw as unknown[]).push(it);
            out.set(it.orderId, o);
          }
        }
        url = page.hasMore && page.nextPageUrl ? `https://api.flipkart.net/sellers${page.nextPageUrl}` : null;
        body = undefined;
      }
    }
    return [...out.values()];
  },
};

type FlipkartShipment = {
  deliveryAddress?: { city?: string; state?: string };
  orderItems?: { orderItemId: string; orderId: string; orderDate: string; status: string; sku: string; title?: string;
    quantity: number; priceComponents?: { totalPrice?: number; sellingPrice?: number } }[];
};

export const connectors: Record<string, ChannelConnector> = { AMAZON: amazon, FLIPKART: flipkart };

export function connectorStatus(code: string) {
  const c = connectors[code];
  if (!c) return { available: false, configured: false, missing: [] as string[] };
  return { available: true, configured: c.configured(), missing: c.missing() };
}

/** Pull new and updated orders for every configured API channel. */
export async function syncAllChannels(opts: { userId?: number | null; codes?: string[] } = {}) {
  const channels = await prisma.channel.findMany({ where: { code: { in: opts.codes ?? Object.keys(connectors) } } });
  const results: { channel: string; ok: boolean; message: string }[] = [];
  for (const ch of channels) {
    const c = connectors[ch.code];
    if (!c || !c.configured()) {
      results.push({ channel: ch.name, ok: false, message: `Not set up: add ${c?.missing().join(", ")} to .env` });
      continue;
    }
    try {
      const since = ch.lastSyncedAt ? new Date(ch.lastSyncedAt.getTime() - 60 * 60 * 1000) : new Date(Date.now() - 7 * 864e5);
      const orders = await c.fetchOrders(since);
      const res = await upsertOrders(ch.id, orders, { source: "api", userId: opts.userId });
      await prisma.channel.update({ where: { id: ch.id }, data: { lastSyncedAt: new Date(), connection: "API" } });
      results.push({ channel: ch.name, ok: true, message: `${res.created} new, ${res.updated} updated, ${res.unmapped.size} unmapped SKUs` });
    } catch (e) {
      results.push({ channel: ch.name, ok: false, message: (e as Error).message });
    }
  }
  return results;
}
