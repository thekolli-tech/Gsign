import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Edit3,
  Fingerprint,
  KeyRound,
  Lock,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { startRegistration } from '@simplewebauthn/browser';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

interface SecuritySettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export const SecuritySettingsModal: React.FC<SecuritySettingsModalProps> = ({ open, onClose }) => {
  const { currentUser, addToast } = useApp();

  const [loading, setLoading] = useState(false);

  // MFA state
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [mfaEnrollData, setMfaEnrollData] = useState<{
    secret: string;
    qr_code_data_url: string;
    otpauth_uri: string;
  } | null>(null);
  const [mfaConfirmCode, setMfaConfirmCode] = useState('');
  const [mfaDisablePassword, setMfaDisablePassword] = useState('');
  const [mfaDisableCode, setMfaDisableCode] = useState('');
  const [showDisableMfa, setShowDisableMfa] = useState(false);
  const [mfaBusy, setMfaBusy] = useState(false);

  // Passkeys state
  const [passkeys, setPasskeys] = useState<any[]>([]);
  const [newPasskeyName, setNewPasskeyName] = useState('');
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const supportsPasskeys =
    typeof window !== 'undefined' && typeof window.PublicKeyCredential !== 'undefined';

  const loadSecurityState = async () => {
    setLoading(true);
    try {
      const [mfa, keys] = await Promise.all([
        api.getMfaStatus().catch(() => false),
        api.listPasskeys().catch(() => []),
      ]);
      setMfaEnabled(Boolean(mfa));
      setPasskeys(Array.isArray(keys) ? keys : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setMfaEnrollData(null);
      setMfaConfirmCode('');
      setShowDisableMfa(false);
      setMfaDisablePassword('');
      setMfaDisableCode('');
      setConfirmRemoveId(null);
      setRenamingId(null);
      void loadSecurityState();
    }
  }, [open]);

  if (!open) return null;

  const handleStartMfaEnroll = async () => {
    setMfaBusy(true);
    try {
      const data = await api.enrollMfa();
      setMfaEnrollData(data);
      setMfaConfirmCode('');
    } catch (err: any) {
      addToast('MFA Error', err.message || 'Could not start MFA enrollment.', 'error');
    } finally {
      setMfaBusy(false);
    }
  };

  const handleConfirmMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaConfirmCode.trim()) return;
    setMfaBusy(true);
    try {
      await api.confirmMfa(mfaConfirmCode.trim());
      setMfaEnabled(true);
      setMfaEnrollData(null);
      setMfaConfirmCode('');
      addToast('MFA Enabled', 'Authenticator app two-factor authentication is now active.', 'success');
    } catch (err: any) {
      addToast('Verification Failed', err.message || 'Invalid authenticator code.', 'error');
    } finally {
      setMfaBusy(false);
    }
  };

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaDisablePassword) return;
    setMfaBusy(true);
    try {
      await api.disableMfa(mfaDisablePassword, mfaDisableCode);
      setMfaEnabled(false);
      setShowDisableMfa(false);
      setMfaDisablePassword('');
      setMfaDisableCode('');
      addToast('MFA Disabled', 'Two-factor authentication has been turned off.', 'info');
    } catch (err: any) {
      addToast('Disable Failed', err.message || 'Could not verify password or code.', 'error');
    } finally {
      setMfaBusy(false);
    }
  };

  const handleRegisterPasskey = async () => {
    if (!supportsPasskeys) {
      addToast('Unsupported Browser', 'WebAuthn passkeys are not supported in this browser.', 'error');
      return;
    }
    setPasskeyBusy(true);
    try {
      const init = await api.getPasskeyRegisterOptions();
      const attestation = await startRegistration(init.options);
      await api.verifyPasskeyRegistration({
        challenge_id: init.challenge_id,
        device_name: newPasskeyName.trim() || 'Passkey',
        response: attestation,
      });
      setNewPasskeyName('');
      addToast('Passkey Registered', 'Your passkey is ready for sign-in and biometric verification.', 'success');
      await loadSecurityState();
    } catch (err: any) {
      const msg =
        err?.name === 'NotAllowedError'
          ? 'Passkey registration was cancelled or timed out.'
          : err?.name === 'InvalidStateError'
            ? 'This authenticator is already registered to your account.'
            : err?.message || 'Unable to register passkey.';
      addToast('Passkey Registration', msg, 'error');
    } finally {
      setPasskeyBusy(false);
    }
  };

  const handleRenamePasskey = async (id: string) => {
    if (!renameValue.trim()) return;
    setPasskeyBusy(true);
    try {
      await api.renamePasskey(id, renameValue.trim());
      setRenamingId(null);
      setRenameValue('');
      addToast('Passkey Renamed', 'Passkey label updated.', 'success');
      await loadSecurityState();
    } catch (err: any) {
      addToast('Rename Failed', err.message || 'Could not rename passkey.', 'error');
    } finally {
      setPasskeyBusy(false);
    }
  };

  const handleRemovePasskey = async (id: string) => {
    setPasskeyBusy(true);
    try {
      await api.revokePasskey(id);
      setConfirmRemoveId(null);
      addToast('Passkey Removed', 'The passkey has been revoked from your account.', 'info');
      await loadSecurityState();
    } catch (err: any) {
      addToast('Remove Failed', err.message || 'Could not remove passkey.', 'error');
    } finally {
      setPasskeyBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl glass-panel-elevated border border-slate-200/80 dark:border-slate-700/70 shadow-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center">
              <ShieldCheck size={17} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Account Security: MFA &amp; Passkeys
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {currentUser?.email || 'Manage two-factor authentication and WebAuthn passkeys'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close security settings"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
          {loading && (
            <div className="text-xs text-slate-500 dark:text-slate-400">Loading security settings...</div>
          )}

          {/* Section 1: Authenticator App MFA */}
          <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone size={16} className="text-violet-500" />
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Authenticator App (TOTP MFA)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Require a 6-digit code from Google Authenticator, Authy, or 1Password on sign-in.
                  </p>
                </div>
              </div>
              {mfaEnabled ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 size={11} />
                  Enabled
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  Not enabled
                </span>
              )}
            </div>

            {!mfaEnabled && !mfaEnrollData && (
              <button
                type="button"
                disabled={mfaBusy}
                onClick={handleStartMfaEnroll}
                className="px-3.5 py-2 rounded-lg text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white disabled:opacity-50 cursor-pointer"
              >
                {mfaBusy ? 'Generating QR...' : 'Enable Authenticator MFA'}
              </button>
            )}

            {mfaEnrollData && (
              <form onSubmit={handleConfirmMfa} className="p-3.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <img
                    src={mfaEnrollData.qr_code_data_url}
                    alt="MFA QR Code"
                    className="w-36 h-36 rounded-lg border border-slate-200 bg-white p-1.5 shrink-0"
                  />
                  <div className="space-y-2 text-xs flex-1 min-w-0">
                    <p className="font-medium text-slate-800 dark:text-slate-200">
                      1. Scan this QR code in your authenticator app.
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Or enter the manual setup key:
                    </p>
                    <div className="flex items-center gap-2">
                      <code className="px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-900 font-mono text-[11px] break-all">
                        {mfaEnrollData.secret}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(mfaEnrollData.secret);
                          addToast('Copied', 'MFA setup key copied.', 'info');
                        }}
                        className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        title="Copy setup key"
                        aria-label="Copy MFA setup key"
                      >
                        <Copy size={12} />
                      </button>
                    </div>
                    <div className="pt-1">
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        2. Enter 6-digit verification code
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          required
                          value={mfaConfirmCode}
                          onChange={(e) => setMfaConfirmCode(e.target.value)}
                          placeholder="000000"
                          className="w-32 px-3 py-1.5 text-xs font-mono tracking-widest rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                        />
                        <button
                          type="submit"
                          disabled={mfaBusy}
                          className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 cursor-pointer"
                        >
                          {mfaBusy ? 'Verifying...' : 'Verify & Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setMfaEnrollData(null)}
                          className="px-2.5 py-1.5 rounded-lg text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </form>
            )}

            {mfaEnabled && !showDisableMfa && (
              <button
                type="button"
                onClick={() => setShowDisableMfa(true)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
              >
                Disable MFA
              </button>
            )}

            {mfaEnabled && showDisableMfa && (
              <form onSubmit={handleDisableMfa} className="p-3.5 rounded-xl bg-white dark:bg-slate-950 border border-rose-200 dark:border-rose-900/60 space-y-2.5 text-xs">
                <p className="font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                  <Lock size={12} />
                  <span>Confirm your password to disable MFA</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="password"
                    required
                    value={mfaDisablePassword}
                    onChange={(e) => setMfaDisablePassword(e.target.value)}
                    placeholder="Current password"
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={mfaDisableCode}
                    onChange={(e) => setMfaDisableCode(e.target.value)}
                    placeholder="Authenticator code (optional)"
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={mfaBusy}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium disabled:opacity-50 cursor-pointer"
                  >
                    {mfaBusy ? 'Disabling...' : 'Confirm Disable MFA'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDisableMfa(false)}
                    className="px-3 py-1.5 rounded-lg text-slate-500 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Section 2: WebAuthn Passkeys */}
          <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Fingerprint size={16} className="text-violet-500" />
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Passkeys (Windows Hello, Touch ID &amp; Security Keys)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Passwordless cryptographic sign-in and biometric signing verification.
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-medium text-slate-500">
                {passkeys.length} registered
              </span>
            </div>

            {!supportsPasskeys && (
              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-300">
                WebAuthn passkeys are not supported by your current browser or non-HTTPS context.
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newPasskeyName}
                disabled={!supportsPasskeys || passkeyBusy}
                onChange={(e) => setNewPasskeyName(e.target.value)}
                placeholder="Passkey label (e.g. MacBook Touch ID, Windows Hello)"
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
              />
              <button
                type="button"
                disabled={!supportsPasskeys || passkeyBusy}
                onClick={handleRegisterPasskey}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white disabled:opacity-50 cursor-pointer"
              >
                <KeyRound size={13} />
                <span>{passkeyBusy ? 'Waiting for device...' : 'Register Passkey'}</span>
              </button>
            </div>

            {passkeys.length === 0 ? (
              <div className="p-4 text-center rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                No passkeys registered yet.
              </div>
            ) : (
              <div className="space-y-2">
                {passkeys.map((pk) => (
                  <div
                    key={pk.id}
                    className="p-3 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      {renamingId === pk.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => handleRenamePasskey(pk.id)}
                            className="px-2 py-1 rounded bg-violet-600 text-white text-[11px] cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingId(null)}
                            className="px-2 py-1 text-[11px] text-slate-500 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span>{pk.device_name || 'Passkey'}</span>
                          {pk.backed_up && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-violet-500/10 text-violet-600 dark:text-violet-300">
                              Synced
                            </span>
                          )}
                        </div>
                      )}
                      <div className="text-[11px] text-slate-500">
                        Added {pk.created_at ? new Date(pk.created_at).toLocaleDateString() : '—'}
                        {pk.last_used_at ? ` · Last used ${new Date(pk.last_used_at).toLocaleDateString()}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {renamingId !== pk.id && (
                        <button
                          type="button"
                          disabled={passkeyBusy}
                          onClick={() => {
                            setRenamingId(pk.id);
                            setRenameValue(pk.device_name || 'Passkey');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Edit3 size={11} />
                          <span>Rename</span>
                        </button>
                      )}
                      {confirmRemoveId === pk.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={passkeyBusy}
                            onClick={() => handleRemovePasskey(pk.id)}
                            className="px-2.5 py-1 rounded bg-rose-600 text-white text-[11px] font-medium cursor-pointer"
                          >
                            Confirm Remove
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(null)}
                            className="px-2 py-1 text-[11px] text-slate-500 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={passkeyBusy}
                          onClick={() => setConfirmRemoveId(pk.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-[11px] cursor-pointer"
                        >
                          <Trash2 size={11} />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
