const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

const supabasePackages = {
  group: ['@supabase/*'],
  message: 'Only src/api/supabase may talk to Supabase. Use the client from "@/api".',
};
const apiInternals = {
  group: ['@/api/supabase', '@/api/supabase/*', '@/api/demo', '@/api/demo/*'],
  message: 'Screens go through "@/api", never through one implementation.',
};

module.exports = defineConfig([
  expoConfig,
  {
    ignores: [
      'dist/*',
      '.expo/*',
      '.tmp/*',
      'supabase/.temp/*',
      'src/api/supabase/database.types.ts',
    ],
  },
  {
    rules: {
      'no-restricted-imports': ['error', { patterns: [supabasePackages] }],
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
  {
    files: ['src/app/**', 'src/features/**', 'src/components/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [supabasePackages, apiInternals] }],
    },
  },
  {
    files: ['src/api/supabase/**', 'supabase/tests/**', 'scripts/**', 'e2e/**'],
    rules: { 'no-restricted-imports': 'off', 'no-console': 'off' },
  },
]);
