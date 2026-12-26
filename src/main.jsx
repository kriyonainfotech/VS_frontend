import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import logo from './vision-space-logo.png';
import { PublicLibrary } from './public-library.jsx';
import { PublicStudentRegistration, StaffPortal, StudentAdmin, StudentPortal, StudentRegistration } from './student-portal.jsx';
import './workspace-ui.css';
import './picker-controls.css';
import './responsive-tables.css';

const firebaseMessages = {
  'auth/popup-blocked': 'Allow pop-ups for this site and try again.',
  'auth/popup-closed-by-user': 'The Google sign-in window closed. Try again to sign in.',
  'auth/unauthorized-domain': 'This domain is not authorized in Firebase.',
};
const redirectFlagKey = 'vs_google_redirect';
const redirectFailedKey = 'vs_google_redirect_failed';
const studentLogin = '/student/login';
const ownerLogin = '/superadmin/login';
const managementLogin = '/management/login';
const path = location.pathname.replace(/\/$/, '');
const publicPath = path === '' || path === '/index.html';
const entryParams = new URLSearchParams(location.search);
const isRegistration = path === '/student/register' || ((publicPath || path === studentLogin) && entryParams.has('join'));
const isPublic = publicPath && !isRegistration;
const isOwner = path === ownerLogin;
const isStaff = path === managementLogin || path === '/staff/login';
const loginPath = isOwner ? ownerLogin : isStaff ? managementLogin : studentLogin;
const role = isOwner ? 'superadmin' : isStaff ? 'staff' : 'student';
const authPrefix = isOwner ? 'owner/' : isStaff ? 'staff/' : '';

let firebaseModule;
let firebasePromise;

function loadFirebase() {
  if (!firebasePromise) {
    firebasePromise = import('./firebase.js').then((module) => {
      firebaseModule = module;
      return module;
    }).catch((error) => {
      firebasePromise = null;
      throw error;
    });
  }
  return firebasePromise;
}

const loginHash = isOwner && location.hash === '#fees' ? '#students' : location.hash;
if (!isPublic && !isRegistration && (location.pathname !== loginPath || location.hash !== loginHash)) {
  history.replaceState(null, '', loginPath + location.search + loginHash);
}

async function authRequest(path, body) {
  const headers = { 'X-Vision-Portal': role };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch('/api/auth/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers,
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Authentication service is unavailable.');
  return result;
}

function App() {
  const [session, setSession] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState('');
  const [profileRetry, setProfileRetry] = useState(0);
  const signedIn = session?.role === role;
  const studentSignedIn = signedIn && role === 'student';
  const needsRegistration = studentSignedIn && profile?.status === 'unregistered';
  const hasCheckInParam = entryParams.has('seatCheckIn') || entryParams.has('checkIn');
  const title = isOwner ? 'Superadmin login' : isStaff ? 'Management sign-in' : hasCheckInParam ? 'Attendance check-in' : 'Student login';

  function checkSession() {
    setError('');
    authRequest(authPrefix + 'session').then(setSession).catch((failure) => setError(failure.message));
  }

  useEffect(checkSession, []);

  useEffect(() => {
    if (!studentSignedIn) return;
    let active = true;
    authRequest('student').then((value) => { if (active) setProfile(value); })
      .catch((failure) => { if (active) setProfileError(failure.message); });
    return () => { active = false; };
  }, [studentSignedIn, profileRetry]);

  useEffect(() => {
    if (isOwner || isStaff || signedIn) return;
    let active = true;
    loadFirebase().then(async (module) => {
      const pendingRedirect = sessionStorage.getItem(redirectFlagKey) === '1';
      if (!pendingRedirect) return;
      sessionStorage.removeItem(redirectFlagKey);
      if (active) setBusy(true);
      try {
        const idToken = await module.consumeGoogleRedirect();
        if (!active) return;
        if (!idToken) {
          sessionStorage.setItem(redirectFailedKey, '1');
          setError('Google sign-in redirect could not complete. Allow pop-ups or third-party cookies for this site and try again.');
          return;
        }
        sessionStorage.removeItem(redirectFailedKey);
        setSession(await authRequest(authPrefix + 'firebase', { idToken }));
      } catch (failure) {
        if (!active) return;
        setError(firebaseMessages[failure.code] ??
          (failure.code?.startsWith('auth/') ? 'Google sign-in could not be completed.' : failure.message));
      } finally {
        if (active) setBusy(false);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [signedIn]);

  async function signInWithGoogle() {
    setError('');
    setBusy(true);
    try {
      const module = firebaseModule ?? await loadFirebase();
      const idToken = await module.getGoogleIdToken();
      sessionStorage.removeItem(redirectFailedKey);
      setSession(await authRequest(authPrefix + 'firebase', { idToken }));
    } catch (failure) {
      if (failure.code === 'auth/popup-blocked' && sessionStorage.getItem(redirectFailedKey) !== '1') {
        try {
          const module = firebaseModule ?? await loadFirebase();
          sessionStorage.setItem(redirectFlagKey, '1');
          await module.startGoogleRedirect();
          return;
        } catch (redirectFailure) {
          sessionStorage.removeItem(redirectFlagKey);
          setError(firebaseMessages[redirectFailure.code] ??
            (redirectFailure.code?.startsWith('auth/') ? 'Google sign-in could not be completed.' : redirectFailure.message));
          return;
        }
      }
      setError(firebaseMessages[failure.code] ??
        (failure.code?.startsWith('auth/') ? 'Google sign-in could not be completed.' : failure.message));
    } finally {
      setBusy(false);
    }
  }

  async function submit(path, data) {
    setError('');
    setBusy(true);
    if (path === 'owner') setShowPassword(false);
    try {
      const nextSession = await authRequest(path, data);
      if (!nextSession.role) {
        setProfile(null);
        setProfileError('');
      }
      setSession(nextSession);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function handleForm(event, path) {
    event.preventDefault();
    submit(path, Object.fromEntries(new FormData(event.currentTarget)));
  }

  const signOut = () => submit(authPrefix + 'logout', {});

  if (signedIn && (!studentSignedIn || profile && !needsRegistration)) {
    const Portal = isOwner || isStaff ? StudentAdmin : StudentPortal;
    return <Portal request={authRequest} session={session} initialData={profile} setSession={setSession}
      onSignOut={signOut} busy={busy} error={error} />;
  }

  const brandHighlights = isStaff
    ? ['Manual daily attendance roster', 'Student records & shift details', 'Seat map & fee collection']
    : isOwner
      ? ['Multi-branch admin seat & shift control', 'Student approvals, Join QR & WhatsApp', 'Collection & expense tracking']
      : ['Assigned seat & branch admin details', 'Shift timings & membership validity', 'Online UPI payments & fee receipts'];

  return (
    <main className="login-layout login-layout-split">
      <div className="login-brand">
        <div className="login-brand-emblem">
          <span className="login-brand-mark" aria-hidden="true">
            <img src={logo} alt="Vision Space Reading Hall" />
          </span>
          <span aria-hidden="true">Vision Space Reading Hall</span>
        </div>
        <div className="login-brand-copy">
          <p className="login-display">{isStaff ? <>A space to <em>focus.</em></> : isOwner ?
            <>Manage your <em>reading hall.</em></> : <>A quiet place <em>to study.</em></>}</p>
          <p className="login-brand-note">{isStaff ? 'Seats, fees and attendance in one place.' : isOwner ?
            'Manage student memberships, seat assignments and collections.' :
            'Check your assigned seat, membership dates and fee receipts.'}</p>
          <ul className="login-brand-features" aria-label="Portal features">
            {brandHighlights.map((item) => <li key={item}><span aria-hidden="true">✓</span>{item}</li>)}
          </ul>
        </div>
      </div>
      <section className="login-panel" aria-labelledby="login-title">
        <div className="login-content">
          <a className="login-back-link" href="/">← Back to Vision Space</a>
          <h1 id="login-title">{title}</h1>
          {!session && !error && <p className="login-note" role="status">Checking sign-in…</p>}
          {!session && error && (
            <button type="button" className="login-action" onClick={checkSession}>Retry session check</button>
          )}
          {studentSignedIn && !profile && (profileError ? <>
            <p className="login-error" role="alert">{profileError}</p>
            <button type="button" className="login-action" onClick={() => {
              setProfileError('');
              setProfileRetry((value) => value + 1);
            }}>Retry student profile</button>
          </> : <p className="login-note" role="status">Checking student profile…</p>)}
          {session && !signedIn && (isOwner || isStaff) && (
            <p className="login-note">{isStaff ? 'Sign in with your management email to access Vision Space.'
              : 'Sign in with your Owner ID to manage Vision Space.'}</p>
          )}
          {session && !signedIn && (isOwner || isStaff ? (
            <form className="login-form" onSubmit={(event) => handleForm(event, isStaff ? 'staff/login' : 'owner')}>
              <label>{isStaff ? 'Management email' : 'Owner ID'}
                <input type={isStaff ? 'email' : 'text'} name={isStaff ? 'email' : 'id'} autoComplete="username" required />
              </label>
              <div className="login-password-field">
                <label htmlFor="owner-password">Password</label>
                <div className="login-password">
                  <input id="owner-password" name="password" type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password" required />
                  <button type="button" className="login-password-toggle" aria-controls="owner-password"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((visible) => !visible)}>
                    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"
                      fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
                      <circle cx="12" cy="12" r="2.5" />
                      {showPassword && <path d="m4 4 16 16" />}
                    </svg>
                  </button>
                </div>
              </div>
              <button className="login-action" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
            </form>
          ) : (
            <>
              <p className="login-note">Sign in with your Google account to access your student portal.</p>
              <button type="button" onClick={signInWithGoogle} disabled={busy} className="login-action login-action--google">
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.67-.22-2.46H12v4.66h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.57-5.15 3.57-8.82Z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.87-3a7.17 7.17 0 0 1-10.67-3.76H1.41v3.09A12 12 0 0 0 12 24Z" />
                  <path fill="#FBBC05" d="M5.41 14.33a7.21 7.21 0 0 1 0-4.66V6.58H1.41a12 12 0 0 0 0 10.84l4-3.09Z" />
                  <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.41 6.58l4 3.09A7.16 7.16 0 0 1 12 4.77Z" />
                </svg>
                {busy ? 'Signing in…' : 'Continue with Google'}
              </button>
            </>
          ))}
          {error && !needsRegistration && <p className="login-error" role="alert">{error}</p>}
          {!isOwner && <p className="login-switcher">
            {isStaff
              ? <>Looking for the student portal? <a href={studentLogin}>Student login</a></>
              : <>Library team member? <a href={managementLogin}>Management sign-in</a></>}
          </p>}
        </div>
      </section>
      {needsRegistration && <StudentRegistration request={authRequest} settings={profile.registration}
        branches={profile.branches ?? []} email={session.email} onRegistered={setProfile}
        onSignOut={signOut} busy={busy} error={error} />}
    </main>
  );
}

// Global popup behavior:
// 1. Lock background page scrolling while any modal <dialog open> is visible.
// 2. Close any dismissible modal <dialog> on outside/backdrop click (without breaking text selection drags or in-flight saves).
function installGlobalDialogControls() {
  const syncScrollLock = () => {
    const hasOpenDialog = Boolean(document.querySelector('dialog[open]'));
    document.documentElement.toggleAttribute('data-dialog-open', hasOpenDialog);
    document.body?.classList.toggle('vs-dialog-open', hasOpenDialog);
  };

  let backdropDownDialog = null;
  const isOutsideRect = (event, rect) => (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );

  const canBackdropClose = (dialog) => {
    if (!dialog || !dialog.open) return false;
    if (dialog.getAttribute('role') === 'alertdialog') return false;
    const closeBtn = dialog.querySelector('.dialog-close, button[aria-label^="Close" i]');
    if (!closeBtn || closeBtn.disabled) return false;
    return true;
  };

  document.addEventListener('pointerdown', (event) => {
    const target = event.target;
    if (target instanceof HTMLDialogElement && canBackdropClose(target) && isOutsideRect(event, target.getBoundingClientRect())) {
      backdropDownDialog = target;
    } else {
      backdropDownDialog = null;
    }
  }, true);

  document.addEventListener('click', (event) => {
    const dialog = backdropDownDialog;
    backdropDownDialog = null;
    if (!dialog || event.target !== dialog || !canBackdropClose(dialog)) return;
    if (!isOutsideRect(event, dialog.getBoundingClientRect())) return;
    const cancelEvent = new Event('cancel', { cancelable: true });
    if (dialog.dispatchEvent(cancelEvent)) {
      dialog.close();
    }
  }, true);

  const observer = new MutationObserver(syncScrollLock);
  observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
  document.addEventListener('close', () => requestAnimationFrame(syncScrollLock), true);
  document.addEventListener('cancel', () => requestAnimationFrame(syncScrollLock), true);
  syncScrollLock();
}

installGlobalDialogControls();

const Entry = isRegistration ? PublicStudentRegistration : isPublic ? PublicLibrary : App;
createRoot(document.getElementById('root')).render(<Entry />);
