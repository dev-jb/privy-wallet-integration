import { usePrivy } from '@privy-io/react-auth';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Dashboard } from './Dashboard';
import { OnrampSuccess } from './OnrampSuccess';
import { OnrampPage } from './OnrampPage';
import { OfframpPage } from './OfframpPage';
import { EstimationPage } from './EstimationPage';

export function AuthApp() {
  const { ready, authenticated, login } = usePrivy();

  // Show loading state while Privy is initializing
  if (!ready) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div>
        <p>Loading...</p>
      </div>
    );
  }

  // Show login prompt if user is not authenticated
  if (!authenticated) {
    return (
      <div className="login-container">
        <div className="login-card">
          <div className="login-header">
            <h1>Welcome to Privy Auth</h1>
            <p>Connect your wallet or sign in to get started</p>
          </div>
          <button onClick={login} className="login-button">
            Sign In
          </button>
        </div>
      </div>
    );
  }

  // Show dashboard if user is authenticated
  return (
    <Routes>
      <Route path="/" element={<Dashboard />} />
      <Route path="/onramp" element={<OnrampPage />} />
      <Route path="/offramp" element={<OfframpPage />} />
      <Route path="/estimation" element={<EstimationPage />} />
      <Route path="/success" element={<OnrampSuccess />} />
      <Route path="/failed" element={<Navigate to="/" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
