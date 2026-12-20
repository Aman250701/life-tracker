import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MarkdownPreview } from './MarkdownPreview';

describe('MarkdownPreview XSS safety', () => {
  it('renders safe markdown and strips script tags and event handlers', () => {
    const { container } = render(
      <MarkdownPreview
        content={'# Title\n\nSafe **bold** text.\n\n<script>alert(1)</script>\n\n<img src="x" onerror="alert(2)" />'}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Title' })).toBeInTheDocument();
    expect(screen.getByText('bold')).toBeInTheDocument();
    expect(container.querySelector('script')).toBeNull();
    expect(container.innerHTML).not.toContain('onerror');
    expect(container.innerHTML).not.toContain('alert(');
  });
});
