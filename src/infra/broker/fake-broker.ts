export type BrokerMessage = {
  eventId: string;
  eventType: string;
  payload: unknown;
};

type Handler = (message: BrokerMessage) => Promise<void>;

export class FakeBroker {
  private handlers = new Map<string, Handler[]>();
  private failures = 0;
  private currentFailures = 0;

  constructor(initialFailures: number = 0) {
    this.failures = initialFailures;
    this.currentFailures = initialFailures;
  }

  setFailures(count: number): void {
    this.failures = count;
    this.currentFailures = count;
  }

  async publish(message: BrokerMessage): Promise<void> {
    if (this.currentFailures > 0) {
      this.currentFailures--;
      throw new Error(`Broker failure (${this.failures - this.currentFailures}/${this.failures})`);
    }

    const handlers = this.handlers.get(message.eventType) || [];
    for (const handler of handlers) {
      handler(message).catch((err) => {
        console.error(`Handler error:`, err);
      });
    }
  }

  subscribe(eventType: string, handler: Handler): void {
    if (!this.handlers.has(eventType)) {
      this.handlers.set(eventType, []);
    }
    this.handlers.get(eventType)!.push(handler);
  }
}

