import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ComponentProps } from "react";
import Dashboard from "./dashboard";

export default async function Page() {
  const input = await readFile(
    join(process.cwd(), ".atlas-build", "dashboard.json"),
    "utf8",
  );
  const props: ComponentProps<typeof Dashboard> = JSON.parse(input);
  return <Dashboard {...props} />;
}
