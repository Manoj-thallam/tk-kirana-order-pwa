import React, {useEffect, useState} from 'react';
import {STORE_INFO} from '../types/store';

const SPLASH_SESSION_KEY = 'tk_kirana_splash_seen_v1';

export const SplashScreen: React.FC = () => {
  const [visible, setVisible] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1';
    } catch {
      return false;
    }
  });
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!visible) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const fadeDelay = prefersReduced ? 350 : 900;
    const hideDelay = prefersReduced ? 450 : 1200;

    const fadeTimer = window.setTimeout(() => setFading(true), fadeDelay);
    const hideTimer = window.setTimeout(() => {
      setVisible(false);
      try {
        sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
      } catch {
        // Ignore storage errors
      }
    }, hideDelay);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [visible]);

  const dismissNow = () => {
    setFading(true);
    window.setTimeout(() => {
      setVisible(false);
      try {
        sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
      } catch {
        // Ignore
      }
    }, 150);
  };

  if (!visible) return null;

  return (
    <div
      onClick={dismissNow}
      role="status"
      aria-label={`${STORE_INFO.enName} — ${STORE_INFO.teName}`}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#15803D] text-white px-6 text-center transition-opacity duration-300 ease-out cursor-pointer ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="w-20 h-20 rounded-3xl bg-white/15 border border-white/25 flex items-center justify-center mb-6 shadow-xl">
        <span className="text-3xl font-extrabold tracking-tight text-white">
          TK
        </span>
      </div>

      <p className="text-xl sm:text-2xl font-extrabold leading-snug max-w-md [text-wrap:balance]">
        {STORE_INFO.teName}
      </p>
      <p className="text-sm sm:text-base font-semibold text-emerald-100 mt-2 max-w-md [text-wrap:balance]">
        {STORE_INFO.enName}
      </p>

      <div className="mt-8 w-24 h-1 rounded-full bg-white/20 overflow-hidden">
        <div className="h-full w-full bg-emerald-200 origin-left animate-pulse" />
      </div>
    </div>
  );
};
