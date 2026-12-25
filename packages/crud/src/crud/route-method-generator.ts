import { CrudRequest } from '../interfaces';
import { BaseRouteName } from '../types';

/**
 * Maps each route name to its corresponding service method.
 */
const SERVICE_METHOD_MAP: Record<BaseRouteName, string> = {
  getManyBase: 'getMany',
  getOneBase: 'getOne',
  createOneBase: 'createOne',
  createManyBase: 'createMany',
  updateOneBase: 'updateOne',
  replaceOneBase: 'replaceOne',
  deleteOneBase: 'deleteOne',
  recoverOneBase: 'recoverOne',
};

/**
 * Routes that receive a DTO as second argument.
 */
const ROUTES_WITH_DTO: Set<BaseRouteName> = new Set([
  'createOneBase',
  'createManyBase',
  'updateOneBase',
  'replaceOneBase',
]);

/**
 * Generates a controller method that delegates to the service.
 * The generated function preserves the route name as its function name
 * for debugging and metadata purposes.
 *
 * @param targetProto - The controller's prototype
 * @param name - The route name (e.g. 'getManyBase')
 */
export function generateRouteMethod(targetProto: any, name: BaseRouteName): void {
  const serviceMethod = SERVICE_METHOD_MAP[name];
  const hasDto = ROUTES_WITH_DTO.has(name);

  const handler = hasDto
    ? function (this: any, req: CrudRequest, dto: any) {
        return this.service[serviceMethod](req, dto);
      }
    : function (this: any, req: CrudRequest) {
        return this.service[serviceMethod](req);
      };

  Object.defineProperty(handler, 'name', {
    value: name,
    configurable: true,
    writable: false,
  });

  targetProto[name] = handler;
}
