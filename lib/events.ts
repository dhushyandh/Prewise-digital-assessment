import postgres from "postgres";
import type { Role } from "./workflow";

// LISTEN needs a session-affine connection. Keep normal reads and writes pooled.
function listenerUrl() {
  if (process.env.DIRECT_DATABASE_URL) return process.env.DIRECT_DATABASE_URL;
  const url = new URL(process.env.DATABASE_URL!);
  if (url.hostname.endsWith(".neon.tech"))
    url.hostname = url.hostname.replace("-pooler.", ".");
  return url.toString();
}
type Listener = (audience: string) => void;
const state = globalThis as typeof globalThis & {
  folioSignals?: Set<Listener>;
  folioListener?: ReturnType<typeof postgres>;
};
const signals = (state.folioSignals ??= new Set<Listener>());
export function broadcastLocal(audience: string) {
  for (const send of signals) send(audience);
}

export async function subscribe(
  role: Role,
  signal: () => void,
  failed: () => void,
) {
  const receive = (audience: string) => {
    if (audience === "all" || audience === role) signal();
  };
  if (!process.env.DATABASE_URL) {
    signals.add(receive);
    signal();
    return () => {
      signals.delete(receive);
    };
  }
  const client = (state.folioListener ??= postgres(listenerUrl(), {
    max: 1,
    prepare: false,
    connect_timeout: 7,
    idle_timeout: 10,
  }));
  const sub = await client.listen("folio_requests", receive, signal, failed);
  return () => {
    void sub.unlisten().catch(() => {});
  };
}
