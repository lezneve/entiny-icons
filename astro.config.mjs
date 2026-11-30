import { defineConfig } from "astro/config";
import { packFiles } from "./src/server/pack-files.js";

export default defineConfig({
  server: { host: "127.0.0.1", port: 3000 },
  integrations: [packFiles(new URL(".", import.meta.url))],
});
