/**
 * Mémoire partagée d'un chargement réseau, par clé (ex. la date du jour pour l'agenda).
 * - Deux écrans qui demandent la même chose en même temps partagent UNE requête.
 * - Une réponse récente (moins de `maxAgeMs`) est rendue sans réseau.
 * - `peek` donne la dernière réponse connue, même ancienne : l'écran l'affiche tout de suite, sans roue de chargement,
 *   pendant qu'une version fraîche est demandée en arrière-plan.
 * - Un échec ne remplace pas la dernière réponse connue.
 * Logique pure (horloge injectée), testée avec node:test.
 */
type Entry<T> = { value?: T; at: number; inflight?: Promise<T> };

export function sharedFetch<T>(fetcher: (key: string) => Promise<T>, maxAgeMs: number, now: () => number = Date.now) {
  const entries = new Map<string, Entry<T>>();
  return {
    /** Oublie toutes les réponses (ex. après une modification par l'admin). */
    clear(): void {
      entries.clear();
    },
    peek(key: string): T | undefined {
      return entries.get(key)?.value;
    },
    get(key: string, options: { refresh?: boolean } = {}): Promise<T> {
      const e = entries.get(key) ?? { at: 0 };
      entries.set(key, e);
      if (e.inflight) return e.inflight;
      if (!options.refresh && e.value !== undefined && now() - e.at < maxAgeMs) return Promise.resolve(e.value);
      const p = fetcher(key).then(
        (value) => {
          e.value = value;
          e.at = now();
          e.inflight = undefined;
          return value;
        },
        (err) => {
          e.inflight = undefined;
          throw err;
        }
      );
      e.inflight = p;
      return p;
    },
  };
}
