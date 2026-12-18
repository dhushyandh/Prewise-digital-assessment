import { session } from "../../../lib/session";
import { subscribe } from "../../../lib/events";

export const runtime = "nodejs";
export const maxDuration = 60;
export async function GET(request: Request) {
  const user = await session();
  if (!user) return new Response(null, { status: 401 });
  const encoder = new TextEncoder();
  let stop = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let done = false;
      let unsubscribe: (() => void) | undefined;
      const write = (data: string) => {
        if (!done) controller.enqueue(encoder.encode(data + "\n\n"));
      };
      const heartbeat = setInterval(() => write(": keepalive"), 15000);
      const deadline = setTimeout(() => stop(), 52000);
      stop = () => {
        if (done) return;
        done = true;
        clearInterval(heartbeat);
        clearTimeout(deadline);
        request.signal.removeEventListener("abort", stop);
        unsubscribe?.();
        try {
          controller.close();
        } catch {
          /* Already disconnected. */
        }
      };
      request.signal.addEventListener("abort", stop, { once: true });
      if (request.signal.aborted) {
        stop();
        return;
      }
      write("retry: 1000");
      // Only invalidate the view. The regular authenticated API filters all data.
      void subscribe(user.role, () => write("data: sync"), stop)
        .then((off) => {
          if (done) off();
          else unsubscribe = off;
        })
        .catch(stop);
    },
    cancel() {
      stop();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
