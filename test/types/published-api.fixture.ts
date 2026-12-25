import {
  Action,
  Crud,
  CrudAuth,
  Feature,
  Override,
  ParsedBody,
  ParsedRequest,
} from '@dataui/crud';
import { RequestQueryBuilder, RequestQueryParser } from '@dataui/crud-request';
import { TypeOrmCrudService } from '@dataui/crud-typeorm';
import { ObjectLiteral, isObject } from '@dataui/crud-util';

interface User extends ObjectLiteral {
  id: number;
  name: string;
}

class UserService extends TypeOrmCrudService<User> {}

const queryBuilder = RequestQueryBuilder.create({ limit: 10 });

export const publishedApiFixture = {
  decorators: [Action, Crud, CrudAuth, Feature, Override, ParsedBody, ParsedRequest],
  parser: RequestQueryParser,
  queryBuilder,
  service: UserService,
  isObject,
};
