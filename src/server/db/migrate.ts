import { getHandle } from "./client";

const handle = await getHandle();
await handle.migrate();
await handle.close();
console.log("Миграции применены.");
