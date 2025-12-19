## 1. Como Subir o Ambiente

### Pré-requisitos

- Node.js 18+
- pnpm
- Docker e Docker Compose

### Passo 1: Subir o PostgreSQL

```bash
docker-compose up -d
```

Isso iniciará um container PostgreSQL na porta `5432`.

### Passo 2: Instalar Dependências

```bash
pnpm install
```

### Passo 3: Executar a Aplicação

```bash
pnpm start
```

Ou em modo desenvolvimento (com hot reload):

```bash
pnpm dev
```

A aplicação estará disponível em `http://localhost:3000`.

## 2. Como Executar o Fluxo Completo: `pay → outbox → consumer`

### 1. Criar um Pedido

**Usando script (recomendado):**

```bash
pnpm create-order
```

Isso criará um pedido aleatório e mostrará o comando para pagá-lo.

**Ou via SQL:**

```bash
docker exec -it transaction-outbox-db psql -U postgres -d transaction_outbox
```

```sql
INSERT INTO orders (id, amount, status, created_at, updated_at)
VALUES ('550e8400-e29b-41d4-a716-446655440000', 15990, 'PENDING', NOW(), NOW());
```

### 2. Pagar o Pedido

**Com payload mínimo:**

```bash
curl -X POST http://localhost:3000/orders/550e8400-e29b-41d4-a716-446655440000/pay \
  -H "Content-Type: application/json" \
  -d '{
    "eventId": "550e8400-e29b-41d4-a716-446655440001",
    "eventType": "OrderPaid",
    "orderId": "550e8400-e29b-41d4-a716-446655440000",
    "amount": 15990,
    "occurredAt": "2025-01-15T10:30:00Z"
  }'
```

### 3. O que Acontece

1. ✅ Status do pedido muda para `PAID`
2. ✅ Evento `OrderPaid` é criado na tabela `outbox_events` (mesma transação)
3. ✅ Worker detecta o evento pendente
4. ✅ Worker publica no broker
5. ✅ Consumer processa e cria invoice (idempotente)

### 4. Verificar Resultados

**Ver eventos na outbox:**

```sql
SELECT id, event_type, status, attempts, created_at 
FROM outbox_events 
ORDER BY created_at DESC;
```

**Ver invoices criadas:**

```sql
SELECT * FROM invoices;
```

**Ver eventos processados:**

```sql
SELECT * FROM processed_events;
```

## 3. Como Simular Falhas no Broker e Comprovar que o Retry Funciona

### Simular Falhas no Pagamento

Ao pagar um pedido, você pode passar a flag `failures` no corpo da requisição:

```bash
curl -X POST http://localhost:3000/orders/550e8400-e29b-41d4-a716-446655440000/pay \
  -H "Content-Type: application/json" \
  -d '{
    "eventId": "550e8400-e29b-41d4-a716-446655440001",
    "eventType": "OrderPaid",
    "orderId": "550e8400-e29b-41d4-a716-446655440000",
    "amount": 15990,
    "occurredAt": "2025-01-15T10:30:00Z",
    "failures": 2
  }'
```

Isso fará com que as próximas 2 tentativas de publicação falhem antes de sucesso.

### Fluxo de Teste Completo

1. **Criar um pedido:**

```bash
pnpm create-order
```

2. **Pagar com simulação de 2 falhas:**

```bash
curl -X POST http://localhost:3000/orders/<order-id>/pay \
  -H "Content-Type: application/json" \
  -d '{
    "eventId": "550e8400-e29b-41d4-a716-446655440001",
    "eventType": "OrderPaid",
    "orderId": "<order-id>",
    "amount": 15990,
    "occurredAt": "2025-01-15T10:30:00Z",
    "failures": 2
  }'
```

3. **Observar logs no console do servidor:**

Você verá no console:

```
Event <id> failed, retry in 1000ms (attempt 1)
Event <id> failed, retry in 2000ms (attempt 2)
Published event <id>
Invoice created for order <order-id>
```

4. **Verificar retries na outbox:**

```sql
SELECT id, event_type, status, attempts, next_retry_at, created_at 
FROM outbox_events 
ORDER BY created_at DESC 
LIMIT 5;
```

Você verá que:
- O campo `attempts` mostra quantas tentativas foram feitas antes do sucesso
- O campo `status` muda para `PUBLISHED` após o sucesso
- A invoice foi criada apenas uma vez (idempotência)

5. **Comprovar que o retry funcionou:**

- O campo `attempts` deve ser igual ao número de falhas configuradas (2)
- O campo `status` deve ser `PUBLISHED` após o sucesso
- A invoice deve ter sido criada apenas uma vez (idempotência)
