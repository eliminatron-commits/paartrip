// NUR FÜR TESTS: der Worker mit dem Testkapitel (generated-next/, npm run content:next). Er wird nie veröffentlicht:
// Seine Konfiguration (wrangler.jsonc daneben) hat keine echte Datenbank-id, der Deploy im Workflow nimmt
// worker/wrangler.jsonc mit worker/src/index.ts und den Inhalten aus generated/.
import rulesContent from '../../../generated-next/content-rules.json';
import type { RulesContent } from '../../../shared/content-schema.ts';
import { createWorker } from '../../src/app.ts';

export default createWorker(rulesContent as unknown as RulesContent);
