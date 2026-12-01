import { LastPayloadInspection } from '../../shared/types';

class PayloadTracker {
  private history: LastPayloadInspection[] = [];
  private maxHistory = 10;

  record(payload: Omit<LastPayloadInspection, 'timestamp'>) {
    const item: LastPayloadInspection = {
      ...payload,
      timestamp: Date.now(),
    };
    this.history.unshift(item);
    if (this.history.length > this.maxHistory) {
      this.history.pop();
    }
  }

  getLast(): LastPayloadInspection | null {
    return this.history[0] || null;
  }

  getAll(): LastPayloadInspection[] {
    return [...this.history];
  }

  clear() {
    this.history = [];
  }
}

export const payloadTracker = new PayloadTracker();
