import { usePrivy } from '@privy-io/react-auth';
import { Dashboard } from './Dashboard';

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
  return <Dashboard />;
}
