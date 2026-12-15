import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/shard.ts', 'src/deploy-commands.ts', 'src/doctor.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  sourcemap: true,
  clean: true,
  noExternal: [/^@nexora\//],
});
