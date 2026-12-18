import { broadcastLocal } from "./events";
import postgres from "postgres";
import {
  transition,
  visible,
  Problem,
  type Item,
  type User,
  type Action,
} from "./workflow";
const local = globalThis as typeof globalThis & {
  requests?: Map<string, Item>;
  sqlClient?: ReturnType<typeof postgres>;
};
const memory = (local.requests ??= new Map<string, Item>());
const sql = process.env.DATABASE_URL
  ? (local.sqlClient ??= postgres(process.env.DATABASE_URL, {
      prepare: false,
      max: 3,
    }))
  : null;
export async function list(user: User) {
  const all: Item[] = sql
    ? (await sql`select payload from flow_requests`).map((r) => r.payload)
    : Array.from(memory.values());
  return all
    .filter((r) => visible(user, r))
    .sort((a, b) => b.updated.localeCompare(a.updated));
}
function audience(item: Item) {
  return item.history.some((event) => event.status === "Submitted")
    ? "all"
    : "Creator";
}
export async function insert(item: Item) {
  if (sql)
    await sql.begin(async (tx) => {
      await tx`insert into flow_requests(id,payload) values (${item.id},${JSON.stringify(item)}::text::jsonb)`;
      await tx`select pg_notify('folio_requests',${audience(item)})`;
    });
  else {
    memory.set(item.id, item);
    broadcastLocal(audience(item));
  }
  return item;
}
export async function change(user: User, id: string, action: Action) {
  function apply(item?: Item) {
    if (!item) throw new Problem(404, "NOT_FOUND", "Request not found.");
    return transition(user, item, action);
  }
  if (!sql) {
    const item = apply(memory.get(id));
    memory.set(id, item);
    broadcastLocal(audience(item));
    return item;
  }
  return sql.begin(async (tx) => {
    const [row] =
      await tx`select payload from flow_requests where id=${id} for update`;
    const item = apply(row?.payload);
    await tx`update flow_requests set payload=${JSON.stringify(item)}::text::jsonb where id=${id}`;
    await tx`select pg_notify('folio_requests',${audience(item)})`;
    return item;
  });
}
