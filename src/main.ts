import express from "express";
import { up } from "./infra/db/migrations/init-db.js";
import { db } from "./infra/db/database.js";
import { FakeBroker } from "./infra/broker/fake-broker.js";
import { processOutbox } from "./services/outbox-processor.js";
import { handleOrderPaid } from "./services/order-consumer.js";
import { createRoutes } from "./api/routes.js";

const PORT = parseInt(process.env.PORT || "3000", 10);
const BROKER_FAILURES = parseInt(process.env.BROKER_FAILURE_COUNT || "0", 10);

async function main() {
  console.log("Running migrations...");
  await up(db);
  console.log("Migrations done");

  const broker = new FakeBroker(BROKER_FAILURES);
  broker.subscribe("OrderPaid", (message) => handleOrderPaid(db, message));
  processOutbox(db, broker);

  const app = express();
  app.use(express.json());
  app.use(createRoutes(broker));

  app.listen(PORT, () => {
    console.log(`Server on port ${PORT}`);
  });
}

main().catch((error) => {
  console.error("Fatal:", error);
  process.exit(1);
});
