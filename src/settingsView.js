import { supabase } from './supabaseClient.js';
import { getAuthStatus, bindEmailToCurrentAccount, resendEmailVerification } from './authUpgrade.js';

const PROFILE_KEY = 'bingo_memory_profile_v1';

export function getSavedProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { nickname: '', color: '#d97706' };
    const parsed = JSON.parse(raw);
    return {
      nickname: parsed.nickname ?? '',
      color: parsed.color ?? '#d97706',
    };
  } catch {
    return { nickname: '', color: '#d97706' };
  }
}

export function saveProfile(nickname, color) {
  const profile = { nickname: nickname.trim(), color: color || '#d97706' };
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  return profile;
}

export function createSettingsController({ dom, getUser, getActiveRoom, onRoomAbandoned, onProfileUpdated }) {
  let lastBoundEmail = '';

  function setStatus(el, msg, type = '') {
    if (!el) return;
    el.textContent = msg;
    el.dataset.type = type;
    el.hidden = !msg;
  }

  async function refreshSettingsUI() {
    const profile = getSavedProfile();
    if (dom.nicknameInput) dom.nicknameInput.value = profile.nickname;
    if (dom.colorInput) dom.colorInput.value = profile.color;

    const activeRoom = getActiveRoom();
    if (dom.dangerZoneSection) {
      const canAbandon = Boolean(activeRoom && activeRoom.status !== 'archived' && activeRoom.status !== 'cancelled');
      dom.dangerZoneSection.hidden = !canAbandon;
      if (canAbandon && dom.activeRoomDangerText) {
        dom.activeRoomDangerText.textContent = `目前在「${activeRoom.title}」（房號 ${activeRoom.room_code}）中，狀態為 ${activeRoom.status}。`;
      }
    }

    try {
      const status = await getAuthStatus();
      if (status.email) lastBoundEmail = status.email;

      if (dom.authBadge) {
        dom.authBadge.dataset.state = status.state;
        if (status.state === 'verified') {
          dom.authBadge.textContent = '已綁定信箱';
        } else if (status.state === 'pending_verification') {
          dom.authBadge.textContent = '待驗證信箱';
        } else {
          dom.authBadge.textContent = '訪客模式';
        }
      }

      if (dom.authDesc) {
        if (status.state === 'verified') {
          dom.authDesc.textContent = `已綁定 ${status.email}，回憶集可跨裝置同步。`;
        } else if (status.state === 'pending_verification') {
          dom.authDesc.textContent = `已寄出驗證信至 ${status.email}，請到信箱點擊確認連結。`;
        } else {
          dom.authDesc.textContent = '目前使用匿名帳號，綁定信箱後可跨手機保存你的回憶集。';
        }
      }

      if (dom.resendVerifyBtn) {
        dom.resendVerifyBtn.hidden = status.state !== 'pending_verification';
      }
    } catch (err) {
      setStatus(dom.authStatus, `讀取帳號狀態失敗：${err.message}`, 'error');
    }
  }

  dom.saveProfileBtn?.addEventListener('click', () => {
    const profile = saveProfile(dom.nicknameInput?.value ?? '', dom.colorInput?.value ?? '#d97706');
    setStatus(dom.profileStatus, '已儲存個人檔案', 'success');
    onProfileUpdated?.(profile);
  });

  dom.bindEmailForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = dom.bindEmailInput?.value ?? '';
    if (dom.bindEmailBtn) dom.bindEmailBtn.disabled = true;
    setStatus(dom.authStatus, '正在寄送驗證信…');
    try {
      const redirectUrl = `${window.location.origin}${window.location.pathname}`;
      await bindEmailToCurrentAccount(email, redirectUrl);
      lastBoundEmail = email.trim().toLowerCase();
      setStatus(dom.authStatus, '驗證信已寄出，請至信箱完成驗證。', 'success');
      await refreshSettingsUI();
    } catch (err) {
      setStatus(dom.authStatus, `綁定失敗：${err.message}`, 'error');
    } finally {
      if (dom.bindEmailBtn) dom.bindEmailBtn.disabled = false;
    }
  });

  dom.resendVerifyBtn?.addEventListener('click', async () => {
    if (!lastBoundEmail) return;
    dom.resendVerifyBtn.disabled = true;
    setStatus(dom.authStatus, '正在重新寄送驗證信…');
    try {
      const redirectUrl = `${window.location.origin}${window.location.pathname}`;
      await resendEmailVerification(lastBoundEmail, redirectUrl);
      setStatus(dom.authStatus, '已重新寄送驗證信', 'success');
    } catch (err) {
      setStatus(dom.authStatus, `重寄失敗：${err.message}`, 'error');
    } finally {
      dom.resendVerifyBtn.disabled = false;
    }
  });

    dom.abandonRoomBtn?.addEventListener('click', async () => {
    const activeRoom = getActiveRoom();
    const user = getUser();
    if (!activeRoom || !user) return;
    const confirmed = window.confirm(`確定要放棄並退出「${activeRoom.title}」嗎？`);
    if (!confirmed) return;

    dom.abandonRoomBtn.disabled = true;
    setStatus(dom.dangerStatus, '正在退出對局…');
    try {
      const { error } = await supabase
        .from('room_players')
        .delete()
        .eq('room_id', activeRoom.id)
        .eq('user_id', user.id);
      if (error) throw error;
      setStatus(dom.dangerStatus, '已退出目前對局', 'success');
      try {
        await onRoomAbandoned?.();
      } catch (cbErr) {
        console.warn('onRoomAbandoned callback failed:', cbErr);
      }
      await refreshSettingsUI();
    } catch (err) {
      setStatus(dom.dangerStatus, `退出失敗：${err.message}`, 'error');
    } finally {
      dom.abandonRoomBtn.disabled = false;
    }
  });

  return { refreshSettingsUI };
}
