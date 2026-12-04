import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'icetv',
    compatibilityDate: '2025-05-05',
    compatibilityFlags: ['nodejs_compat', 'enable_weak_ref'],
    entrypoint: '.open-next/worker.js',
    domains: ['ice.rushia.eu.org'],
    env: {
      NEXT_PUBLIC_STORAGE_TYPE: bindings.text('d1'),
      CACHE_PROFILE: bindings.text('small'),
      DB: bindings.d1({
        name: 'icetv-db',
        id: '9683d9b1-c03d-46f0-93ec-db503e0f42d4',
      }),
      ASSETS: bindings.assets(),
    },
  },
});
