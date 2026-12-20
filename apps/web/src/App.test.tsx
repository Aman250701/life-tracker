import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App';

describe('App M1 routing and auth gate', () => {
  afterEach(() => {
    sessionStorage.clear();
  });

  it('redirects unauthenticated visitors to the sign-in screen', async () => {
    window.history.pushState({}, '', '/');
    render(<App />);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Sign in to Life Tracker' }),
      ).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Username')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
  });

  it('renders account creation screen at /signup', async () => {
    window.history.pushState({}, '', '/signup');
    render(<App />);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Create your Life Tracker account' }),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByText(/separate from your zero-knowledge Vault Passphrase/i),
    ).toBeInTheDocument();
  });
});
