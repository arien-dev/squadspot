import { isValidInviteCode, mapSquad, normalizeInviteCode, type Squad } from './domain';
import { UserFacingError } from './errors';
import { supabase } from './supabase';

type Row = Record<string, unknown>;

/** RPCs returning a composite can arrive as an object or a one-element array. */
function firstRow(value: unknown): Row | null {
  if (Array.isArray(value)) return (value[0] as Row | undefined) ?? null;
  if (value && typeof value === 'object') return value as Row;
  return null;
}

export async function createSquad(rawName: string): Promise<Squad> {
  const name = rawName.trim();
  if (name.length < 1 || name.length > 60) {
    throw new UserFacingError('Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein.');
  }

  const { data, error } = await supabase.rpc('create_squad', { p_name: name });
  if (error) throw error;
  const row = firstRow(data);
  if (!row) throw new UserFacingError('Squad konnte nicht erstellt werden.');
  return mapSquad(String(row.id ?? ''), row);
}

export async function joinSquad(rawCode: string): Promise<Squad> {
  const code = normalizeInviteCode(rawCode);
  if (!isValidInviteCode(code)) {
    throw new UserFacingError('Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9).');
  }

  const { data, error } = await supabase.rpc('join_squad', { p_code: code });
  if (error) throw error;
  const row = firstRow(data);
  if (!row) throw new UserFacingError('Kein Squad mit diesem Code gefunden.');
  return mapSquad(String(row.id ?? code), row);
}

export async function renameSquad(squadId: string, rawName: string): Promise<Squad> {
  const name = rawName.trim();
  if (name.length < 1 || name.length > 60) {
    throw new UserFacingError('Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein.');
  }
  const { data, error } = await supabase.rpc('rename_squad', { p_squad_id: squadId, p_name: name });
  if (error) throw error;
  const row = firstRow(data);
  if (!row) throw new UserFacingError('Squad konnte nicht erstellt werden.');
  return mapSquad(String(row.id ?? squadId), row);
}

export async function leaveSquad(squadId: string): Promise<void> {
  const { error } = await supabase.rpc('leave_squad', { p_squad_id: squadId });
  if (error) throw error;
}
