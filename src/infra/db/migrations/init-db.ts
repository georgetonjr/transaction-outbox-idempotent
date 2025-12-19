import type { Knex } from "knex";

export async function up(knex: Knex): Promise<void> {
  if (!(await knex.schema.hasTable("orders"))) {
    await knex.schema.createTable("orders", (table: Knex.TableBuilder) => {
      table.uuid("id").primary();
      table.integer("amount").notNullable();
      table.string("status").defaultTo("PENDING");
      table.timestamps(true, true);
    });
  }

  if (!(await knex.schema.hasTable("outbox_events"))) {
    await knex.schema.createTable("outbox_events", (table) => {
      table.uuid("id").primary();
      table.string("event_type").notNullable();
      table.jsonb("payload").notNullable();
      table.string("status").defaultTo("PENDING");
      table.integer("attempts").defaultTo(0);
      table.timestamp("next_retry_at").defaultTo(knex.fn.now());
      table.timestamp("created_at").defaultTo(knex.fn.now());
      table.timestamp("updated_at").defaultTo(knex.fn.now());
    });
  } else {
    // Adiciona updated_at se a tabela já existe mas não tem a coluna
    const columnExists = await knex.raw(`
      SELECT 1 FROM information_schema.columns 
      WHERE table_name = 'outbox_events' AND column_name = 'updated_at'
    `);
    if (!columnExists.rows.length) {
      await knex.schema.table("outbox_events", (table) => {
        table.timestamp("updated_at").defaultTo(knex.fn.now());
      });
    }
  }

  const indexExists = await knex.raw(`
    SELECT 1 FROM pg_indexes 
    WHERE indexname = 'outbox_events_status_next_retry_at_index'
  `);
  
  if (!indexExists.rows.length) {
    await knex.schema.table("outbox_events", (table) => {
      table.index(["status", "next_retry_at"]);
    });
  }

  if (!(await knex.schema.hasTable("processed_events"))) {
    await knex.schema.createTable("processed_events", (table) => {
      table.uuid("event_id").primary();
      table.timestamp("processed_at").defaultTo(knex.fn.now());
    });
  }

  if (!(await knex.schema.hasTable("invoices"))) {
    await knex.schema.createTable("invoices", (table) => {
      table.uuid("id").primary().defaultTo(knex.raw("gen_random_uuid()"));
      table.uuid("order_id").notNullable();
      table.integer("amount").notNullable();
      table.uuid("event_id").unique().notNullable();
      table.timestamp("created_at").defaultTo(knex.fn.now());
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists("invoices");
  await knex.schema.dropTableIfExists("processed_events");
  await knex.schema.dropTableIfExists("outbox_events");
  await knex.schema.dropTableIfExists("orders");
}