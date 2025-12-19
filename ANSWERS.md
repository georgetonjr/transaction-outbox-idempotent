1. **Atomicidade:** Onde no código está garantida a atomicidade entre atualizar `orders` e inserir o evento na outbox?
R= No arquivo `src/services/outbox-processor.ts` esta o trecho que garante a atomicidade e faz a inserçao na outbox
e utilizando uma transacao para executar realizar o insert, caso alguns do processos falhe todo o processo e desfeito.

2. **Publicação duplicada:** Como seu worker evita publicar o mesmo evento duas vezes? (Ou: se publicar 2x, por que isso não quebra o sistema?)
R= O worker nao evita a duplicidade, ja que utilizamos o principio de `at-least-once delivery`.

3. **Idempotência:** Como você implementou a idempotência no consumer? Qual é a chave idempotente usada?
R= Seguindo as recomendaçoes feitas nas instrucoes, adicionamos a tabela `processed_events` para salvar quando o evento ja foi processado

4. **Ordem de operações:** Em que ordem você marca o evento como "publicado" e envia ao broker? Por que escolheu essa ordem?
R= Atualizo o evento depois de publicar no broker.
Foi escolhido essa ordem porque caso o broker retorne erro ao tentar publicar o evento nao tem seu status atualizado.

5. **Cenários de falha:** Qual o comportamento do sistema quando:

   - DB confirma a transação, mas o broker falha:
      - A transação do `payOrder` é confirmada (commit)
      - O evento fica na outbox com status `PENDING`
      - O worker incrementa `attempts` e calcula `next_retry_at` com backoff exponencial
      - Na próxima iteração (quando `next_retry_at` chegar), o worker tenta novamente

   - Broker publica, mas o worker cai antes de marcar como publicado:
      - O evento permanece com status `PENDING` na outbox
      - Quando o worker reinicia, ele encontra o evento como PENDING
      - O worker tenta publicar novamente
      - O broker entrega o evento novamente (at-least-once)
      - O consumer recebe o evento duplicado, mas detecta que já foi processado (idempotência)
      - O worker marca como PUBLISHED na segunda tentativa

   - Consumer processa, mas cai antes de confirmar
      - O consumer insere em `processed_events` e cria a invoice
      - O consumer cai antes de fazer commit da transação
      - Ocorre o rollback
      - O broker entrega o evento novamente
      - O consumer processa novamente
      - Como a transação anterior foi revertida, não há registro em `processed_events`
      - O consumer processa normalmente na segunda tentativa

6. **Trade-offs:** Que simplificações você fez por ser um teste com um prazo reduzido? O que faria diferente em produção?
   Simplificacoes:
      - Broker Fake/In-Memory
      - Polling Simples
      - Worker Único
      - Backoff Fixo

   Melhorias para producao:
      - Mutex (lock-distribuido)
      - Testes automatizados
      - Utilizaria variaveis de ambiente ou uma tabela para as configuracoes de retentativa dos workers
      - Utilizaria um broker robusto como rabbit ou kafka
      - Logs estruturados
      - rotinas de conciliaçao para verificar se nao existe nenhum item pendente para ser processado
      - Utilizaria ferramentas para observabilidade e alertas