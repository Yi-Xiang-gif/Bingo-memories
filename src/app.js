import { ensureAnonymousUser } from './supabaseClient.js';
import { loadLobbyState, loadArchiveDetail } from './lobbyData.js';
import { createSettingsController } from './settingsView.js';
import { createGameController } from './gameController.js';

const dom = {
  lobbyView: document.getElementById('homeView') || document.getElementById('lobbyView'),
  roomView: document.getElementById('roomView'),
  archiveView: document.getElementById('archiveDetailView') || document.getElementById('archiveView'),
  settingsView: document.getElementById('settingsView'),

  openSettingsBtn: document.getElementById('openSettingsBtn'),
  openCreateRoomBtn: document.getElementById('createRoomNavBtn') || document.getElementById('openCreateRoomBtn'),
  openJoinRoomBtn: document.getElementById('primaryLobbyBtn') || document.getElementById('openJoinRoomBtn'),
  resumeRoomBtn: document.getElementById('resumeRoomBtn'),
  backFromRoomBtn: document.getElementById('backFromRoomBtn'),
  backFromArchiveBtn: document.getElementById('backFromArchiveBtn'),
  backFromSettingsBtn: document.getElementById('backFromSettingsBtn'),

  createRoomForm: document.getElementById('createRoomForm'),
  roomTitleInput: document.getElementById('roomTitleInput'),
  gridSizeSelect: document.getElementById('gridSizeSelect'),
  winTargetSelect: document.getElementById('winTargetSelect'),

  joinRoomForm: document.getElementById('joinRoomForm'),
  joinCodeInput: document.getElementById('joinCodeInput'),

  lobbyStatus: document.getElementById('lobbyStatus') || document.getElementById('activeRoomHint'),
  activeRoomHint: document.getElementById('activeRoomHint'),
  memoryShelf: document.getElementById('memoryShelf'),

  roomTitle: document.getElementById('roomTitle'),
  roomMeta: document.getElementById('roomMeta'),
  turnBanner: document.getElementById('turnBanner'),
  roomStatus: document.getElementById('roomStatus'),
  setupSection: document.getElementById('setupSection'),
  setupGrid: document.getElementById('setupGrid'),
  lockBoardBtn: document.getElementById('lockBoardBtn'),
  playSection: document.getElementById('playSection'),
  boardGrid: document.getElementById('boardGrid'),
  photoInput: document.getElementById('photoInput'),
  captionInput: document.getElementById('captionInput'),
  playActionBtn: document.getElementById('playActionBtn'),
  respondTurnBtn: document.getElementById('respondTurnBtn'),
  endTurnBtn: document.getElementById('endTurnBtn'),
  eventFeed: document.getElementById('eventFeed'),
  archiveSection: document.getElementById('archiveSection'),
  memoryNoteInput: document.getElementById('memoryNoteInput'),
  archiveBtn: document.getElementById('archiveBtn'),

  archiveTitle: document.getElementById('archiveDetailTitle') || document.getElementById('archiveTitle'),
  archiveMeta: document.getElementById('archiveMeta'),
  archiveHero: document.getElementById('archiveHero'),
  archiveNote: document.getElementById('archiveNote'),
  archiveGallery: document.getElementById('archiveGallery'),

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

function renderShelf(archives) {
  if (!dom.memoryShelf) return;
  dom.memoryShelf.innerHTML = '';

  if (!archives.
