/**
 * Zeitgrenze in ms, für einen ganzen Test und für eine einzelne Prüfung (`expect`): auf dem eigenen Rechner `ms`, im
 * Workflow das Dreifache. Der Rechner dort zeichnet ohne Grafikkarte auf wenigen Kernen und braucht für denselben Test
 * zwei- bis fünfmal so lange. Eine feste Zahl in einer Spec hebt die Vorgabe aus playwright.config.ts auf, auch nach
 * unten – deshalb auch dort `timeLimit`. Ausgenommen sind die kurzen Fristen in den Schleifen von phones.ts: Sie brechen
 * nur einen Versuch ab, danach beginnt der nächste.
 */
export const timeLimit = (ms: number): number => (process.env.CI ? 3 * ms : ms);
