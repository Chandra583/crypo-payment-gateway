import { describe, expect, it } from 'vitest';
import { PACKAGE_NAME } from './index.js';

describe('@gateway/api-contract', () => {
  it('builds and exports its identity', () => {
    expect(PACKAGE_NAME).toBe('@gateway/api-contract');
  });
});
