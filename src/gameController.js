import { supabase, ensureAnonymousUser } from './supabaseClient.js';
import {
  startRoomGame,
  playActionCell,
  respondTurnCell,
  endTurnAndAdvance,
  archiveRoomMemory,
} from './bingoRpc.js';

export function createGameController(options = {}) {
  const {
    dom = {},
    getState = () => ({}),
    setState = () => {},
    onRefreshLobby = async () => {},
    onShowStatus = () => {},
    onOpenArchive = async () => {},
  } = options;

  let realtimeChannel = null;
  let activeRoomId = null;

  function cleanupRealtime() {
    if (realtimeChannel && supabase?.removeChannel) {
      supabase.removeChannel(realtimeChannel);
    }
    realtimeChannel = null;
    activeRoomId = null;
  }

  async function subscribeRoom(roomId) {
    cleanupRealtime();
    if (!roomId || !supabase?.channel) return;

    activeRoomId = roomId;
    realtimeChannel = supabase
      .channel(`room-sync-${roomId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'turn_events', filter: `room_id=eq.${roomId}` },
        async () => {
          await onRefreshLobby(roomId);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'room_players', filter: `room_id=eq.${roomId}` },
        async () => {
          await onRefreshLobby(roomId);
        }
      )
      .subscribe();
  }

  async function handleStartGame(roomId) {
    const targetRoomId = roomId || getState().currentRoomId;
    if (!targetRoomId) return;
    await ensureAnonymousUser();
    const result = await startRoomGame(targetRoomId);
    onShowStatus('對局已開始', 'ok');
    await onRefreshLobby(targetRoomId);
    return result;
  }

    async function handlePlayCell(roomId, cellIndex, payload = {}) {
    await ensureAnonymousUser();
    const result = await playActionCell({
      roomId,
      cellIndex,
      photoPath: payload.photoPath,
      caption: payload.caption,
    });
    await onRefreshLobby(roomId);
    return result;
  }

  async function handleRespondCell(roomId, eventId, responsePayload = {}) {
    await ensureAnonymousUser();
    const result = await respondTurnCell(roomId, eventId, responsePayload);
    await onRefreshLobby(roomId);
    return result;
  }

  async function handleEndTurn(roomId) {
    await ensureAnonymousUser();
    const result = await endTurnAndAdvance(roomId);
    await onRefreshLobby(roomId);
    return result;
  }

  async function handleArchiveRoom(roomId) {
    await ensureAnonymousUser();
    const result = await archiveRoomMemory(roomId);
    cleanupRealtime();
    setState({ currentRoomId: null });
    onShowStatus('回憶已封存', 'ok');
    await onRefreshLobby();
    if (result?.archive_id) {
      await onOpenArchive(result.archive_id);
    }
    return result;
  }

  function bindEvents() {
    dom.startGameBtn?.addEventListener('click', async () => {
      try {
        await handleStartGame(getState().currentRoomId);
      } catch (err) {
        onShowStatus(err?.message || '開始對局失敗', 'error');
      }
    });

    dom.endTurnBtn?.addEventListener('click', async () => {
      try {
        await handleEndTurn(getState().currentRoomId);
      } catch (err) {
        onShowStatus(err?.message || '結束回合失敗', 'error');
      }
    });

    dom.archiveRoomBtn?.addEventListener('click', async () => {
      try {
        await handleArchiveRoom(getState().currentRoomId);
      } catch (err) {
        onShowStatus(err?.message || '封存回憶失敗', 'error');
      }
    });
  }

  bindEvents();

  return {
    subscribeRoom,
    cleanupRealtime,
    handleStartGame,
    handlePlayCell,
    handleRespondCell,
    handleEndTurn,
    handleArchiveRoom,
  };
}
