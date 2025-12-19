import type { Knex } from "knex";
import { v4 as uuidv4, validate as validateUUID } from "uuid";

export interface OrderPaidPayload {
  eventId?: string;
  eventType: "OrderPaid";
  orderId: string;
  amount: number;
  occurredAt?: string;
}


export async function payOrder(
  db: Knex,
  orderId: string,
  payload: Partial<OrderPaidPayload>
) {
  if (!validateUUID(orderId)) {
    throw new Error(`Invalid order ID format: "${orderId}"`);
  }

  const eventId = payload?.eventId && validateUUID(payload.eventId) 
    ? payload.eventId 
    : uuidv4();

  await db.transaction(async (trx) => {
    const updated = await trx("orders")
      .where({ id: orderId })
      .whereNot("status", "PAID")
      .update({ status: "PAID", updated_at: trx.fn.now() });

    if (updated === 0) {
      throw new Error(`Order ${orderId} not found or already paid`);
    }

    const order = await trx("orders").where({ id: orderId }).first();
    if (!order) throw new Error(`Order ${orderId} not found`);

    const eventPayload: OrderPaidPayload = {
      eventId,
      eventType: "OrderPaid",
      orderId,
      amount: payload?.amount ?? order.amount,
      occurredAt: payload?.occurredAt || new Date().toISOString(),
    };

    await trx("outbox_events").insert({
      id: eventId,
      event_type: "OrderPaid",
      payload: JSON.stringify(eventPayload),
      status: "PENDING",
      attempts: 0,
      next_retry_at: trx.fn.now(),
      created_at: trx.fn.now(),
    });
  });
}

