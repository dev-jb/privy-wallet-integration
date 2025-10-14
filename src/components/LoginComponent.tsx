import React, { useState } from 'react';
import { usePrivy } from '@privy-io/react-auth';

export function LoginComponent() {
  const { login } = usePrivy();
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    setIsLoading(true);
    try {
      await login();
    } catch (error) {
      console.error('Email login failed:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleMetaMaskLogin = async () => {
    setIsLoading(true);
    try {
      await login();
    } catch (error) {
      console.error('MetaMask login failed:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setIsLoading(true);
    try {
      await login();
    } catch (error) {
      console.error('Google login failed:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-card">
        <div className="login-header">
          <h1>Welcome to Privy Auth</h1>
          <p>Connect your wallet or sign in with email to get started</p>
        </div>

        <div className="login-methods">
          {/* MetaMask Login */}
          <button
            className="login-button metamask-button"
            onClick={handleMetaMaskLogin}
            disabled={isLoading}
          >
            <div className="button-content">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path d="M21.5 2L12.5 8.5L14.5 12L21.5 2Z" fill="#E2761B" />
                <path d="M2.5 2L11.5 8.5L9.5 12L2.5 2Z" fill="#E4761B" />
                <path
                  d="M18.5 17.5L15.5 21L20.5 22L22.5 17.5L18.5 17.5Z"
                  fill="#E4761B"
                />
                <path
                  d="M5.5 17.5L2.5 22L7.5 21L9.5 17.5L5.5 17.5Z"
                  fill="#E4761B"
                />
                <path
                  d="M12.5 15L14.5 12L9.5 12L11.5 15L12.5 15Z"
                  fill="#E4761B"
                />
                <path
                  d="M12.5 15L11.5 15L12.5 18L13.5 15L12.5 15Z"
                  fill="#D7C1B3"
                />
                <path
                  d="M12.5 15L13.5 15L12.5 18L11.5 15L12.5 15Z"
                  fill="#D7C1B3"
                />
              </svg>
              <span>Connect MetaMask</span>
            </div>
          </button>

          {/* Google Login */}
          <button
            className="login-button google-button"
            onClick={handleGoogleLogin}
            disabled={isLoading}
          >
            <div className="button-content">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  fill="#4285F4"
                />
                <path
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  fill="#34A853"
                />
                <path
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  fill="#EA4335"
                />
              </svg>
              <span>Continue with Google</span>
            </div>
          </button>

          {/* Divider */}
          <div className="divider">
            <span>or</span>
          </div>

          {/* Email Login */}
          <form onSubmit={handleEmailLogin} className="email-form">
            <div className="input-group">
              <input
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="email-input"
              />
              <button
                type="submit"
                disabled={isLoading || !email}
                className="login-button email-button"
              >
                {isLoading ? 'Signing in...' : 'Sign in with Email'}
              </button>
            </div>
          </form>
        </div>

        <div className="login-footer">
          <p>
            By connecting, you agree to our{' '}
            <a href="/terms" className="link">
              Terms of Service
            </a>{' '}
            and{' '}
            <a href="/privacy" className="link">
              Privacy Policy
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
