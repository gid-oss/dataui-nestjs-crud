import { resolve } from 'path';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';
import { BaseSequencer, type TestSpecification } from 'vitest/node';

const pkg = (name: string) => resolve(import.meta.dirname, 'packages', name, 'src');

// The specs share one database and some of them change it, so the files always
// run in the same order: by path.
class AlphabeticalSequencer extends BaseSequencer {
  async sort(files: TestSpecification[]) {
    return [...files].sort((a, b) => a.moduleId.localeCompare(b.moduleId));
  }
}

export default defineConfig({
  // esbuild and oxc are replaced by SWC, which reads `experimentalDecorators`,
  // `emitDecoratorMetadata` and `useDefineForClassFields` from tsconfig.json.
  plugins: [swc.vite({ tsconfigFile: './tsconfig.json' })],
  resolve: {
    alias: [
      {
        find: /^@dataui\/(crud|crud-typeorm|crud-request|crud-util)$/,
        replacement: pkg('$1'),
      },
      {
        find: /^@dataui\/(crud|crud-typeorm|crud-request|crud-util)\/(.*)$/,
        replacement: `${pkg('$1')}/$2`,
      },
    ],
  },
  test: {
    globals: true,
    include: ['packages/**/*.spec.ts'],
    setupFiles: ['./vitest.setup.ts'],
    // SWC reads tsconfig.json on its own, so a tsconfig change would not invalidate
    // the on-disk cache of transformed modules
    fsModuleCache: false,
    fileParallelism: false,
    sequence: { sequencer: AlphabeticalSequencer },
    coverage: {
      provider: 'istanbul',
      reporter: ['json', 'lcov', 'text-summary'],
      reportsDirectory: 'coverage',
      // No `include`: it would make Vitest instrument the files no spec loads (type-only
      // files), which bypasses the SWC plugin and fails on TypeScript syntax.
      exclude: ['integration/**', 'packages/*/test/**', '**/index.ts', 'vitest.setup.ts'],
      thresholds: {
        branches: 97,
        functions: 97,
        lines: 98,
        statements: 98,
      },
    },
  },
});
