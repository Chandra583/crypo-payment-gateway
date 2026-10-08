import { describe, expect, it } from 'vitest';
import { PACKAGE_NAME } from './index.js';

describe('@gateway/ledger', () => {
  it('builds and exports its identity', () => {
    expect(PACKAGE_NAME).toBe('@gateway/ledger');
  });
});
