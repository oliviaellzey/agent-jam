import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const demo = env.VITE_DEMO_MODE === 'true';
  // Demo mode bundles the company sheet into the JavaScript. That's fine on a
  // laptop, but must never ship: the real site serves data only after sign-in.
  if (command === 'build' && demo) throw new Error('Refusing to build with VITE_DEMO_MODE=true: it would publish company data.');
  return {
    plugins: [react(), tailwindcss()],
    define: { __DEMO__: JSON.stringify(demo) },
    server: { port: 5173 },
  };
});
