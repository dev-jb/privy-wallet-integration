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
