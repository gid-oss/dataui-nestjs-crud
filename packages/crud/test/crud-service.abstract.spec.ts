import { BadRequestException, NotFoundException } from '@nestjs/common';

import { TestService } from './__fixture__/services';

describe('#crud', () => {
  describe('#CrudService', () => {
    let service: TestService<any>;

    beforeAll(() => {
      service = new TestService();
    });

    describe('#throwBadRequestException', () => {
      it('should throw BadRequestException', () => {
        expect(service.throwBadRequestException.bind(service, '')).toThrowError(
          BadRequestException,
        );
      });
    });

    describe('#throwNotFoundException', () => {
      it('should throw NotFoundException', () => {
        expect(service.throwNotFoundException.bind(service, '')).toThrowError(
          NotFoundException,
        );
      });
    });

    describe('#createPageInfo', () => {
      it('should return an object', () => {
        const expected = {
          count: 0,
          data: [],
          page: 2,
          pageCount: 10,
          total: 100,
        };
        expect(service.createPageInfo([], 100, 10, 10)).toMatchObject(expected);
      });

      it('should return an object when limit and offset undefined', () => {
        const expected = {
          count: 0,
          data: [],
          page: 1,
          pageCount: 1,
          total: 100,
        };
        expect(service.createPageInfo([], 100, undefined!, undefined!)).toMatchObject(
          expected,
        );
      });
    });

    describe('#getTake', () => {
      const parsed = (limit: number | undefined): any => ({ limit });

      it('should return the limit of the request', () => {
        expect(service.getTake(parsed(3), {})).toBe(3);
        expect(service.getTake(parsed(3), { maxLimit: 5 })).toBe(3);
      });
      it('should cap the limit of the request to maxLimit', () => {
        expect(service.getTake(parsed(10), { maxLimit: 5 })).toBe(5);
      });
      it('should use the limit of the options without a limit in the request', () => {
        expect(service.getTake(parsed(undefined), { limit: 2 })).toBe(2);
        expect(service.getTake(parsed(undefined), { limit: 2, maxLimit: 5 })).toBe(2);
      });
      it('should cap the limit of the options to maxLimit', () => {
        expect(service.getTake(parsed(undefined), { limit: 10, maxLimit: 5 })).toBe(5);
        expect(service.getTake(parsed(-1), { limit: 10, maxLimit: 5 })).toBe(5);
      });
      it('should return maxLimit, or null, without any limit', () => {
        expect(service.getTake(parsed(undefined), { maxLimit: 5 })).toBe(5);
        expect(service.getTake(parsed(undefined), {})).toBeNull();
      });
      it('should not let a negative limit go around maxLimit', () => {
        expect(service.getTake(parsed(-1), { maxLimit: 5 })).toBe(5);
        expect(service.getTake(parsed(-1), { limit: 2, maxLimit: 5 })).toBe(2);
      });
      it('should ignore a negative limit', () => {
        expect(service.getTake(parsed(-1), {})).toBeNull();
      });
    });

    describe('#getSkip', () => {
      it('should return the offset of the page', () => {
        expect(service.getSkip({ page: 3 } as any, 10)).toBe(20);
      });
      it('should return the offset of the request', () => {
        expect(service.getSkip({ offset: 7 } as any, 10)).toBe(7);
      });
      it('should ignore a negative page or offset', () => {
        expect(service.getSkip({ page: -1 } as any, 10)).toBeNull();
        expect(service.getSkip({ offset: -1 } as any, 10)).toBeNull();
        expect(service.getSkip({ page: -1, offset: 7 } as any, 10)).toBe(7);
      });
    });
  });
});
