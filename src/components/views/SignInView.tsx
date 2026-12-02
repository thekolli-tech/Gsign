import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { startAuthentication } from '@simplewebauthn/browser';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import gsignLogo from '../../assets/gsign_logo.png';

export const SignInView: React.FC = () => {
  const { branding, setActiveView, setCurrentRole, loadLiveWorkspaceData, addToast } = useApp();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);
  const [mfaStep, setMfaStep] = useState(false);
  const [mfaToken, setMfaToken] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Forgot Password (Email OTP) state: 'none' | 'request_otp' | 'verify_otp' | 'new_password'
  const [resetMode, setResetMode] = useState<'none' | 'request_otp' | 'verify_otp' | 'new_password'>('none');
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [devOtpPreview, setDevOtpPreview] = useState('');
  const supportsPasskeys =
    typeof window !== 'undefined' && typeof window.PublicKeyCredential !== 'undefined';

  const handlePasskeySignIn = async () => {
    setErrorMessage('');
    setLoading(true);
    try {
      const init = await api.getPasskeyLoginOptions(email || undefined);
      const assertion = await startAuthentication(init.options);
      const verified = await api.verifyPasskeyLogin({
        challenge_id: init.challenge_id,
        response: assertion,
      });
      if (verified?.session) {
        await loadLiveWorkspaceData(verified.session);
        routeUserByRole(verified.session);
      } else {
        setActiveView('dashboard');
      }
    } catch (err: any) {
      const msg =
        err?.name === 'NotAllowedError'
          ? 'Passkey sign-in was cancelled or timed out.'
          : err?.message || 'Unable to sign in with passkey.';
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setLoading(true);

    try {
      if (!mfaStep) {
        const res = await api.login(email, password);
        if (res.mfa_required && res.mfa_token) {
          setMfaStep(true);
          setMfaToken(res.mfa_token);
          addToast('MFA Required', 'Enter your 6-digit authenticator code to proceed.', 'info');
        } else if (res.session) {
          routeUserByRole(res.session);
          return;
        }
      } else {
        const session = await api.verifyMfa(mfaToken, mfaCode);
        if (session) {
          routeUserByRole(session);
          return;
        }
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Authentication failed. Please check your credentials.');
      addToast('Sign In Error', err.message || 'Invalid credentials', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setLoading(true);
    try {
      const res = await api.requestPasswordResetOtp(resetEmail);
      setDevOtpPreview(res.dev_otp_preview || '');
      setResetMode('verify_otp');
      addToast('OTP Sent', res.message || 'Check your registered email for the 6-digit OTP.', 'info');
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to send verification OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setLoading(true);
    try {
      const res = await api.verifyPasswordResetOtp(resetEmail, resetOtp);
      setResetToken(res.reset_token);
      setResetMode('new_password');
      addToast('OTP Verified', 'Please enter your new password.', 'success');
    } catch (err: any) {
      setErrorMessage(err.message || 'Invalid or expired OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    if (newPassword.length < 8) {
      setErrorMessage('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.resetPasswordWithOtp(resetToken, newPassword);
      addToast('Password Updated', res.message || 'You can now sign in with your new password.', 'success');
      setEmail(resetEmail);
      setPassword('');
      setResetMode('none');
      setResetOtp('');
      setResetToken('');
      setNewPassword('');
      setConfirmNewPassword('');
      setDevOtpPreview('');
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to update password.');
    } finally {
      setLoading(false);
    }
  };

  const routeUserByRole = (session: any) => {
    // Immediate, instant UI navigation (0ms lag)
    if (session.isPlatformOwner || session.role === 'PLATFORM_OWNER') {
      setCurrentRole('platform_owner');
      setActiveView('superadmin_tenants');
      addToast(
        'Genemax IT Solution — Platform Owner',
        `Welcome, ${session.fullName}. Super Admin platform administration active.`,
        'success'
      );
    } else if (session.isSuperAdmin || session.role === 'Super Admin') {
      setCurrentRole('super_admin');
      setActiveView('superadmin_tenants');
      addToast('Super Admin Session', `Welcome back, ${session.fullName}`, 'success');
    } else if (session.role === 'Company Admin') {
      setCurrentRole('company_admin');
      setActiveView('dashboard');
      addToast('Signed In', `Welcome back, ${session.fullName} (${session.role})`, 'success');
    } else {
      setCurrentRole('company_staff');
      setActiveView('agreements');
      addToast('Signed In', `Welcome, ${session.fullName} (${session.role})`, 'success');
    }

    // Hydrate workspace state asynchronously in parallel background
    loadLiveWorkspaceData(session).catch((err) => {
      console.error('Failed to load workspace data in background:', err);
    });
  };

  return (
    <div className="min-h-screen flex flex-col justify-between glass-canvas text-slate-900 dark:text-slate-100 p-4 transition-colors duration-200">
      {/* Top Header Navigation */}
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between py-2.5 px-4 rounded-2xl glass-panel">
        <div className="flex items-center gap-3">
          <img
            src={branding.logoUrl || gsignLogo}
            alt="GSIGN"
            className="h-8 w-auto max-w-[160px] object-contain cursor-pointer"
            onClick={() => setActiveView('landing')}
          />
        </div>
        <div className="flex items-center gap-3 sm:gap-4 text-xs font-medium">
          <button
            onClick={() => setActiveView('landing')}
            className="text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 transition-colors cursor-pointer"
          >
            Home
          </button>
          <button
            onClick={() => setActiveView('pricing')}
            className="text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 transition-colors cursor-pointer"
          >
            Pricing
          </button>
          <button
            onClick={() => setActiveView('contact_sales')}
            className="hidden sm:inline text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 transition-colors cursor-pointer"
          >
            Contact Sales
          </button>
          <button
            onClick={() => setActiveView('register_company')}
            className="glass-btn-primary px-3.5 py-1.5 rounded-xl text-xs"
          >
            Register Company
          </button>
        </div>
      </div>

      {/* Main Login Card */}
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-sm p-7 sm:p-8 rounded-3xl glass-panel-elevated space-y-6">
          <div className="space-y-1.5 text-center">
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              {resetMode === 'none'
                ? mfaStep
                  ? 'Two-Factor Authentication'
                  : 'Sign in to GSIGN'
                : resetMode === 'request_otp'
                  ? 'Reset Your Password'
                  : resetMode === 'verify_otp'
                    ? 'Verify Email OTP'
                    : 'Set New Password'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {resetMode === 'none'
                ? mfaStep
                  ? 'Enter the 6-digit code from your authenticator app'
                  : 'Enter your credentials to access your workspace'
                : resetMode === 'request_otp'
                  ? 'Enter the email address used for your company registration'
                  : resetMode === 'verify_otp'
                    ? `Enter the 6-digit verification code sent to ${resetEmail}`
                    : 'Create a strong password (minimum 8 characters)'}
            </p>
          </div>

          {errorMessage && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300">
              {errorMessage}
            </div>
          )}

          {resetMode === 'none' ? (
            <form onSubmit={handleSignIn} className="space-y-4 text-xs">
              {!mfaStep ? (
                <>
                  <div>
                    <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                      Work Email
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white outline-none focus:border-brand-600 transition-colors"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="font-medium text-slate-700 dark:text-slate-300">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMessage('');
                          setResetEmail(email);
                          setResetMode('request_otp');
                        }}
                        className="text-[11px] text-brand-600 dark:text-brand-400 hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        className="w-full px-3 py-2 pr-10 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white outline-none focus:border-brand-600 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(prev => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-2.5">
                  <label className="font-medium text-slate-700 dark:text-slate-300 block">
                    Security Code
                  </label>
                  <input
                    type="text"
                    autoFocus
                    maxLength={6}
                    placeholder="000000"
                    value={mfaCode}
                    onChange={e => setMfaCode(e.target.value)}
                    className="w-full px-3 py-2 text-center text-lg font-mono font-bold tracking-widest bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white outline-none focus:border-brand-600"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg font-medium text-xs text-white bg-brand-600 hover:bg-brand-700 disabled:opacity-50 transition-colors shadow-subtle flex items-center justify-center gap-2"
              >
                {loading ? 'Authenticating...' : mfaStep ? 'Verify & Continue' : 'Sign In'}
              </button>

              {!mfaStep && supportsPasskeys && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handlePasskeySignIn}
                  className="w-full py-2.5 rounded-lg font-medium text-xs text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                >
                  <KeyRound size={14} className="text-sky-600 dark:text-sky-400" />
                  <span>Sign in with Passkey</span>
                </button>
              )}
            </form>
          ) : resetMode === 'request_otp' ? (
            <form onSubmit={handleRequestOtp} className="space-y-4 text-xs">
              <div>
                <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                  Registered Email Address
                </label>
                <input
                  type="email"
                  required
                  autoFocus
                  value={resetEmail}
                  onChange={e => setResetEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white outline-none focus:border-brand-600 transition-colors"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg font-medium text-xs text-white bg-brand-600 hover:bg-brand-700 disabled:opacity-50 transition-colors shadow-subtle"
              >
                {loading ? 'Sending OTP...' : 'Send 6-Digit OTP →'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorMessage('');
                  setResetMode('none');
                }}
                className="w-full py-1.5 text-center text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                ← Back to Sign In
              </button>
            </form>
          ) : resetMode === 'verify_otp' ? (
            <form onSubmit={handleVerifyOtp} className="space-y-4 text-xs">
              {devOtpPreview && (
                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-[11px] text-amber-800 dark:text-amber-300 text-center">
                  Dev OTP Preview: <strong className="font-mono">{devOtpPreview}</strong>
                </div>
              )}
              <div>
                <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                  6-Digit Email OTP
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={6}
                  placeholder="000000"
                  value={resetOtp}
                  onChange={e => setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full px-3 py-2 text-center text-lg font-mono font-bold tracking-widest bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white outline-none focus:border-brand-600"
                />
              </div>
              <button
                type="submit"
                disabled={loading || resetOtp.length !== 6}
                className="w-full py-2.5 rounded-lg font-medium text-xs text-white bg-brand-600 hover:bg-brand-700 disabled:opacity-50 transition-colors shadow-subtle"
              >
                {loading ? 'Verifying...' : 'Verify OTP →'}
              </button>
              <div className="flex items-center justify-between text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage('');
                    setResetMode('none');
                  }}
                  className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  ← Back to Sign In
                </button>
                <button
                  type="button"
                  onClick={handleRequestOtp}
                  disabled={loading}
                  className="text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Resend OTP
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-4 text-xs">
              <div>
                <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                  New Password (min 8 chars)
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoFocus
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    className="w-full px-3 py-2 pr-10 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white outline-none focus:border-brand-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(prev => !prev)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showNewPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
              <div>
                <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                  Confirm New Password
                </label>
                <div className="relative">
                  <input
                    type={showConfirmNewPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmNewPassword}
                    onChange={e => setConfirmNewPassword(e.target.value)}
                    className="w-full px-3 py-2 pr-10 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white outline-none focus:border-brand-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmNewPassword(prev => !prev)}
                    aria-label={showConfirmNewPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showConfirmNewPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg font-medium text-xs text-white bg-brand-600 hover:bg-brand-700 disabled:opacity-50 transition-colors shadow-subtle"
              >
                {loading ? 'Updating Password...' : 'Update Password'}
              </button>
            </form>
          )}

          {/* Bottom link to Register Company */}
          <div className="text-center pt-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              New business?{' '}
              <button
                onClick={() => setActiveView('register_company')}
                className="font-medium text-brand-600 dark:text-brand-400 hover:underline"
              >
                Register Company
              </button>
            </p>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="text-center py-2 text-[11px] text-slate-400">
        Powered by Genemax IT Solution Private Limited • GSIGN Enterprise Platform
      </div>
    </div>
  );
};
