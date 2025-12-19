import { v4 as uuidv4 } from "uuid";
import knex from "knex";

const DB_HOST = process.env.DB_HOST || "localhost";
const DB_PORT = parseInt(process.env.DB_PORT || "5432", 10);
const DB_USER = process.env.DB_USER || "postgres";
const DB_PASSWORD = process.env.DB_PASSWORD || "postgres";
const DB_DATABASE = process.env.DB_DATABASE || "transaction_outbox";

const db = knex({
  client: "postgresql",
  connection: {
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_DATABASE,
  },
});

async function createOrder() {
  const orderId = uuidv4();
  const amount = Math.floor(Math.random() * 100000) + 1000;

  await db("orders").insert({
    id: orderId,
    amount,
    status: "PENDING",
    created_at: db.fn.now(),
    updated_at: db.fn.now(),
  });

  console.log(`Order created: ${orderId} (amount: ${amount})`);
  console.log(`\nTo pay: curl -X POST http://localhost:3000/orders/${orderId}/pay`);
  
  await db.destroy();
}

createOrder().catch((error) => {
  console.error("Error creating order:", error);
  process.exit(1);
});
