import React from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { LoginComponent } from './LoginComponent';
import { Dashboard } from './Dashboard';

export function AuthApp() {
  const { ready, authenticated } = usePrivy();

  // Show loading state while Privy is initializing
  if (!ready) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div>
        <p>Loading...</p>
      </div>
    );
  }

  // Show login component if user is not authenticated
  if (!authenticated) {
    return <LoginComponent />;
  }

  // Show dashboard if user is authenticated
  return <Dashboard />;
}
