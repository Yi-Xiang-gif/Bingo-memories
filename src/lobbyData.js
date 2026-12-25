import { supabase } from './supabaseClient.js';

export async function loadLobbyState(userId) {
  const { data: memberships, error: memErr } = await supabase
    .from('room_players')
    .select('room_id, player_order, nickname, color, is_locked, bingo_lines, rooms(*)')
    .eq('user_id', userId)
    .order('joined_at', { ascending: false });

  if (memErr) throw memErr;

  const activeMembership = (memberships ?? []).find(
    (m) => m.rooms && m.rooms.status !== 'archived' && m.rooms.status !== 'cancelled'
  );

  const { data: archives, error: archErr } = await supabase
    .from('memory_archives')
    .select('*')
    .order('archived_at', { ascending: false });

  if (archErr) throw archErr;

  const signedArchives = await Promise.all(
    (archives ?? []).map(async (arch) => {
      let coverUrl = null;
      if (arch.cover_photo_path) {
        const { data } = await supabase.storage
          .from('bingo-memories')
          .createSignedUrl(arch.cover_photo_path, 3600);
        coverUrl = data?.signedUrl ?? null;
      }
      return { ...arch, coverUrl };
    })
  );

  return {
    activeMembership: activeMembership ?? null,
    archives: signedArchives,
  };
}

export async function loadArchiveDetail(archiveId) {
  const { data: archive, error: archErr } = await supabase
    .from('memory_archives')
    .select('*')
    .eq('id', archiveId)
    .single();
  if (archErr) throw archErr;

  const { data: events, error: evErr } = await supabase
    .from('turn_events')
    .select('*')
    .eq('room_id', archive.room_id)
    .order('created_at', { ascending: true });
  if (evErr) throw evErr;

  const signedEvents = await Promise.all(
    (events ?? []).map(async (ev) => {
      let photoUrl = null;
      if (ev.photo_path) {
        const { data } = await supabase.storage
          .from('bingo-memories')
          .createSignedUrl(ev.photo_path, 3600);
        photoUrl = data?.signedUrl ?? null;
      }
      return { ...ev, photoUrl };
    })
  );

  return { archive, events: signedEvents };
}
