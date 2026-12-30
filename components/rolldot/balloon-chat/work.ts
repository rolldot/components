/** Work that can be put down after every `yield` and taken up again later. */
export type Work<T> = Generator<undefined, T, undefined>;

/** Does all of it now. A render has nothing else to do. */
export const atOnce = <T>(work: Work<T>): T => {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
};

/** How long the page may be kept from answering, in milliseconds. */
const PIECE = 12;

/** Does it in small pieces, so that the page around the preview keeps moving. Returns a way to give up. */
export const inPieces = <T>(
  work: Work<T>,
  done: (value: T) => void,
  failed: (error: unknown) => void,
) => {
  const { port1: next, port2: ask } = new MessageChannel();
  next.onmessage = () => {
    const till = performance.now() + PIECE;
    try {
      while (performance.now() < till) {
        const step = work.next();
        if (!step.done) continue;
        next.close();
        return done(step.value);
      }
      ask.postMessage(null);
    } catch (error) {
      next.close();
      failed(error);
    }
  };
  ask.postMessage(null);
  return () => next.close();
};
