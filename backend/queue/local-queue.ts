type QueueTask<T> = () => Promise<T>;

export class LocalQueue {
  private active = false;
  private readonly tasks: Array<() => Promise<void>> = [];

  enqueue<T>(task: QueueTask<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.tasks.push(async () => {
        try {
          resolve(await task());
        } catch (error) {
          reject(error);
        }
      });
      void this.drain();
    });
  }

  private async drain() {
    if (this.active) {
      return;
    }

    this.active = true;
    try {
      while (this.tasks.length > 0) {
        const task = this.tasks.shift();
        if (task) {
          await task();
        }
      }
    } finally {
      this.active = false;
    }
  }
}

export const workflowQueue = new LocalQueue();
