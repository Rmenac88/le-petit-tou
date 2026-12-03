/**
 * Partage un seul calcul asynchrone entre tous les appelants, même simultanés.
 * Au démarrage, une dizaine de parties de l'appli demandent l'identifiant d'appareil EN MÊME TEMPS : sans ce partage,
 * chacune lisait le coffre du téléphone de son côté et, au tout premier lancement, chacune pouvait créer un identifiant
 * différent. Un échec n'est pas retenu : l'appel suivant réessaie. `set` remplace la valeur (restauration de profil).
 */
export function onceAsync<T>(load: () => Promise<T>) {
  let pending: Promise<T> | null = null;
  return {
    get(): Promise<T> {
      if (!pending) {
        pending = load().catch((e) => {
          pending = null;
          throw e;
        });
      }
      return pending;
    },
    set(value: T): void {
      pending = Promise.resolve(value);
    },
  };
}
