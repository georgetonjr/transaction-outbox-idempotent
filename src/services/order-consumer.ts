import type { Knex } from "knex";
import { v4 as uuidv4 } from "uuid";
import type { BrokerMessage } from "../infra/broker/fake-broker.js";

export async function handleOrderPaid(db: Knex, message: BrokerMessage) {
  const payload = message.payload as {
    eventId: string;
    orderId: string;
    amount: number;
  };

  await db.transaction(async (trx) => {
    const processed = await trx("processed_events")
      .where({ event_id: message.eventId })
      .first();

    if (processed) {
      console.log(`Event ${message.eventId} already processed`);
      return;
    }

    try {
      await trx("processed_events").insert({
        event_id: message.eventId,
        processed_at: trx.fn.now(),
      });
    } catch (error: any) {
      if (error.code === "23505") {
        console.log(`Event ${message.eventId} already processed`);
        return;
      }
      throw error;
    }

    await trx("invoices").insert({
      id: uuidv4(),
      order_id: payload.orderId,
      amount: payload.amount,
      event_id: message.eventId,
      created_at: trx.fn.now(),
    });

    console.log(`Invoice created for order ${payload.orderId}`);
  });
}

