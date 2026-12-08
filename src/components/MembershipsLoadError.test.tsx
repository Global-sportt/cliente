/** @vitest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MembershipsLoadError } from './MembershipsLoadError';

describe('MembershipsLoadError', () => {
  it('llama onRetry al pulsar Reintentar', () => {
    const onRetry = vi.fn();
    render(<MembershipsLoadError onRetry={onRetry} />);
    fireEvent.click(screen.getByRole('button', { name: /reintentar/i }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});