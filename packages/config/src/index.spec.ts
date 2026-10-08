import { describe, expect, it } from 'vitest';
import { PACKAGE_NAME } from './index';

describe('@gateway/config', () => {
  it('builds and exports its identity', () => {
    expect(PACKAGE_NAME).toBe('@gateway/config');
  });
});
