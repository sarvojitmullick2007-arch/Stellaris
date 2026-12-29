import React, { useEffect, useState } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import CinematicNightSky from '../components/CinematicNightSky';
import { api } from '../api/client';

function StellarisEmblem({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <circle cx="14" cy="14" r="10.5" stroke="rgba(226, 232, 240, 0.55)" strokeWidth="0.9" />
      <path d="M14 4.5 L15.6 12.4 L23.5 14 L15.6 15.6 L14 23.5 L12.4 15.6 L4.5 14 L12.4 12.4 Z" fill="#f8fafc" fillOpacity="0.92" />
    </svg>
  );
}

export default function AuthScreen({ onBack, onAuthenticated }) {
  const [step, setStep] = useState('email'); // 'email' | 'verify'
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [previewCode, setPreviewCode] = useState('');
  const [deliveryMode, setDeliveryMode] = useState('');
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const isValidEmail = (val) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val.trim());

  const handleRequestOtp = async (e) => {
    if (e) e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!isValidEmail(cleaned)) {
      setError('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    setError('');
    setMessage('');
    try {
      const res = await api.requestOtp(cleaned);
      setEmail(cleaned);
      setDeliveryMode(res.delivery_mode || '');
      setPreviewCode(res.preview_code || '');
      setMessage(res.message || `Verification code sent to ${cleaned}.`);
      setCooldown(res.cooldown_seconds || 30);
      setStep('verify');
      setCode('');
    } catch (err) {
      setError(err.message || 'Unable to send verification code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const cleanedCode = code.trim();
    if (!/^\d{4,12}$/.test(cleanedCode)) {
      setError('Please enter the numeric verification code.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await api.verifyOtp(email, cleanedCode);
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err.message || 'Verification failed. Please check the code and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-viewport view-fade">
      <CinematicNightSky intensity="subtle" />

      <button className="auth-back-btn" onClick={onBack}>
        <ArrowLeft size={14} />
        <span>Back</span>
      </button>

      <div className="auth-card">
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <StellarisEmblem size={30} />
        </div>
        <h1 className="auth-card-brand">STELLARIS</h1>
        <p className="auth-card-tagline">Your journey to the stars begins here.</p>

        {step === 'email' ? (
          <form className="auth-form" onSubmit={handleRequestOtp} noValidate>
            <div>
              <label className="auth-label" htmlFor="stellar-auth-email">
                Email Address
              </label>
              <input
                id="stellar-auth-email"
                type="email"
                className="auth-input"
                placeholder="observer@example.com"
                autoComplete="email"
                autoFocus
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError('');
                }}
                style={{ marginTop: 8 }}
                required
              />
            </div>

            {error && <div className="auth-feedback auth-error">{error}</div>}

            <button
              type="submit"
              className="stellar-cta-btn"
              style={{ width: '100%', justifyContent: 'center', marginTop: 10 }}
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 size={14} className="spin" />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <span>Continue</span>
                  <span className="arrow" aria-hidden="true">→</span>
                </>
              )}
            </button>
          </form>
        ) : (
          <form className="auth-form" onSubmit={handleVerifyOtp} noValidate>
            {message && <div className="auth-feedback auth-success">{message}</div>}

            {deliveryMode === 'local_preview' && previewCode && (
              <div
                className="auth-feedback"
                style={{
                  background: 'rgba(139, 92, 246, 0.12)',
                  border: '1px solid rgba(167, 139, 250, 0.35)',
                  color: '#e9d5ff',
                }}
              >
                <div style={{ fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase', opacity: 0.85 }}>
                  Local Dev Preview Code
                </div>
                <div className="mono" style={{ fontSize: 19, fontWeight: 600, letterSpacing: '0.28em', marginTop: 4 }}>
                  {previewCode}
                </div>
              </div>
            )}

            <div>
              <label className="auth-label" htmlFor="stellar-auth-code">
                Verification Code
              </label>
              <input
                id="stellar-auth-code"
                type="text"
                inputMode="numeric"
                maxLength={12}
                className="auth-input auth-otp-input"
                placeholder="000000"
                autoComplete="one-time-code"
                autoFocus
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, ''));
                  if (error) setError('');
                }}
                style={{ marginTop: 8 }}
                required
              />
            </div>

            {error && <div className="auth-feedback auth-error">{error}</div>}

            <button
              type="submit"
              className="stellar-cta-btn"
              style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 size={14} className="spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <>
                  <span>Verify &amp; Enter</span>
                  <span className="arrow" aria-hidden="true">→</span>
                </>
              )}
            </button>

            <div className="auth-links">
              <button
                type="button"
                className="auth-link-btn"
                onClick={() => {
                  setStep('email');
                  setError('');
                  setMessage('');
                  setPreviewCode('');
                }}
              >
                Change email
              </button>
              <button
                type="button"
                className="auth-link-btn"
                disabled={cooldown > 0 || loading}
                onClick={() => handleRequestOtp()}
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
