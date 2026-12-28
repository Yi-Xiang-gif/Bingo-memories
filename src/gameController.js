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
    onLockBoard = null,
  } = options;

  let realtimeChannel = null;
  let activeRoomId = null;
  const busyKeys = new Set();

  function cleanupRealtime() {
    if (realtimeChannel && supabase?.removeChannel) {
      supabase.removeChannel(realtimeChannel);
    }
    realtimeChannel = null;
    activeRoomId = null;
  }

  async function runGuarded(key, fn, errorFallback) {
    if (busyKeys.has(key)) return null;
    busyKeys.add(key);
    try {
      await ensureAnonymousUser();
      return await fn();
    } catch (err) {
      const msg = err?.message || err?.details || errorFallback;
      onShowStatus(msg, 'error');
      throw err;
    } finally {
      busyKeys.delete(key);
    }
  }

  async function subscribeRoom(roomId) {
    cleanupRealtime();
    if (!roomId || !supabase?.channel) return;

    activeRoomId = roomId;
    realtimeChannel = supabase
      .channel(`room-sync-${roomId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` },
        async () => {
          await onRefreshLobby(roomId);
        }
      )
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
    if (!targetRoomId) {
      onShowStatus('找不到目前房間 ID', 'error');
      return null;
    }
    return runGuarded('startGame', async () => {
      const result = await startRoomGame(targetRoomId);
      onShowStatus('對局已開始', 'ok');
      await onRefreshLobby(targetRoomId);
      return result;
    }, '開始對局失敗');
  }

  async function handleLockBoard(roomId) {
    const targetRoomId = roomId || getState().currentRoomId;
    if (!targetRoomId) {
      onShowStatus('找不到目前房間 ID', 'error');
      return null;
    }
    return runGuarded('lockBoard', async () => {
      if (typeof onLockBoard === 'function') {
        const res = await onLockBoard(targetRoomId);
        await onRefreshLobby(targetRoomId);
        return res;
      }
      const { data: authData } = await supabase.auth.getUser();
      const userId = authData?.user?.id;
      if (!userId) throw new Error('尚未取得登入身分');

      const { error } = await supabase
        .from('room_players')
        .update({ is_locked: true })
        .eq('room_id', targetRoomId)
        .eq('user_id', userId);
      if (error) throw error;

      onShowStatus('已鎖定你的格子', 'ok');
      await onRefreshLobby(targetRoomId);
      return { locked: true };
    }, '鎖定格子失敗');
  }

  async function handlePlayCell(roomId, cellIndex, payload = {}) {
    return runGuarded('playCell', async () => {
      const result = await playActionCell({
        roomId,
        cellIndex,
        photoPath: payload.photoPath ?? null,
        caption: payload.caption ?? null,
      });
      await onRefreshLobby(roomId);
      return result;
    }, '出格失敗');
  }

  async function handleRespondCell(roomId, eventId, responsePayload = {}) {
    return runGuarded('respondCell', async () => {
      const result = await respondTurnCell(roomId, eventId, responsePayload);
      await onRefreshLobby(roomId);
      return result;
    }, '回應失敗');
  }

  async function handleEndTurn(roomId) {
    const targetRoomId = roomId || getState().currentRoomId;
    if (!targetRoomId) return null;
    return runGuarded('endTurn', async () => {
      const result = await endTurnAndAdvance(targetRoomId);
      await onRefreshLobby(targetRoomId);
      return result;
    }, '結束回合失敗');
  }

  async function handleArchiveRoom(roomId, payload = {}) {
    const targetRoomId = roomId || getState().currentRoomId;
    if (!targetRoomId) {
      onShowStatus('找不到目前房間 ID', 'error');
      return null;
    }

    const memoryNote =
      payload.memoryNote ??
      dom.memoryNoteInput?.value?.trim() ??
      null;
    const coverPhotoPath =
      payload.coverPhotoPath ??
      getState().coverPhotoPath ??
      null;

    return runGuarded('archiveRoom', async () => {
      const result = await archiveRoomMemory({
        roomId: targetRoomId,
        coverPhotoPath,
        memoryNote,
      });
      if (!result || result.error) {
        throw new Error(result?.error?.message || '封存未回傳成功結果');
      }

      cleanupRealtime();
      setState({ currentRoomId: null });
      onShowStatus('回憶已封存', 'ok');
      await onRefreshLobby();
      const archiveId = result?.archive_id || result?.id;
      if (archiveId) {
        await onOpenArchive(archiveId);
      }
      return result;
    }, '封存回憶失敗');
  }

  function bindEvents() {
    dom.lockBoardBtn?.addEventListener('click', async () => {
      try {
        await handleLockBoard(getState().currentRoomId);
      } catch {
        // 錯誤已由 runGuarded 顯示
      }
    });

    dom.startGameBtn?.addEventListener('click', async () => {
      try {
        await handleStartGame(getState().currentRoomId);
      } catch {
        // 錯誤已由 runGuarded 顯示
      }
    });

    dom.endTurnBtn?.addEventListener('click', async () => {
      try {
        await handleEndTurn(getState().currentRoomId);
      } catch {
        // 錯誤已由 runGuarded 顯示
      }
    });

    dom.archiveRoomBtn?.addEventListener('click', async () => {
      try {
        await handleArchiveRoom(getState().currentRoomId);
      } catch {
        // 錯誤已由 runGuarded 顯示
      }
    });
  }

  bindEvents();

  return {
    subscribeRoom,
    cleanupRealtime,
    handleLockBoard,
    handleStartGame,
    handlePlayCell,
    handleRespondCell,
    handleEndTurn,
    handleArchiveRoom,
  };
}
