import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["{packages,services,migrations,eval,scripts,test}/**/*.test.ts"],
  },
});
