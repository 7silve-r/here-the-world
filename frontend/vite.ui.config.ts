import { defineConfig, mergeConfig } from "vite";
import baseConfig from "./vite.config";

// Only the browser regression suite loads the in-browser test fixtures.
export default defineConfig((env) =>
  mergeConfig(baseConfig(env), {
    plugins: [
      {
        name: "ui-test-entry",
        transformIndexHtml: {
          order: "pre",
          handler(html: string) {
            return html.replace(
              /src="\/src\/main\.tsx(?:\?[^"]*)?"/,
              'src="/tests/mocks/main.ts"',
            );
          },
        },
      },
    ],
  }),
);
