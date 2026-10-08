import { describe, expect, it } from 'vitest';
import { PACKAGE_NAME } from './index.js';

describe('@gateway/auth', () => {
  it('builds and exports its identity', () => {
    expect(PACKAGE_NAME).toBe('@gateway/auth');
  });
});
