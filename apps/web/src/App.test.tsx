import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

describe('App M0 foundation shell', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders ready badge when API health endpoint succeeds', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: 'ok',
          db: 'ok',
          service: 'life-tracker-api',
          version: '0.1.0',
          timestamp: '2026-12-20T06:00:00.000Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(<App />);

    expect(screen.getByRole('heading', { name: 'Life Tracker' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('API & DB Ready')).toBeInTheDocument();
    });
  });

  it('renders offline state gracefully when API is unreachable', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network down'));

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('API Offline')).toBeInTheDocument();
    });
    expect(screen.getByText(/Network down/)).toBeInTheDocument();
  });
});
