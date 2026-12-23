import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/main.ts', 'src/stripe-setup.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  sourcemap: true,
  clean: true,
  // Workspace-Pakete werden mitgebündelt, externe Abhängigkeiten bleiben in node_modules.
  noExternal: [/^@nexora\//],
});
