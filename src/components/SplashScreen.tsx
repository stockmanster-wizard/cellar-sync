/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AuthUser } from '../types/auth';
import { authService } from '../services/authService';
import { Wine, AlertCircle, X, Mail, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { HeroBackground } from './ui/HeroBackground';

interface SplashScreenProps {
  onAuthenticated: (user: AuthUser) => void;
}

type EmailAuthMode = 'signin' | 'signup' | 'reset';

export const SplashScreen: React.FC<SplashScreenProps> = ({ onAuthenticated }) => {
  const [loadingProvider, setLoadingProvider] = useState<'google' | 'email' | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Email & Password Modal State
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [emailMode, setEmailMode] = useState<EmailAuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [resetSuccessMessage, setResetSuccessMessage] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    try {
      setAuthError(null);
      setLoadingProvider('google');
      const user = await authService.signInWithGoogle();
      onAuthenticated(user);
    } catch (e: any) {
      setAuthError(e?.message || 'Unable to sign in with Google. Please try again.');
    } finally {
      setLoadingProvider(null);
    }
  };

  const handleOpenEmailModal = (initialMode: EmailAuthMode = 'signin') => {
    setAuthError(null);
    setModalError(null);
    setResetSuccessMessage(null);
    setEmailMode(initialMode);
    setIsEmailModalOpen(true);
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setResetSuccessMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setModalError('Please enter a valid email address.');
      return;
    }

    if (emailMode === 'reset') {
      try {
        setLoadingProvider('email');
        await authService.resetPassword(trimmedEmail);
        setResetSuccessMessage(`Password reset link sent to ${trimmedEmail}. Check your inbox.`);
      } catch (err: any) {
        setModalError(err?.message || 'Unable to send password reset email.');
      } finally {
        setLoadingProvider(null);
      }
      return;
    }

    if (!password || password.length < 6) {
      setModalError('Password must be at least 6 characters long.');
      return;
    }

    if (emailMode === 'signup' && !displayName.trim()) {
      setModalError('Please enter your name to create your account.');
      return;
    }

    try {
      setLoadingProvider('email');
      const user =
        emailMode === 'signup'
          ? await authService.registerWithEmail(trimmedEmail, password, displayName.trim())
          : await authService.signInWithEmail(trimmedEmail, password);

      setIsEmailModalOpen(false);
      onAuthenticated(user);
    } catch (err: any) {
      setModalError(err?.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setLoadingProvider(null);
    }
  };

  return (
    <HeroBackground imageSrc="/assets/cellar-bg.jpg">
      {/* Top Brand Bar */}
      <header className="relative z-10 max-w-xl w-full mx-auto flex items-center justify-start pt-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#6B1D2A] border border-white/15 flex items-center justify-center shadow-lg">
            <Wine className="w-5 h-5 text-white" />
          </div>
          <span className="font-serif text-xl font-semibold tracking-tight text-white block leading-none">
            CellarSync
          </span>
        </div>
      </header>

      {/* Lower-Half Left-Aligned Editorial Headline & Sign-In Actions */}
      <main className="relative z-10 max-w-xl w-full mx-auto mt-auto pt-32 sm:pt-40 pb-8 flex flex-col items-start text-left">
        <h1 className="text-4xl sm:text-5xl font-serif font-semibold text-white tracking-tight leading-[1.08] mb-3 max-w-md drop-shadow-sm">
          Every vintage, accounted for.
        </h1>
        <p className="text-sm sm:text-base text-stone-200 leading-relaxed max-w-md mb-7">
          Map your racks bottle by bottle, scan labels in seconds, and keep a clear record of what is ready to open.
        </p>

        {/* Inline Non-Blocking Auth Feedback Banner */}
        {authError && (
          <div
            role="alert"
            className="w-full max-w-sm mb-4 p-3 rounded-2xl bg-[#1A1917]/95 border border-[#8A2B3B] text-left flex items-start gap-2.5 shadow-xl animate-in fade-in duration-150"
          >
            <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
            <span className="text-xs text-stone-100 leading-snug flex-1">{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="text-stone-300 hover:text-white p-0.5 rounded-lg transition-colors cursor-pointer"
              aria-label="Dismiss sign-in notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Primary Sign-In Action Stack */}
        <div className="w-full max-w-sm space-y-3">
          {/* Primary Claret CTA: Continue with Email */}
          <button
            type="button"
            onClick={() => handleOpenEmailModal('signin')}
            disabled={loadingProvider !== null}
            className="w-full min-h-12 px-4 bg-[#6B1D2A] hover:bg-[#521520] text-white font-semibold text-sm rounded-2xl shadow-xl transition-colors flex items-center justify-center gap-3 cursor-pointer active:scale-98 disabled:opacity-60 whitespace-nowrap"
          >
            <Mail className="w-4 h-4 text-white/90 shrink-0" />
            <span>Continue with Email</span>
          </button>

          {/* Secondary Light CTA: Continue with Google */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loadingProvider !== null}
            className="w-full min-h-12 px-4 bg-[#FDFCFA] hover:bg-[#F5F4F0] text-[#1A1917] font-semibold text-sm rounded-2xl shadow-xl transition-colors flex items-center justify-center gap-3 cursor-pointer active:scale-98 disabled:opacity-60 whitespace-nowrap"
          >
            {loadingProvider === 'google' ? (
              <span className="inline-block w-4 h-4 border-2 border-[#1A1917] border-t-transparent rounded-full animate-spin" />
            ) : (
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
            )}
            <span>Continue with Google</span>
          </button>
        </div>
      </main>

      {/* Firebase Email & Password Authentication Modal */}
      {isEmailModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop Scrim */}
          <div
            className="fixed inset-0 bg-[#1A1917]/75 animate-in fade-in duration-200"
            onClick={() => !loadingProvider && setIsEmailModalOpen(false)}
          />

          {/* Modal Card */}
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="email-modal-title"
            className="relative w-full max-w-sm bg-[#FDFCFA] border border-[#E4E1D8] rounded-3xl p-6 text-[#1A1917] shadow-2xl z-10 animate-in fade-in zoom-in-95 duration-200"
          >
            {/* Close Button */}
            <button
              type="button"
              onClick={() => setIsEmailModalOpen(false)}
              disabled={loadingProvider !== null}
              className="absolute top-4 right-4 min-h-10 min-w-10 flex items-center justify-center text-[#57534E] hover:text-[#1A1917] rounded-full hover:bg-[#F5F4F0] transition-colors cursor-pointer"
              aria-label="Close email sign-in dialog"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Left-Aligned Modal Header */}
            <div className="text-left pr-8 mb-5">
              <h2 id="email-modal-title" className="text-xl font-serif font-semibold text-[#1A1917] tracking-tight">
                {emailMode === 'signin'
                  ? 'Sign in with Email'
                  : emailMode === 'signup'
                  ? 'Create Cellar Account'
                  : 'Reset Password'}
              </h2>
              <p className="text-xs text-[#57534E] mt-1 leading-relaxed">
                {emailMode === 'signin'
                  ? 'Enter your email and password to open your cellar.'
                  : emailMode === 'signup'
                  ? 'Register with your email to start tracking your collection.'
                  : 'Enter your email and we will send you a password reset link.'}
              </p>
            </div>

            {/* Segmented Mode Switcher (Sign In / Create Account) */}
            {emailMode !== 'reset' && (
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F5F4F0] border border-[#E4E1D8] rounded-xl mb-4">
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode('signin');
                    setModalError(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    emailMode === 'signin'
                      ? 'bg-[#FDFCFA] text-[#1A1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1A1917]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode('signup');
                    setModalError(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    emailMode === 'signup'
                      ? 'bg-[#FDFCFA] text-[#1A1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1A1917]'
                  }`}
                >
                  Create Account
                </button>
              </div>
            )}

            {/* Error Banner */}
            {modalError && (
              <div className="mb-4 p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2 text-left">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{modalError}</span>
              </div>
            )}

            {/* Password Reset Confirmation Banner */}
            {resetSuccessMessage && (
              <div className="mb-4 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2 text-left">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>{resetSuccessMessage}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleEmailSubmit} className="space-y-3.5 text-left">
              {emailMode === 'signup' && (
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name"
                    autoComplete="name"
                    className="w-full h-11 px-3 text-base sm:text-sm bg-white border border-[#E4E1D8] rounded-xl text-[#1A1917] placeholder:text-[#57534E]/60 focus:outline-none focus:border-[#6B1D2A] focus:ring-2 focus:ring-[#6B1D2A]/15 transition-colors"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="w-full h-11 px-3 text-base sm:text-sm bg-white border border-[#E4E1D8] rounded-xl text-[#1A1917] placeholder:text-[#57534E]/60 focus:outline-none focus:border-[#6B1D2A] focus:ring-2 focus:ring-[#6B1D2A]/15 transition-colors"
                />
              </div>

              {emailMode !== 'reset' && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-[#57534E]">
                      Password
                    </label>
                    {emailMode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setEmailMode('reset');
                          setModalError(null);
                          setResetSuccessMessage(null);
                        }}
                        className="text-xs font-medium text-[#6B1D2A] hover:text-[#521520] transition-colors cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={emailMode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                      autoComplete={emailMode === 'signup' ? 'new-password' : 'current-password'}
                      className="w-full h-11 pl-3 pr-10 text-base sm:text-sm bg-white border border-[#E4E1D8] rounded-xl text-[#1A1917] placeholder:text-[#57534E]/60 focus:outline-none focus:border-[#6B1D2A] focus:ring-2 focus:ring-[#6B1D2A]/15 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#57534E] hover:text-[#1A1917] p-1.5 cursor-pointer"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              <div className="pt-2 space-y-2">
                <button
                  type="submit"
                  disabled={loadingProvider !== null}
                  className="w-full min-h-11 bg-[#6B1D2A] hover:bg-[#521520] text-white font-semibold text-sm rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer active:scale-98 disabled:opacity-60"
                >
                  {loadingProvider === 'email' ? (
                    <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <span>
                      {emailMode === 'signin'
                        ? 'Sign In'
                        : emailMode === 'signup'
                        ? 'Create Account'
                        : 'Send Reset Link'}
                    </span>
                  )}
                </button>

                {emailMode === 'reset' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEmailMode('signin');
                      setModalError(null);
                      setResetSuccessMessage(null);
                    }}
                    disabled={loadingProvider !== null}
                    className="w-full min-h-9 text-[#57534E] hover:text-[#1A1917] text-xs font-medium transition-colors cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsEmailModalOpen(false)}
                    disabled={loadingProvider !== null}
                    className="w-full min-h-9 text-[#57534E] hover:text-[#1A1917] text-xs font-medium transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </HeroBackground>
  );
};
