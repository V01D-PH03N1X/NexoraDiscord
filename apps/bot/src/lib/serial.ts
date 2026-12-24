/** Führt Aufgaben mit demselben Schlüssel (z. B. Server-ID) nacheinander aus. */
export class SerialQueue {
  private readonly tails = new Map<string, Promise<unknown>>();

  run<T>(key: string, task: () => Promise<T>): Promise<T> {
    const result = (this.tails.get(key) ?? Promise.resolve()).then(task, task);
    this.tails.set(key, result);
    const done = () => {
      if (this.tails.get(key) === result) this.tails.delete(key);
    };
    result.then(done, done);
    return result;
  }
}
