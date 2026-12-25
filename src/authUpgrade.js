import { supabase } from './supabaseClient.js';

export async function getAuthStatus() {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  const user = data?.user;
  if (!user) return { state: 'signed_out', email: null, user: null };

  if (user.is_anonymous) {
    return { state: 'anonymous', email: null, user };
  }

  const isVerified = Boolean(user.email_confirmed_at);
  return {
    state: isVerified ? 'verified' : 'pending_verification',
    email: user.email ?? null,
    user,
  };
}

export async function bindEmailToCurrentAccount(email, redirectUrl) {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) throw new Error('請輸入有效的電子信箱');

  const { data, error } = await supabase.auth.updateUser(
    { email: cleanEmail },
    redirectUrl ? { emailRedirectTo: redirectUrl } : undefined
  );
  if (error) throw error;
  return data;
}

export async function resendEmailVerification(email, redirectUrl) {
  const cleanEmail = email.trim().toLowerCase();
  const { data, error } = await supabase.auth.resend({
    type: 'email_change',
    email: cleanEmail,
    options: redirectUrl ? { emailRedirectTo: redirectUrl } : undefined,
  });
  if (error) throw error;
  return data;
}
