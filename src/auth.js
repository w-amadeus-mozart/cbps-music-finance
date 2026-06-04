import { supabase } from './supabase.js'

// ── Show/hide the login screen ────────────────────────────────
export function showLoginScreen() {
  document.getElementById('app').style.display = 'none'
  document.getElementById('login-screen').style.display = 'flex'
  document.getElementById('login-error').textContent = ''
}

export function showApp() {
  document.getElementById('login-screen').style.display = 'none'
  document.getElementById('app').style.display = 'block'
}

// ── Sign in ───────────────────────────────────────────────────
export async function signIn(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
}

// ── Sign out ──────────────────────────────────────────────────
export async function signOut() {
  await supabase.auth.signOut()
  showLoginScreen()
}

// ── Bootstrap: check session on page load ────────────────────
export async function initAuth(onAuthenticated) {
  const { data: { session } } = await supabase.auth.getSession()
  if (session) {
    showApp()
    await onAuthenticated()
  } else {
    showLoginScreen()
  }

  // Listen for future auth changes (login / logout / token refresh)
  supabase.auth.onAuthStateChange(async (_event, session) => {
    if (session) {
      showApp()
      await onAuthenticated()
    } else {
      showLoginScreen()
    }
  })
}
