import path from "node:path";
import { defineConfig } from "vitest/config";

// Lets tests import components that use the app's "@/..." paths (the same alias as tsconfig.json).
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname) } },
});
