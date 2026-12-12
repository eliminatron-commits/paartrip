// Baut nur die App, die der Durchlauf braucht (e2e/playthrough.spec.ts): dieselbe wie `v1` in e2e/build-versions.ts,
// ohne die vier anderen Versionen. Die Adresse des Workers steht auch in playwright.playthrough.config.ts.
import { execSync } from 'node:child_process';

execSync('npx vite build --outDir dist-e2e/v1 --emptyOutDir --logLevel warn', {
  stdio: 'inherit',
  env: { ...process.env, GITHUB_SHA: 'e2e0001', VITE_API_URL: 'http://localhost:8788' },
});
console.log('Build für den Durchlauf fertig: dist-e2e/v1');
