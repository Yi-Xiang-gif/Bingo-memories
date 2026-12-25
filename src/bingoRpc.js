import { supabase } from './supabaseClient.js';

export async function startRoomGame(roomId) {
  const { data, error } = await supabase.rpc('start_room_game', {
    p_room_id: roomId,
  });
  if (error) throw error;
  return data;
}

export async function playActionCell({ roomId, cellIndex, photoPath, caption }) {
  const { data, error } = await supabase.rpc('play_action_cell', {
    p_room_id: roomId,
    p_cell_index: cellIndex,
    p_photo_path: photoPath,
    p_caption: caption ?? null,
  });
  if (error) throw error;
  return data;
}

export async function respondTurnCell({ roomId, cellIndex, photoPath, caption }) {
  const { data, error } = await supabase.rpc('respond_turn_cell', {
    p_room_id: roomId,
    p_cell_index: cellIndex,
    p_photo_path: photoPath,
    p_caption: caption ?? null,
  });
  if (error) throw error;
  return data;
}

export async function endTurnAndAdvance(roomId) {
  const { data, error } = await supabase.rpc('end_turn_and_advance', {
    p_room_id: roomId,
  });
  if (error) throw error;
  return data;
}

export async function archiveRoomMemory({ roomId, coverPhotoPath, memoryNote }) {
  const { data, error } = await supabase.rpc('archive_room_memory', {
    p_room_id: roomId,
    p_cover_photo_path: coverPhotoPath,
    p_memory_note: memoryNote ?? null,
  });
  if (error) throw error;
  return data;
}
