/**
 * Warteschlange für die eigene KI: Ein CPU-Server schafft nur eine Antwort gleichzeitig.
 * Pro Prozess (Bot bzw. Web) – Ollama selbst reiht parallele Anfragen zusätzlich ein.
 */
let tail: Promise<unknown> = Promise.resolve();
let pending = 0;

/** Anzahl Anfragen, die gerade laufen oder warten. */
export function queueSize() {
  return pending;
}

/** Reiht fn ein. ahead = wie viele Anfragen vorher noch dran sind (0 = sofort). */
export function enqueue<T>(fn: () => Promise<T>): { ahead: number; result: Promise<T> } {
  const ahead = pending;
  pending++;
  const result = tail.then(fn, fn).finally(() => { pending--; });
  tail = result.catch(() => undefined);
  return { ahead, result };
}
