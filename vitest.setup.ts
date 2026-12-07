import 'reflect-metadata';
import { expect } from 'vitest';

// The three jest-extended matchers the specs use.
expect.extend({
  toBeString(received: unknown) {
    return {
      pass: typeof received === 'string' || received instanceof String,
      message: () => `expected ${this.utils.printReceived(received)} to be a string`,
    };
  },
  toBeArrayOfSize(received: unknown, size: number) {
    return {
      pass: Array.isArray(received) && received.length === size,
      message: () =>
        `expected ${this.utils.printReceived(received)} to be an array of size ${size}`,
    };
  },
  toIncludeSameMembers(received: unknown, expected: unknown[]) {
    const rest = Array.isArray(received) ? [...received] : [];
    const pass =
      Array.isArray(received) &&
      received.length === expected.length &&
      expected.every((item) => {
        const index = rest.findIndex((one) => this.equals(one, item));
        return index !== -1 && rest.splice(index, 1).length === 1;
      });
    return {
      pass,
      message: () =>
        `expected ${this.utils.printReceived(received)} to include the same members as ` +
        this.utils.printExpected(expected),
    };
  },
});

declare module 'vitest' {
  interface Matchers<
    R extends void | Promise<void> = void | Promise<void>,
    // tslint:disable-next-line:no-unused
    T = unknown,
  > {
    toBeString(): R;
    toBeArrayOfSize(size: number): R;
    toIncludeSameMembers(expected: unknown[]): R;
  }
}
