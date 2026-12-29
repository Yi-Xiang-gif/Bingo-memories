import { supabase, ensureAnonymousUser } from './supabaseClient.js';
import { loadLobbyState, loadArchiveDetail } from './lobbyData.js';
import { createSettingsController, getSavedProfile } from './settingsView.js';
import { createGameController } from './gameController.js';

const dom = {
  lobbyModalView: document.getElementById('lobbyModalView'),
  backFromLobbyBtn: document.getElementById('backFromLobbyBtn'),
  lobbyView: document.getElementById('homeView') || document.getElementById('lobbyView'),
  roomView: document.getElementById('gameView') || document.getElementById('roomView'),
  archiveView: document.getElementById('archiveDetailView') || document.getElementById('archiveView'),
  settingsView: document.getElementById('settingsView'),

  openSettingsBtn: document.getElementById('openSettingsBtn'),
  openCreateRoomBtn: document.getElementById('createRoomNavBtn') || document.getElementById('openCreateRoomBtn'),
  openJoinRoomBtn: document.getElementById('primaryLobbyBtn') || document.getElementById('openJoinRoomBtn'),
  resumeRoomBtn: document.getElementById('resumeRoomBtn'),
  backFromSetupBtn: document.getElementById('backFromSetupBtn'),
  backFromRoomBtn: document.getElementById('backFromGameBtn') || document.getElementById('backFromRoomBtn'),
  backFromArchiveBtn: document.getElementById('backFromArchiveBtn'),
  backFromSettingsBtn: document.getElementById('closeSettingsBtn') || document.getElementById('backFromSettingsBtn'),

  createRoomForm: document.getElementById('createRoomForm'),
  roomTitleInput: document.getElementById('roomTitleInput'),
  gridSizeSelect: document.getElementById('gridSizeSelect'),
  winTargetSelect: document.getElementById('targetLinesSelect') || document.getElementById('winTargetSelect'),

  joinRoomForm: document.getElementById('joinRoomForm'),
  joinCodeInput: document.getElementById('joinRoomCodeInput') || document.getElementById('joinCodeInput'),

  lobbyStatus: document.getElementById('lobbyStatus') || document.getElementById('activeRoomHint'),
  activeRoomHint: document.getElementById('activeRoomHint'),
  memoryShelf: document.getElementById('memoryShelf'),

  roomTitle: document.getElementById('gameRoomTitle') || document.getElementById('roomTitle'),
  roomMeta: document.getElementById('setupRoomMeta') || document.getElementById('roomMeta'),
  turnBanner: document.getElementById('statusBanner') || document.getElementById('turnBanner'),
  roomStatus: document.getElementById('setupStatus') || document.getElementById('roomStatus'),
  setupSection: document.getElementById('setupView') || document.getElementById('setupSection'),
  setupGrid: document.getElementById('setupGrid'),
  lockBoardBtn: document.getElementById('lockBoardBtn'),
  setupStartGameBtn: document.getElementById('setupStartGameBtn'),
  playSection: document.getElementById('playSection') || document.getElementById('boardSection'),
  boardGrid: document.getElementById('boardGrid'),
  photoInput: document.getElementById('photoInput'),
  captionInput: document.getElementById('captionInput'),
  playActionBtn: document.getElementById('playActionBtn'),
  respondTurnBtn: document.getElementById('respondTurnBtn'),
  startGameBtn: document.getElementById('startGameBtn'),
  endTurnBtn: document.getElementById('endTurnBtn'),
  eventFeed: document.getElementById('eventFeed'),
  archiveSection: document.getElementById('archiveSection'),
  memoryNoteInput: document.getElementById('memoryNoteInput'),
  archiveBtn: document.getElementById('archiveSubmitBtn') || document.getElementById('archiveBtn'),
  archiveRoomBtn: document.getElementById('archiveSubmitBtn') || document.getElementById('archiveBtn'),

  archiveTitle: document.getElementById('archiveDetailTitle') || document.getElementById('archiveTitle'),
  archiveMeta: document.getElementById('archiveMeta'),
  archiveHero: document.getElementById('archiveHero'),
  archiveNote: document.getElementById('archiveNote'),
  archiveGallery: document.getElementById('archiveDetailBody') || document.getElementById('archiveGallery'),

  nicknameInput: document.getElementById('nicknameInput'),
  colorInput: document.getElementById('colorInput'),
  saveProfileBtn: document.getElementById('saveProfileBtn'),
  profileStatus: document.getElementById('profileStatus'),
  authBadge: document.getElementById('authBadge'),
  authDesc: document.getElementById('authDesc'),
  bindEmailForm: document.getElementById('bindEmailForm'),
  bindEmailInput: document.getElementById('bindEmailInput'),
  bindEmailBtn: document.getElementById('bindEmailBtn'),
  resendVerifyBtn: document.getElementById('resendVerifyBtn'),
  authStatus: document.getElementById('authStatus'),
  dangerZoneSection: document.getElementById('dangerZoneSection'),
  activeRoomDangerText: document.getElementById('activeRoomDangerText'),
  abandonRoomBtn: document.getElementById('abandonRoomBtn'),
  dangerStatus: document.getElementById('dangerStatus'),
};

let currentUser = null;
let activeMembership = null;
let gameController = null;
let settingsController = null;
let isCreatingRoom = false;

function setElementVisible(el, visible) {
  if (!el) return;
  el.hidden = !visible;
  el.classList.toggle('hidden', !visible);
  el.style.display = visible ? '' : 'none';
}

function showView(viewName) {
  const isSetupRoom = viewName === 'room' && (activeMembership?.rooms?.status || 'setup') === 'setup';
  const isPlayingRoom = viewName === 'room' && !isSetupRoom;

  setElementVisible(dom.lobbyView, viewName === 'lobby');
  setElementVisible(dom.lobbyModalView, viewName === 'lobbyModal');
  setElementVisible(dom.setupSection, isSetupRoom);
  setElementVisible(dom.roomView, isPlayingRoom);
  setElementVisible(dom.archiveView, viewName === 'archive');
  setElementVisible(dom.settingsView, viewName === 'settings');
}

function setLobbyStatus(msg, type = '') {
  const el = dom.lobbyStatus || dom.activeRoomHint;
  if (!el) return;
  el.textContent = msg;
  el.dataset.type = type;
  el.hidden = !msg;
}

function syncRoomSections(room) {
  const status = room?.status || 'setup';
  const isSetup = status === 'setup' || status === 'blind_setup';
  const isPlaying = status === 'playing' || status === 'active' || status === 'in_progress';
  const isArchived = status === 'finished' || status === 'archived';

  const roomVisible = dom.roomView && !dom.roomView.hidden;
  const setupVisible = dom.setupSection && !dom.setupSection.hidden;

  if (roomVisible || setupVisible) {
    setElementVisible(dom.setupSection, isSetup);
    setElementVisible(dom.roomView, !isSetup);
    setElementVisible(dom.playSection, isPlaying);
    setElementVisible(dom.archiveSection, isArchived);
  }
}

function syncLobbyButtons() {
  const hasActiveRoom = Boolean(activeMembership?.room_id);

  if (dom.openJoinRoomBtn) {
    dom.openJoinRoomBtn.textContent = hasActiveRoom ? '返回房間' : '加入遊戲';
  }
  if (dom.openCreateRoomBtn) {
    dom.openCreateRoomBtn.hidden = hasActiveRoom;
  }
  if (dom.resumeRoomBtn) {
    dom.resumeRoomBtn.hidden = !hasActiveRoom;
    if (hasActiveRoom && activeMembership?.rooms) {
      dom.resumeRoomBtn.textContent = `回到對局：${activeMembership.rooms.title}`;
    }
  }
}

function renderRoomHeader(membership) {
  const room = membership?.rooms;
  if (!room) return;
  if (dom.roomTitle) dom.roomTitle.textContent = room.title || '未命名對局';
  if (dom.roomMeta) {
    dom.roomMeta.textContent = `房號：${room.room_code}｜棋盤：${room.grid_size}x${room.grid_size}｜目標連線：${room.target_lines}｜狀態：${room.status}`;
  }
}

async function renderGameBoard(room) {
  if (!room?.id || !dom.boardGrid) return;

  if (dom.turnBanner) {
    dom.turnBanner.textContent =
      room.status === 'playing'
        ? `對局進行中｜目前回合：${room.current_turn_user_id || '等待中'}`
        : `房間狀態：${room.status || '未知'}`;
  }

  let cells = [];
  if (currentUser?.id) {
    const { data: player } = await supabase
      .from('room_players')
      .select('id')
      .eq('room_id', room.id)
      .eq('user_id', currentUser.id)
      .maybeSingle();

    if (player?.id) {
      const { data: rows } = await supabase
        .from('board_cells')
        .select('row_idx, col_idx, raw_text, is_completed')
        .eq('room_id', room.id)
        .eq('player_id', player.id)
        .order('row_idx', { ascending: true })
        .order('col_idx', { ascending: true });
      cells = rows || [];
    }
  }

  const size = Math.max(2, Math.min(6, Number(room.grid_size) || 3));
  dom.boardGrid.style.setProperty('--grid-size', String(size));
  dom.boardGrid.innerHTML = '';

  const cellMap = new Map(cells.map((c) => [`${c.row_idx}:${c.col_idx}`, c]));
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const cell = cellMap.get(`${r}:${c}`);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `bingo-cell${cell?.is_completed ? ' is-done' : ''}`;
      btn.textContent = cell?.raw_text || `格 ${r + 1}-${c + 1}`;
      btn.addEventListener('click', () => {
        const index = r * size + c;
        gameController?.handlePlayCell?.(room.id, index, {
          caption: dom.captionInput?.value?.trim() || null,
        });
      });
      dom.boardGrid.appendChild(btn);
    }
  }

  const isPlaying = room.status === 'playing' || room.status === 'active' || room.status === 'in_progress';
  const isFinished = room.status === 'finished' || room.status === 'archived';
  if (dom.startGameBtn) dom.startGameBtn.hidden = isPlaying || isFinished;
  if (dom.endTurnBtn) dom.endTurnBtn.hidden = !isPlaying;
  if (dom.archiveSection) setElementVisible(dom.archiveSection, isFinished);
}

function renderSetupGrid(gridSize = 3, cells = [], isLocked = false) {
  const gridEl = dom.setupGrid;
  if (!gridEl) return;

  const size = Math.max(2, Math.min(6, Number(gridSize) || 3));
  gridEl.dataset.gridSize = String(size);

  const cellMap = new Map(
    (cells || []).map((c) => [`${c.row_idx}:${c.col_idx}`, c.raw_text || ''])
  );

  gridEl.innerHTML = '';
  gridEl.style.display = 'grid';
  gridEl.style.gridTemplateColumns = `repeat(${size}, minmax(0, 1fr))`;
  gridEl.style.gap = '8px';

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'setup-cell-input';
      input.dataset.row = String(r);
      input.dataset.col = String(c);
      input.placeholder = `格 ${r + 1}-${c + 1}`;
      input.value = cellMap.get(`${r}:${c}`) || '';
      input.disabled = Boolean(isLocked);
      gridEl.appendChild(input);
    }
  }
}

function collectSetupCells({ roomId, playerId }) {
  const inputs = Array.from(dom.setupGrid?.querySelectorAll('input[data-row][data-col]') || []);
  const gridSize = Number(dom.setupGrid?.dataset.gridSize || activeMembership?.rooms?.grid_size || 3);
  const expectedCount = gridSize * gridSize;

  const rows = [];
  for (const input of inputs) {
    const rawText = input.value.trim();
    if (!rawText) continue;
    rows.push({
      room_id: roomId,
      player_id: playerId,
      row_idx: Number(input.dataset.row),
      col_idx: Number(input.dataset.col),
      raw_text: rawText,
      normalized_text: rawText.toLowerCase(),
    });
  }

  if (rows.length < expectedCount) {
    throw new Error(`請先填滿全部 ${expectedCount} 格再鎖定（目前 ${rows.length}/${expectedCount}）`);
  }
  return rows;
}

async function syncSetupBoard(room) {
  if (!room?.id || !dom.setupGrid) return;

  let myPlayer = null;
  let cells = [];

  if (currentUser?.id) {
    const { data: player } = await supabase
      .from('room_players')
      .select('id, is_locked')
      .eq('room_id', room.id)
      .eq('user_id', currentUser.id)
      .maybeSingle();
    myPlayer = player || null;

    if (myPlayer?.id) {
      const { data: cellRows } = await supabase
        .from('board_cells')
        .select('row_idx, col_idx, raw_text')
        .eq('room_id', room.id)
        .eq('player_id', myPlayer.id);
      cells = cellRows || [];
    }
  }

  const locked = Boolean(myPlayer?.is_locked);
  renderSetupGrid(room.grid_size, cells, locked);

  if (dom.lockBoardBtn) {
    dom.lockBoardBtn.disabled = locked;
    dom.lockBoardBtn.textContent = locked ? '已鎖定格子' : '鎖定我的格子';
  }
  if (dom.setupStartGameBtn) {
    dom.setupStartGameBtn.hidden = !locked;
    dom.setupStartGameBtn.disabled = !locked;
  }
  if (dom.roomStatus) {
    dom.roomStatus.textContent = locked ? '已鎖定棋盤，可按「隨機抽籤並開局」' : '請填滿所有盲填格子再鎖定';
    dom.roomStatus.hidden = false;
  }
}

function renderShelf(archives) {
  if (!dom.memoryShelf) return;
  dom.memoryShelf.innerHTML = '';

  if (!archives?.length) {
    dom.memoryShelf.innerHTML = '<p class="muted">目前還沒有封存的回憶集，完成第一局賓果後就會出現在這裡。</p>';
    return;
  }

  archives.forEach((arch) => {
    const card = document.createElement('article');
    card.className = 'memory-card';
    card.innerHTML = `
      <div class="memory-cover">
        ${arch.coverUrl ? `<img src="${arch.coverUrl}" alt="${arch.title || '回憶封面'}" />` : ''}
      </div>
      <div class="memory-body">
        <h3>${arch.title || '未命名回憶'}</h3>
        <p class="muted">${arch.memory_note || '已封存的賓果旅程'}</p>
        <button type="button" class="btn-secondary">查看回憶</button>
      </div>
    `;
    card.querySelector('button')?.addEventListener('click', () => openArchive(arch.id));
    dom.memoryShelf.appendChild(card);
  });
}

async function refreshLobby(targetRoomId = null) {
  if (!currentUser) return;
  const state = await loadLobbyState(currentUser.id);
  activeMembership = state.activeMembership;
  syncLobbyButtons();

  if (activeMembership && (!targetRoomId || activeMembership.room_id === targetRoomId)) {
    renderRoomHeader(activeMembership);
    await syncSetupBoard(activeMembership.rooms);
    syncRoomSections(activeMembership.rooms);
    await renderGameBoard(activeMembership.rooms);
  }

  renderShelf(state.archives);
}

async function openArchive(archiveId) {
  setLobbyStatus('正在載入回憶詳情…');
  try {
    const { archive, events } = await loadArchiveDetail(archiveId);
    if (dom.archiveTitle) dom.archiveTitle.textContent = archive.title || '回憶詳情';
    if (dom.archiveMeta) {
      dom.archiveMeta.textContent = archive.archived_at
        ? `封存時間：${new Date(archive.archived_at).toLocaleString()}`
        : '';
    }
    if (dom.archiveHero) {
      const cover = events.find((e) => e.photoUrl)?.photoUrl;
      dom.archiveHero.src = cover || '';
      dom.archiveHero.hidden = !cover;
    }
    if (dom.archiveNote) {
      dom.archiveNote.textContent = archive.memory_note || '';
    }
    if (dom.archiveGallery) {
      dom.archiveGallery.innerHTML = '';
      events.forEach((ev) => {
        if (!ev.photoUrl) return;
        const fig = document.createElement('figure');
        fig.className = 'archive-photo';
        fig.innerHTML = `<img src="${ev.photoUrl}" alt="${ev.caption || '回憶照片'}" /><figcaption>${ev.caption || ''}</figcaption>`;
        dom.archiveGallery.appendChild(fig);
      });
    }
    setLobbyStatus('');
    showView('archive');
  } catch (err) {
    setLobbyStatus(`載入回憶失敗：${err.message}`, 'error');
  }
}

function generateRoomCode() {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

async function handleCreateRoomSubmit(e) {
  e.preventDefault();
  if (isCreatingRoom) return;
  if (activeMembership?.room_id) {
    showView('room');
    return;
  }

  isCreatingRoom = true;
  try {
    currentUser = await ensureAnonymousUser();
    const profile = getSavedProfile();
    const title = (dom.roomTitleInput?.value ?? '').trim() || '未命名對局';
    const gridSize = Number(dom.gridSizeSelect?.value ?? 3) || 3;
    const targetLines = Number(dom.winTargetSelect?.value ?? 1) || 1;
    const roomCode = generateRoomCode();

    setLobbyStatus('正在建立房間…');
    const { data: room, error: roomErr } = await supabase
      .from('rooms')
      .insert({
        room_code: roomCode,
        title,
        grid_size: gridSize,
        target_lines: targetLines,
      })
      .select()
      .single();
    if (roomErr) throw roomErr;

    const { error: playerErr } = await supabase
      .from('room_players')
      .insert({
        room_id: room.id,
        user_id: currentUser.id,
        player_order: 1,
        nickname: profile.nickname,
        color: profile.color,
      });
    if (playerErr) throw playerErr;

    await refreshLobby(room.id);
    showView('room');
    renderSetupGrid(room.grid_size, [], false);

    try {
      await gameController?.subscribeRoom?.(room.id);
    } catch (err) {
      const msg = `載入盲填失敗：${err?.message || err}`;
      if (dom.roomStatus) {
        dom.roomStatus.textContent = msg;
        dom.roomStatus.hidden = false;
      }
      alert(msg);
    }
    setLobbyStatus(`已建立房間（房號：${room.room_code}）`, 'success');
  } finally {
    isCreatingRoom = false;
  }
}

async function handleJoinRoomSubmit(e) {
  e.preventDefault();
  currentUser = await ensureAnonymousUser();
  const profile = getSavedProfile();
  const code = (dom.joinCodeInput?.value ?? '').trim().toUpperCase();
  if (!code) throw new Error('請輸入房號');

  setLobbyStatus('正在加入房間…');
  const { data: room, error: roomErr } = await supabase
    .from('rooms')
    .select('*')
    .eq('room_code', code)
    .single();
  if (roomErr) throw roomErr;

  const { data: existingPlayers, error: listErr } = await supabase
    .from('room_players')
    .select('user_id, player_order')
    .eq('room_id', room.id);
  if (listErr) throw listErr;

  const alreadyIn = (existingPlayers ?? []).some((p) => p.user_id === currentUser.id);
  if (!alreadyIn) {
    const nextOrder = (existingPlayers?.length ?? 0) + 1;
    const { error: joinErr } = await supabase
      .from('room_players')
      .insert({
        room_id: room.id,
        user_id: currentUser.id,
        player_order: nextOrder,
        nickname: profile.nickname,
        color: profile.color,
      });
    if (joinErr) throw joinErr;
  }

  await refreshLobby(room.id);
  showView('room');
  await syncSetupBoard(room);

  try {
    await gameController?.subscribeRoom?.(room.id);
  } catch (err) {
    const msg = `載入盲填失敗：${err?.message || err}`;
    if (dom.roomStatus) {
      dom.roomStatus.textContent = msg;
      dom.roomStatus.hidden = false;
    }
    alert(msg);
  }
  setLobbyStatus(`已加入房間（房號：${room.room_code}）`, 'success');
}

function bindNavigation() {
  dom.openCreateRoomBtn?.addEventListener('click', () => {
    if (activeMembership?.room_id) {
      showView('room');
      return;
    }
    showView('lobbyModal');
  });

  dom.openJoinRoomBtn?.addEventListener('click', async () => {
    if (activeMembership?.room_id) {
      renderRoomHeader(activeMembership);
      await syncSetupBoard(activeMembership.rooms);
      await renderGameBoard(activeMembership.rooms);
      await gameController?.subscribeRoom?.(activeMembership.room_id);
      showView('room');
      return;
    }
    showView('lobbyModal');
  });

  dom.backFromLobbyBtn?.addEventListener('click', () => {
    showView('lobby');
  });

  dom.resumeRoomBtn?.addEventListener('click', async () => {
    if (!activeMembership?.room_id) return;
    renderRoomHeader(activeMembership);
    await syncSetupBoard(activeMembership.rooms);
    await renderGameBoard(activeMembership.rooms);
    await gameController?.subscribeRoom?.(activeMembership.room_id);
    showView('room');
  });

  dom.backFromSetupBtn?.addEventListener('click', async () => {
    await refreshLobby();
    showView('lobby');
  });

  dom.backFromRoomBtn?.addEventListener('click', async () => {
    await refreshLobby();
    showView('lobby');
  });

  dom.backFromArchiveBtn?.addEventListener('click', () => showView('lobby'));
  dom.backFromSettingsBtn?.addEventListener('click', () => showView('lobby'));

  dom.setupStartGameBtn?.addEventListener('click', async () => {
    if (!activeMembership?.room_id) return;
    dom.setupStartGameBtn.disabled = true;
    try {
      await gameController?.handleStartGame?.(activeMembership.room_id);
      await refreshLobby(activeMembership.room_id);
      showView('room');
    } finally {
      dom.setupStartGameBtn.disabled = false;
    }
  });

  dom.openSettingsBtn?.addEventListener('click', async () => {
    try {
      await settingsController?.refreshSettingsUI?.();
    } catch (err) {
      console.warn('Settings refresh failed:', err);
    }
    showView('settings');
  });

  dom.createRoomForm?.addEventListener('submit', async (e) => {
    try {
      await handleCreateRoomSubmit(e);
    } catch (err) {
      const msg = `建房失敗：${err?.message || err}`;
      setLobbyStatus(msg, 'error');
      alert(msg);
    }
  });

  dom.joinRoomForm?.addEventListener('submit', async (e) => {
    try {
      await handleJoinRoomSubmit(e);
    } catch (err) {
      setLobbyStatus(`加入失敗：${err?.message || err}`, 'error');
    }
  });
}

async function init() {
  bindNavigation();
  showView('lobby');

  gameController = createGameController?.({
    dom,
    getUser: () => currentUser,
    getState: () => ({ currentRoomId: activeMembership?.room_id ?? null }),
    setState: (next) => {
      if (next && 'currentRoomId' in next && !next.currentRoomId) {
        activeMembership = null;
        syncLobbyButtons();
      }
    },
    onRefreshLobby: async (roomId) => {
      await refreshLobby(roomId);
      if (!roomId) showView('lobby');
    },
    onShowStatus: (msg, type) => {
      setLobbyStatus(msg, type === 'ok' ? 'success' : type);
      if (dom.roomStatus && (dom.setupSection && !dom.setupSection.hidden)) {
        dom.roomStatus.textContent = msg;
        dom.roomStatus.hidden = false;
      }
    },
    onOpenArchive: openArchive,
    onCollectSetupCells: collectSetupCells,
  });

  settingsController = createSettingsController?.({
    dom,
    getUser: () => currentUser,
    getActiveRoom: () => activeMembership?.rooms ?? null,
    onRoomAbandoned: async () => {
      gameController?.cleanupRealtime?.();
      activeMembership = null;
      syncLobbyButtons();
      await refreshLobby();
      showView('lobby');
    },
    onProfileUpdated: async () => {
      await refreshLobby();
    },
  });

  setLobbyStatus('正在連線至 Supabase…');
  try {
    const timeout = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Supabase 連線逾時（6 秒無回應）')), 6000)
    );
    currentUser = await Promise.race([ensureAnonymousUser(), timeout]);
    await Promise.race([refreshLobby(), timeout]);
    if (activeMembership?.room_id) {
      await gameController?.subscribeRoom?.(activeMembership.room_id);
    }
    setLobbyStatus('');
    showView('lobby');
  } catch (err) {
    setLobbyStatus(`初始化失敗：${err?.message || err}`, 'error');
    showView('lobby');
  }
}

init();
