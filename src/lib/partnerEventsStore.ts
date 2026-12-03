import { supabase } from './supabase';
import { AgendaError, toAgendaError, validateEventDraft } from './agendaErrors.ts';
import type { PartnerEventRow } from './agendaOccurrences.ts';
import { sharedFetch } from './sharedFetch';

export { AgendaError };

/**
 * Accès aux dates de l'agenda des partenaires.
 * - Lecture publique : directement sur la table (lignes actives uniquement, RLS).
 * - Admin : uniquement via les fonctions admin_* qui vérifient le code côté serveur.
 * Le code admin n'est jamais stocké ni journalisé ici : il est passé en argument.
 */

type SaveInput = Pick<PartnerEventRow, 'spot_id' | 'title' | 'start_date' | 'start_time'> &
  Partial<PartnerEventRow>;

function requireClient() {
  if (!supabase) throw toAgendaError(null);
  return supabase;
}

function requireCode(code: string) {
  if (!code || !code.trim()) throw new AgendaError('forbidden', 'Code admin refusé : reconnecte-toi.');
}

/** Dates actives encore à venir : ponctuelles dans le futur, ou séries pas encore terminées. */
async function fetchPublicPartnerEventsNow(todayIso: string): Promise<PartnerEventRow[]> {
  try {
    const { data, error } = await requireClient()
      .from('partner_events')
      .select('*')
      .or(`repeat_weekly_until.gte.${todayIso},start_date.gte.${todayIso}`)
      .order('start_date', { ascending: true });
    if (error) throw toAgendaError(error);
    return (data ?? []) as PartnerEventRow[];
  } catch (err) {
    throw err instanceof AgendaError ? err : toAgendaError(err);
  }
}

// Même agenda demandé par l'accueil et l'onglet Agenda : une seule requête, réutilisée 2 minutes. L'onglet s'ouvre
// donc avec les dates déjà connues, sans roue de chargement (voir sharedFetch.ts).
const publicEvents = sharedFetch(fetchPublicPartnerEventsNow, 2 * 60_000);

export function fetchPublicPartnerEvents(todayIso: string, options: { refresh?: boolean } = {}): Promise<PartnerEventRow[]> {
  return publicEvents.get(todayIso, options);
}

/** Dernières dates connues pour ce jour (même anciennes), ou undefined : affichage immédiat avant mise à jour. */
export function peekPublicPartnerEvents(todayIso: string): PartnerEventRow[] | undefined {
  return publicEvents.peek(todayIso);
}

export async function adminListPartnerEvents(code: string): Promise<PartnerEventRow[]> {
  requireCode(code);
  try {
    const { data, error } = await requireClient().rpc('admin_list_partner_events', { p_code: code });
    if (error) throw toAgendaError(error);
    return (data ?? []) as PartnerEventRow[];
  } catch (err) {
    throw err instanceof AgendaError ? err : toAgendaError(err);
  }
}

export async function adminSavePartnerEvent(code: string, event: SaveInput): Promise<PartnerEventRow> {
  requireCode(code);
  const problem = validateEventDraft(event);
  if (problem) throw new AgendaError('invalid', problem);
  try {
    const { data, error } = await requireClient().rpc('admin_save_partner_event', {
      p_code: code,
      p_event: event,
    });
    if (error) throw toAgendaError(error);
    // Code refusé : le serveur répond null (sans exception, pour que l'échec soit journalisé)
    if (!data || !(data as PartnerEventRow).id) {
      throw new AgendaError('forbidden', 'Code admin refusé ou trop de tentatives : réessaie dans quelques minutes.');
    }
    publicEvents.clear();
    return data as PartnerEventRow;
  } catch (err) {
    throw err instanceof AgendaError ? err : toAgendaError(err);
  }
}

/** Renvoie le nombre de lignes supprimées (0 = rien trouvé). */
export async function adminDeletePartnerEvent(code: string, id: string): Promise<number> {
  requireCode(code);
  try {
    const { data, error } = await requireClient().rpc('admin_delete_partner_event', {
      p_code: code,
      p_id: id,
    });
    if (error) throw toAgendaError(error);
    if (data === -1) {
      throw new AgendaError('forbidden', 'Code admin refusé ou trop de tentatives : réessaie dans quelques minutes.');
    }
    publicEvents.clear();
    return typeof data === 'number' ? data : 0;
  } catch (err) {
    throw err instanceof AgendaError ? err : toAgendaError(err);
  }
}
