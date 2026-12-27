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
  //playSection: document.getElementById('gameView') || document.getElementById('playSection'),
  playSection: document.getElementById('playSection') || document.getElementById('boardSection'),
  boardGrid: document.getElementById('boardGrid'),
  photoInput: document.getElementById('photoInput'),
  captionInput: document.getElementById('captionInput'),
  playActionBtn: document.getElementById('playActionBtn'),
  respondTurnBtn: document.getElementById('respondTurnBtn'),
  endTurnBtn: document.getElementById('endTurnBtn'),
  eventFeed: document.getElementById('eventFeed'),
  archiveSection: document.getElementById('archiveSection'),
  memoryNoteInput: document.getElementById('memoryNoteInput'),
  archiveBtn: document.getElementById('archiveSubmitBtn') || document.getElementById('archiveBtn'),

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

function showView(viewName) {
  if (dom.lobbyView) dom.lobbyView.hidden = viewName !== 'lobby';
  if (dom.lobbyModalView) dom.lobbyModalView.hidden = viewName !== 'lobbyModal';
  if (dom.roomView) dom.roomView.hidden = viewName !== 'room';
  if (dom.archiveView) dom.archiveView.hidden = viewName !== 'archive';
  if (dom.settingsView) dom.settingsView.hidden = viewName !== 'settings';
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
  if (dom.setupSection) dom.setupSection.hidden = status !== 'setup';
  if (dom.playSection) dom.playSection.hidden = status !== 'playing';
  if (dom.archiveSection) dom.archiveSection.hidden = status !== 'archived';
}

function renderRoomHeader(membership) {
  const room = membership?.rooms;
  if (!room) return;
  if (dom.roomTitle) dom.roomTitle.textContent = room.title || '未命名對局';
  if (dom.roomMeta) {
    dom.roomMeta.textContent = `房號：${room.room_code}｜棋盤：${room.grid_size}x${room.grid_size}｜目標連線：${room.target_lines}｜狀態：${room.status}`;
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

  if (dom.resumeRoomBtn) {
    dom.resumeRoomBtn.hidden = !activeMembership;
    if (activeMembership?.rooms) {
      dom.resumeRoomBtn.textContent = `回到對局：${activeMembership.rooms.title}`;
    }
  }

  if (activeMembership && (!targetRoomId || activeMembership.room_id === targetRoomId)) {
    renderRoomHeader(activeMembership);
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
     //current_turn_user_id: currentUser.id,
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
  if (dom.setupSection) dom.setupSection.hidden = false;
  if (dom.roomStatus) dom.roomStatus.textContent = '正在載入盲填棋盤…';

  try {
    await gameController?.subscribeRoom?.(room.id);
  } catch (err) {
    const msg = `載入盲填失敗：${err?.message || err}`;
    if (dom.roomStatus) dom.roomStatus.textContent = msg;
    alert(msg);
  }
  setLobbyStatus(`已建立房間（房號：${room.room_code}）`, 'success');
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
  syncRoomSections({ status: 'setup' });
  if (dom.setupSection) dom.setupSection.hidden = false;
  if (dom.roomStatus) dom.roomStatus.textContent = '正在載入盲填棋盤…';

  try {
    await gameController?.subscribeRoom?.(room.id);
  } catch (err) {
    const msg = `載入盲填失敗：${err?.message || err}`;
    if (dom.roomStatus) dom.roomStatus.textContent = msg;
    alert(msg);
  }
  setLobbyStatus(`已建立房間（房號：${room.room_code}）`, 'success');
}

function bindNavigation() {
  dom.openCreateRoomBtn?.addEventListener('click', () => {
    showView('lobbyModal');
  });

  dom.openJoinRoomBtn?.addEventListener('click', () => {
    showView('lobbyModal');
  });

  dom.backFromLobbyBtn?.addEventListener('click', () => {
    showView('lobby');
  });

  dom.resumeRoomBtn?.addEventListener('click', async () => {
    if (!activeMembership?.room_id) return;
    renderRoomHeader(activeMembership);
    await gameController?.subscribeRoom?.(activeMembership.room_id);
    showView('room');
  });

  dom.backFromRoomBtn?.addEventListener('click', async () => {
    await refreshLobby();
    showView('lobby');
  });

  dom.backFromArchiveBtn?.addEventListener('click', () => showView('lobby'));
  dom.backFromSettingsBtn?.addEventListener('click', () => showView('lobby'));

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
      await handleCreateRoomSubmit(e)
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

  gameController = createGameController?.({
    dom,
    getUser: () => currentUser,
    getState: () => ({ currentRoomId: activeMembership?.room_id ?? null }),
    setState: (next) => {
      if (next && 'currentRoomId' in next && !next.currentRoomId) {
        activeMembership = null;
      }
    },
    onRefreshLobby: refreshLobby,
    onShowStatus: (msg, type) => setLobbyStatus(msg, type === 'ok' ? 'success' : type),
    onOpenArchive: openArchive,
  });

  settingsController = createSettingsController?.({
    dom,
    getUser: () => currentUser,
    getActiveRoom: () => activeMembership?.rooms ?? null,
    onRoomAbandoned: async () => {
      gameController?.cleanupRealtime?.();
      activeMembership = null;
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
  } catch (err) {
    setLobbyStatus(`初始化失敗：${err?.message || err}`, 'error');
  }
}

init();
