import { RequestMethod } from '@nestjs/common';
import { BaseRoute } from '../interfaces';

/**
 * Default route definitions for CRUD operations.
 * Each call to createRoutesSchema() returns a fresh copy to avoid
 * shared mutation between different controller instances.
 */
const DEFAULT_ROUTES_SCHEMA: BaseRoute[] = [
  {
    name: 'getOneBase',
    path: '/',
    method: RequestMethod.GET,
    enable: false,
    override: false,
    withParams: true,
  },
  {
    name: 'getManyBase',
    path: '/',
    method: RequestMethod.GET,
    enable: false,
    override: false,
    withParams: false,
  },
  {
    name: 'createOneBase',
    path: '/',
    method: RequestMethod.POST,
    enable: false,
    override: false,
    withParams: false,
  },
  {
    name: 'createManyBase',
    path: '/bulk',
    method: RequestMethod.POST,
    enable: false,
    override: false,
    withParams: false,
  },
  {
    name: 'updateOneBase',
    path: '/',
    method: RequestMethod.PATCH,
    enable: false,
    override: false,
    withParams: true,
  },
  {
    name: 'replaceOneBase',
    path: '/',
    method: RequestMethod.PUT,
    enable: false,
    override: false,
    withParams: true,
  },
  {
    name: 'deleteOneBase',
    path: '/',
    method: RequestMethod.DELETE,
    enable: false,
    override: false,
    withParams: true,
  },
  {
    name: 'recoverOneBase',
    path: '/recover',
    method: RequestMethod.PATCH,
    enable: false,
    override: false,
    withParams: true,
  },
];

/**
 * Returns a fresh copy of the default routes schema.
 * Each route object is shallow-copied to prevent shared mutations.
 */
export function createRoutesSchema(): BaseRoute[] {
  return DEFAULT_ROUTES_SCHEMA.map((route) => ({ ...route }));
}
