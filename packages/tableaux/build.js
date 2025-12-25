import * as esbuild from 'esbuild';

const shared = {
  entryPoints: ['src/index.ts'],
  bundle: true,
  sourcemap: true,
  external: ['@ceclauson/logic-core', '@ceclauson/ascii-tree'],
};

// ESM build
await esbuild.build({
  ...shared,
  format: 'esm',
  outfile: 'dist/index.js',
});

// CJS build
await esbuild.build({
  ...shared,
  format: 'cjs',
  outfile: 'dist/index.cjs',
});

console.log('Build complete');
