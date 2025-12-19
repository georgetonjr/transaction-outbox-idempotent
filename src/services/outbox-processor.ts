import type { Knex } from "knex";
import { FakeBroker } from "../infra/broker/fake-broker.js";

export async function processOutbox(db: Knex, broker: FakeBroker) {
  while (true) {
    try {
      const events = await db("outbox_events")
        .where("status", "PENDING")
        .where("next_retry_at", "<=", new Date())
        .orderBy("created_at", "asc")
        .limit(10);

      for (const event of events) {
        try {
          const payload = typeof event.payload === "string" 
            ? JSON.parse(event.payload) 
            : event.payload;

          await broker.publish({
            eventId: event.id,
            eventType: event.event_type,
            payload,
          });

          await db("outbox_events")
            .where({ id: event.id })
            .update({ status: "PUBLISHED", updated_at: db.fn.now() });

          console.log(`Published event ${event.id}`);
        } catch (error) {
          const attempts = event.attempts + 1;
          const backoff = Math.min(1000 * Math.pow(2, attempts - 1), 60000);
          const nextRetry = new Date(Date.now() + backoff);

          await db("outbox_events")
            .where({ id: event.id })
            .update({
              attempts,
              next_retry_at: nextRetry,
              updated_at: db.fn.now(),
            });

          console.log(`Event ${event.id} failed, retry in ${backoff}ms (attempt ${attempts})`);
        }
      }
    } catch (error) {
      console.error("Outbox error:", error);
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

