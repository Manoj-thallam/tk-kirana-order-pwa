import React, {useState} from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Lock,
  MessageCircle,
  ShieldCheck,
  X,
} from 'lucide-react';
import {STORE_INFO} from '../types/store';
import {buildWhatsAppOtpUrl} from '../utils/storage';

interface AdminAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: () => void;
  adminPin: string;
  onUpdateAdminPin: (newPin: string) => Promise<void>;
}

type AuthStep =
  | 'login'
  | 'forgot_options'
  | 'master_code'
  | 'whatsapp_otp'
  | 'reset_pin';

export const AdminAuthModal: React.FC<AdminAuthModalProps> = ({
  isOpen,
  onClose,
  onAuthenticated,
  adminPin,
  onUpdateAdminPin,
}) => {
  const [step, setStep] = useState<AuthStep>('login');
  const [pinInput, setPinInput] = useState('');
  const [masterInput, setMasterInput] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const resetAllState = () => {
    setStep('login');
    setPinInput('');
    setMasterInput('');
    setGeneratedOtp(null);
    setOtpInput('');
    setNewPin('');
    setConfirmPin('');
    setError(null);
    setSuccessMsg(null);
  };

  const handleClose = () => {
    resetAllState();
    onClose();
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pinInput.trim() === adminPin) {
      resetAllState();
      onAuthenticated();
    } else {
      setError('Incorrect 4-digit PIN. Please try again.');
      setPinInput('');
    }
  };

  const handleMasterVerify = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (masterInput.trim().toUpperCase() === STORE_INFO.masterRecoveryCode) {
      setStep('reset_pin');
      setMasterInput('');
    } else {
      setError('Invalid Master Recovery Code.');
    }
  };

  const handleGenerateOtp = () => {
    const otp = String(Math.floor(1000 + Math.random() * 9000));
    setGeneratedOtp(otp);
    setOtpInput('');
    setError(null);

    // Open WhatsApp message pre-filled to store owner's number
    const url = buildWhatsAppOtpUrl(otp);
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!generatedOtp) {
      setError('Please send the WhatsApp OTP first.');
      return;
    }
    if (otpInput.trim() === generatedOtp) {
      setStep('reset_pin');
      setOtpInput('');
      setGeneratedOtp(null);
    } else {
      setError('Verification code does not match. Check the code sent to your WhatsApp.');
    }
  };

  const handleSaveNewPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!/^\d{4}$/.test(newPin)) {
      setError('New PIN must be exactly 4 digits (0–9).');
      return;
    }
    if (newPin !== confirmPin) {
      setError('New PIN and Confirm PIN do not match.');
      return;
    }

    setSavingPin(true);
    try {
      await onUpdateAdminPin(newPin);
      setSuccessMsg('New Admin PIN synced to cloud! Opening Store Admin...');
      window.setTimeout(() => {
        resetAllState();
        onAuthenticated();
      }, 900);
    } catch {
      setError(
        'Could not save new PIN to Firebase Firestore. Please check your connection and Firestore rules.'
      );
    } finally {
      setSavingPin(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="Store Admin Login"
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-stone-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Row */}
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-2.5">
            {step !== 'login' && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep(step === 'forgot_options' ? 'login' : 'forgot_options');
                }}
                className="min-w-[36px] min-h-[36px] -ml-1 flex items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100 hover:text-stone-900 cursor-pointer"
                aria-label="Go back"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#15803D] flex items-center justify-center shrink-0">
              {step === 'reset_pin' ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <Lock className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-900">
                {step === 'login' && 'Store Admin Login'}
                {step === 'forgot_options' && 'Recover Admin PIN'}
                {step === 'master_code' && 'Master Recovery Code'}
                {step === 'whatsapp_otp' && 'WhatsApp OTP Verification'}
                {step === 'reset_pin' && 'Set New 4-Digit PIN'}
              </h2>
              <p className="text-xs text-stone-500">
                {STORE_INFO.shortName} · Owner Access
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100 hover:text-stone-900 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* STEP 1: PIN LOGIN */}
        {step === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="admin-pin-input"
                className="block text-xs font-semibold text-stone-700 mb-1.5"
              >
                Enter 4-Digit Store PIN (4 అంకెల పిన్ నమోదు చేయండి)
              </label>
              <input
                id="admin-pin-input"
                type="password"
                inputMode="numeric"
                maxLength={4}
                autoFocus
                value={pinInput}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, '').slice(0, 4);
                  setPinInput(v);
                  setError(null);
                }}
                placeholder="••••"
                className="w-full min-h-[52px] text-center tracking-[0.6em] text-2xl font-bold rounded-xl bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-emerald-700/20 tabular-nums"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={pinInput.length !== 4}
              className="w-full min-h-[46px] rounded-xl bg-[#15803D] text-white text-sm font-bold hover:bg-[#166534] disabled:bg-stone-300 disabled:text-stone-500 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              Unlock Admin Panel
            </button>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep('forgot_options');
                }}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline underline-offset-4 cursor-pointer"
              >
                Forgot PIN? (పిన్ మర్చిపోయారా?)
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: FORGOT PIN OPTIONS */}
        {step === 'forgot_options' && (
          <div className="space-y-3">
            <p className="text-xs text-stone-600 leading-relaxed">
              Choose a recovery method to reset your 4-digit Admin PIN:
            </p>

            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep('master_code');
              }}
              className="w-full text-left p-4 rounded-xl border border-stone-200 hover:border-[#15803D] hover:bg-emerald-50/40 transition-colors flex items-start gap-3 cursor-pointer"
            >
              <div className="w-9 h-9 rounded-lg bg-stone-100 text-stone-700 flex items-center justify-center shrink-0 mt-0.5">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-stone-900">
                  Option A: Master Recovery Code
                </p>
                <p className="text-xs text-stone-600 mt-0.5">
                  Enter your store’s secret master recovery code to immediately set a new PIN.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setError(null);
                setGeneratedOtp(null);
                setOtpInput('');
                setStep('whatsapp_otp');
              }}
              className="w-full text-left p-4 rounded-xl border border-stone-200 hover:border-[#15803D] hover:bg-emerald-50/40 transition-colors flex items-start gap-3 cursor-pointer"
            >
              <div className="w-9 h-9 rounded-lg bg-emerald-50 text-[#15803D] flex items-center justify-center shrink-0 mt-0.5">
                <MessageCircle className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-stone-900">
                  Option B: WhatsApp OTP Verification
                </p>
                <p className="text-xs text-stone-600 mt-0.5">
                  Send a random 4-digit OTP to your store WhatsApp ({STORE_INFO.displayPhone}) to verify and reset.
                </p>
              </div>
            </button>
          </div>
        )}

        {/* STEP 3A: MASTER RECOVERY CODE */}
        {step === 'master_code' && (
          <form onSubmit={handleMasterVerify} className="space-y-4">
            <div>
              <label
                htmlFor="master-code-input"
                className="block text-xs font-semibold text-stone-700 mb-1.5"
              >
                Enter Master Recovery Code
              </label>
              <input
                id="master-code-input"
                type="text"
                autoFocus
                value={masterInput}
                onChange={(e) => {
                  setMasterInput(e.target.value);
                  setError(null);
                }}
                placeholder="Enter secret recovery code"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm font-bold tracking-wider uppercase text-stone-900 focus:outline-none focus:bg-white focus:border-[#15803D]"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={!masterInput.trim()}
              className="w-full min-h-[46px] rounded-xl bg-[#15803D] text-white text-sm font-bold hover:bg-[#166534] disabled:bg-stone-300 disabled:text-stone-500 cursor-pointer"
            >
              Verify Master Code
            </button>
          </form>
        )}

        {/* STEP 3B: WHATSAPP OTP */}
        {step === 'whatsapp_otp' && (
          <div className="space-y-4">
            <p className="text-xs text-stone-600 leading-relaxed">
              Tap the button below to generate a 4-digit verification code and send it via WhatsApp to the registered store owner number ({STORE_INFO.displayPhone}).
            </p>

            <button
              type="button"
              onClick={handleGenerateOtp}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#15803D] text-white text-sm font-bold hover:bg-[#166534] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
              <span>
                {generatedOtp
                  ? 'Resend OTP on WhatsApp'
                  : 'Send Verification OTP on WhatsApp'}
              </span>
            </button>

            {generatedOtp && (
              <form onSubmit={handleVerifyOtp} className="space-y-3 pt-2 border-t border-stone-100">
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
                  OTP prepared for WhatsApp ({STORE_INFO.displayPhone}). Check the WhatsApp message and enter the 4-digit code below.
                </div>
                <div>
                  <label
                    htmlFor="otp-code-input"
                    className="block text-xs font-semibold text-stone-700 mb-1"
                  >
                    Enter 4-Digit WhatsApp OTP
                  </label>
                  <input
                    id="otp-code-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={otpInput}
                    onChange={(e) => {
                      setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                      setError(null);
                    }}
                    placeholder="0000"
                    className="w-full min-h-[48px] text-center tracking-[0.5em] text-xl font-bold rounded-xl bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:bg-white focus:border-[#15803D] tabular-nums"
                  />
                </div>

                {error && (
                  <p className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={otpInput.length !== 4}
                  className="w-full min-h-[44px] rounded-xl bg-stone-900 text-white text-sm font-bold hover:bg-stone-800 disabled:bg-stone-300 disabled:text-stone-500 cursor-pointer"
                >
                  Verify OTP &amp; Reset PIN
                </button>
              </form>
            )}
          </div>
        )}

        {/* STEP 4: SET NEW PIN */}
        {step === 'reset_pin' && (
          <form onSubmit={handleSaveNewPin} className="space-y-4">
            {successMsg ? (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-center gap-2.5 text-sm font-semibold text-emerald-900">
                <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0" />
                <span>{successMsg}</span>
              </div>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="reset-new-pin"
                    className="block text-xs font-semibold text-stone-700 mb-1"
                  >
                    New 4-Digit PIN
                  </label>
                  <input
                    id="reset-new-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    autoFocus
                    value={newPin}
                    onChange={(e) => {
                      setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                      setError(null);
                    }}
                    placeholder="••••"
                    className="w-full min-h-[46px] text-center tracking-[0.5em] text-xl font-bold rounded-xl bg-stone-50 border border-stone-300 focus:outline-none focus:bg-white focus:border-[#15803D] tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reset-confirm-pin"
                    className="block text-xs font-semibold text-stone-700 mb-1"
                  >
                    Confirm New 4-Digit PIN
                  </label>
                  <input
                    id="reset-confirm-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={confirmPin}
                    onChange={(e) => {
                      setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                      setError(null);
                    }}
                    placeholder="••••"
                    className="w-full min-h-[46px] text-center tracking-[0.5em] text-xl font-bold rounded-xl bg-stone-50 border border-stone-300 focus:outline-none focus:bg-white focus:border-[#15803D] tabular-nums"
                  />
                </div>

                {error && (
                  <p className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={savingPin}
                  className="w-full min-h-[46px] rounded-xl bg-[#15803D] text-white text-sm font-bold hover:bg-[#166534] disabled:bg-stone-300 disabled:text-stone-500 cursor-pointer"
                >
                  {savingPin ? 'Saving PIN...' : 'Save New PIN & Login'}
                </button>
              </>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
