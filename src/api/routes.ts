import { Router } from "express";
import { db } from "../infra/db/database.js";
import { FakeBroker } from "../infra/broker/fake-broker.js";
import { payOrder } from "../services/pay-order.js";

export function createRoutes(broker: FakeBroker) {
  const router = Router();

  router.post("/orders/:id/pay", async (req, res) => {
    try {
      if (req.body.failures !== undefined) {
        const count = parseInt(req.body.failures || "0", 10);
        broker.setFailures(count);
      }

      const orderId = req.params.id;
      
      const payload = req.body.eventId || req.body.amount || req.body.occurredAt
        ? {
            eventId: req.body.eventId,
            eventType: req.body.eventType || "OrderPaid",
            orderId,
            amount: req.body.amount,
            occurredAt: req.body.occurredAt,
          }
        : undefined;

      await payOrder(db, orderId, payload!);
      res.json({ message: "Order paid" });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  router.get("/health", (req, res) => {
    res.json({ status: "ok" });
  });

  return router;
}

