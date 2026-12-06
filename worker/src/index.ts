// Einstieg des veröffentlichten Workers: der Worker aus app.ts mit den echten Inhalten aus content/.
import rulesContent from '../../generated/content-rules.json';
import type { RulesContent } from '../../shared/content-schema.ts';
import { createWorker } from './app.ts';

// Beim Bauen geprüft (scripts/build-content.ts); hier genügt die Typzuweisung.
export default createWorker(rulesContent as unknown as RulesContent);
