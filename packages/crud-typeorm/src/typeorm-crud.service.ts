import {
  CreateManyDto,
  CrudRequest,
  CrudRequestOptions,
  CrudService,
  CustomOperators,
  GetManyDefaultResponse,
  JoinOption,
  JoinOptions,
  QueryOptions,
} from '@dataui/crud';
import {
  ComparisonOperator,
  ParsedRequestParams,
  QueryFilter,
  QueryJoin,
  QuerySort,
  SCondition,
  SConditionKey,
} from '@dataui/crud-request';
import {
  ClassType,
  hasLength,
  isArrayFull,
  isNil,
  isNull,
  isObject,
  isUndefined,
  objKeys,
} from '@dataui/crud-util';
import { oO } from '@zmotivat0r/o0';
import { plainToClass } from 'class-transformer';
import {
  Brackets,
  ColumnType,
  DataSourceOptions,
  DeepPartial,
  EntityMetadata,
  NotBrackets,
  ObjectLiteral,
  Repository,
  SelectQueryBuilder,
  WhereExpressionBuilder,
} from 'typeorm';

interface IAllowedRelation {
  alias?: string;
  nested: boolean;
  name: string;
  path: string;
  columns: string[];
  primaryColumns: string[];
  allowedColumns: string[];
}

export class TypeOrmCrudService<T extends ObjectLiteral> extends CrudService<
  T,
  DeepPartial<T>
> {
  protected dbName: DataSourceOptions['type'];
  protected entityColumns!: string[];
  protected entityPrimaryColumns!: string[];
  protected entityHasDeleteColumn: boolean = false;
  protected entityColumnsHash: ObjectLiteral = {};
  protected entityRelationsHash: Map<string, IAllowedRelation> = new Map();
  protected sqlInjectionRegEx: RegExp[] = [
    /(%27)|(\')|(--)|(%23)|(#)/gi,
    /((%3D)|(=))[^\n]*((%27)|(\')|(--)|(%3B)|(;))/gi,
    /w*((%27)|(\'))((%6F)|o|(%4F))((%72)|r|(%52))/gi,
    /((%27)|(\'))union/gi,
  ];

  constructor(protected repo: Repository<T>) {
    super();

    this.dbName = this.repo.metadata.connection.options.type;
    this.onInitMapEntityColumns();
  }

  public get findOne(): Repository<T>['findOne'] {
    return this.repo.findOne.bind(this.repo);
  }

  public get findOneBy(): Repository<T>['findOneBy'] {
    return this.repo.findOneBy.bind(this.repo);
  }

  public get find(): Repository<T>['find'] {
    return this.repo.find.bind(this.repo);
  }

  public get count(): Repository<T>['count'] {
    return this.repo.count.bind(this.repo);
  }

  protected get entityType(): ClassType<T> {
    return this.repo.target as ClassType<T>;
  }

  protected get alias(): string {
    return this.repo.metadata.targetName;
  }

  /**
   * Get many
   * @param req
   */
  public async getMany(req: CrudRequest): Promise<GetManyDefaultResponse<T> | T[]> {
    const { parsed, options } = req;
    const builder = await this.createBuilder(parsed, options);
    return this.doGetMany(builder, parsed, options);
  }

  /**
   * Get one
   * @param req
   */
  public async getOne(req: CrudRequest): Promise<T> {
    return this.getOneOrFail(req);
  }

  /**
   * Create one
   * @param req
   * @param dto
   */
  public async createOne(req: CrudRequest, dto: DeepPartial<T>): Promise<T> {
    const { returnShallow } = req.options.routes!.createOneBase!;
    const entity = this.prepareEntityBeforeSave(dto, req.parsed);

    /* istanbul ignore if */
    if (!entity) {
      this.throwBadRequestException(`Empty data. Nothing to save.`);
    }

    const saved = await this.repo.save<any>(entity);

    if (returnShallow) {
      return saved;
    } else {
      const primaryParams = this.getPrimaryParams(req.options);

      /* istanbul ignore next */
      if (!primaryParams.length && primaryParams.some((p) => isNil(saved[p]))) {
        return saved;
      } else {
        req.parsed.search = primaryParams.reduce(
          (acc, p) => ({ ...acc, [p]: saved[p] }),
          {},
        );
        return this.getOneOrFail(req);
      }
    }
  }

  /**
   * Create many
   * @param req
   * @param dto
   */
  public async createMany(
    req: CrudRequest,
    dto: CreateManyDto<DeepPartial<T>>,
  ): Promise<T[]> {
    /* istanbul ignore if */
    if (!isObject(dto) || !isArrayFull(dto.bulk)) {
      this.throwBadRequestException(`Empty data. Nothing to save.`);
    }

    const bulk = dto.bulk
      .map((one) => this.prepareEntityBeforeSave(one, req.parsed))
      .filter((d) => !isUndefined(d));

    /* istanbul ignore if */
    if (!hasLength(bulk)) {
      this.throwBadRequestException(`Empty data. Nothing to save.`);
    }

    return this.repo.save<any>(bulk, { chunk: 50 });
  }

  /**
   * Update one
   * @param req
   * @param dto
   */
  public async updateOne(req: CrudRequest, dto: DeepPartial<T>): Promise<T> {
    const { allowParamsOverride, returnShallow } = req.options.routes!.updateOneBase!;
    const paramsFilters = this.getParamFilters(req.parsed);
    // disable cache while updating
    req.options.query!.cache = false;
    const found = await this.getOneOrFail(req, returnShallow);

    const toSave = !allowParamsOverride
      ? { ...found, ...dto, ...paramsFilters, ...req.parsed.authPersist }
      : { ...found, ...dto, ...req.parsed.authPersist };
    const updated = await this.repo.save(
      plainToClass(
        this.entityType,
        toSave,
        req.parsed.classTransformOptions,
      ) as unknown as DeepPartial<T>,
    );

    if (returnShallow) {
      return updated;
    } else {
      req.parsed.paramsFilter.forEach((filter) => {
        filter.value = updated[filter.field];
      });

      return this.getOneOrFail(req);
    }
  }

  /**
   * Recover one
   * @param req
   * @param dto
   */
  public async recoverOne(req: CrudRequest): Promise<T> {
    // disable cache while recovering
    req.options.query!.cache = false;
    const found = await this.getOneOrFail(req, false, true);
    return this.repo.recover(found as DeepPartial<T>);
  }

  /**
   * Replace one
   * @param req
   * @param dto
   */
  public async replaceOne(req: CrudRequest, dto: DeepPartial<T>): Promise<T> {
    const { allowParamsOverride, returnShallow } = req.options.routes!.replaceOneBase!;
    const paramsFilters = this.getParamFilters(req.parsed);
    // disable cache while replacing
    req.options.query!.cache = false;
    const [_, found] = await oO(this.getOneOrFail(req, returnShallow));
    const toSave = !allowParamsOverride
      ? { ...(found || {}), ...dto, ...paramsFilters, ...req.parsed.authPersist }
      : {
          ...(found || /* istanbul ignore next */ {}),
          ...paramsFilters,
          ...dto,
          ...req.parsed.authPersist,
        };
    const replaced = await this.repo.save(
      plainToClass(
        this.entityType,
        toSave,
        req.parsed.classTransformOptions,
      ) as unknown as DeepPartial<T>,
    );

    if (returnShallow) {
      return replaced;
    } else {
      const primaryParams = this.getPrimaryParams(req.options);

      /* istanbul ignore if */
      if (!primaryParams.length) {
        return replaced;
      }

      req.parsed.search = primaryParams.reduce(
        (acc, p) => ({ ...acc, [p]: replaced[p] }),
        {},
      );
      return this.getOneOrFail(req);
    }
  }

  /**
   * Delete one
   * @param req
   */
  public async deleteOne(req: CrudRequest): Promise<void | T> {
    const { returnDeleted } = req.options.routes!.deleteOneBase!;
    // disable cache while deleting
    req.options.query!.cache = false;
    const found = await this.getOneOrFail(req, returnDeleted);
    const toReturn = returnDeleted
      ? plainToClass(this.entityType, { ...found }, req.parsed.classTransformOptions)
      : undefined;
    const deleted =
      req.options.query!.softDelete === true
        ? await this.repo.softRemove(found as DeepPartial<T>)
        : await this.repo.remove(found);
    return toReturn;
  }

  public getParamFilters(parsed: CrudRequest['parsed']): ObjectLiteral {
    const filters = {};

    /* istanbul ignore else */
    if (hasLength(parsed.paramsFilter)) {
      for (const filter of parsed.paramsFilter) {
        filters[filter.field] = filter.value;
      }
    }

    return filters;
  }

  /**
   * Create TypeOrm QueryBuilder
   * @param parsed
   * @param options
   * @param many
   */
  public async createBuilder(
    parsed: ParsedRequestParams,
    options: CrudRequestOptions,
    many = true,
    withDeleted = false,
  ): Promise<SelectQueryBuilder<T>> {
    // create query builder
    const builder = this.repo.createQueryBuilder(this.alias);
    // get select fields
    const select = this.getSelect(parsed, options.query!);
    // select fields
    builder.select(select);

    // if soft deleted is enabled add where statement to filter deleted records
    if (this.entityHasDeleteColumn && options.query!.softDelete) {
      if (parsed.includeDeleted === 1 || withDeleted) {
        builder.withDeleted();
      }
    }

    // search
    this.setSearchCondition(builder, parsed.search, options.operators?.custom);

    // set joins
    const joinOptions = options.query?.join || {};
    const allowedJoins = objKeys(joinOptions);

    if (hasLength(allowedJoins)) {
      const eagerJoins: any = {};

      for (let i = 0; i < allowedJoins.length; i++) {
        /* istanbul ignore else */
        if (joinOptions[allowedJoins[i]].eager) {
          const cond = parsed.join.find((j) => j && j.field === allowedJoins[i]) || {
            field: allowedJoins[i],
          };
          this.setJoin(cond, joinOptions, builder);
          eagerJoins[allowedJoins[i]] = true;
        }
      }

      if (isArrayFull(parsed.join)) {
        for (let i = 0; i < parsed.join.length; i++) {
          /* istanbul ignore else */
          if (!eagerJoins[parsed.join[i].field]) {
            this.setJoin(parsed.join[i], joinOptions, builder);
          }
        }
      }
    }

    // checked after the joins: a search and a sort may name the columns of the entity
    // and those of each relation the query joins
    const columns = this.getQueryColumns(builder);
    this.checkSearchFieldsAreKnown(parsed.search, columns);

    /* istanbul ignore else */
    if (many) {
      // set sort (order by)
      const sort = this.getSort(parsed, options.query!, columns);
      builder.orderBy(sort);

      // set take
      const take = this.getTake(parsed, options.query!);
      /* istanbul ignore else */
      if (Number.isFinite(take)) {
        builder.take(take!);
      }

      // set skip
      const skip = this.getSkip(parsed, take);
      /* istanbul ignore else */
      if (Number.isFinite(skip)) {
        // `page` times `limit` may be more than a database takes as an offset
        if (!Number.isSafeInteger(skip)) {
          this.throwBadRequestException('Invalid page. Out of range');
        }
        builder.skip(skip!);
      }
    }

    // set cache
    /* istanbul ignore else */
    if (options.query!.cache && parsed.cache !== 0) {
      builder.cache(options.query!.cache);
    }

    return builder;
  }

  /**
   * depends on paging call `SelectQueryBuilder#getMany` or `SelectQueryBuilder#getManyAndCount`
   * helpful for overriding `TypeOrmCrudService#getMany`
   * @see getMany
   * @see SelectQueryBuilder#getMany
   * @see SelectQueryBuilder#getManyAndCount
   * @param builder
   * @param query
   * @param options
   */
  protected async doGetMany(
    builder: SelectQueryBuilder<T>,
    query: ParsedRequestParams,
    options: CrudRequestOptions,
  ): Promise<GetManyDefaultResponse<T> | T[]> {
    if (this.decidePagination(query, options)) {
      const [data, total] = await builder.getManyAndCount();
      const limit = builder.expressionMap.take;
      const offset = builder.expressionMap.skip;

      return this.createPageInfo(data, total, limit || total, offset || 0);
    }

    return builder.getMany();
  }

  protected onInitMapEntityColumns() {
    this.entityColumns = this.repo.metadata.columns.map((prop) => {
      // In case column is an embedded, use the propertyPath to get complete path
      if (prop.embeddedMetadata) {
        this.entityColumnsHash[prop.propertyPath] = prop.databasePath;
        return prop.propertyPath;
      }
      this.entityColumnsHash[prop.propertyName] = prop.databasePath;
      return prop.propertyName;
    });
    this.entityPrimaryColumns = this.repo.metadata.columns
      .filter((prop) => prop.isPrimary)
      .map((prop) => prop.propertyName);
    this.entityHasDeleteColumn =
      this.repo.metadata.columns.filter((prop) => prop.isDeleteDate).length > 0;
  }

  protected async getOneOrFail(
    req: CrudRequest,
    shallow = false,
    withDeleted = false,
  ): Promise<T> {
    const { parsed, options } = req;
    const builder = shallow
      ? this.repo.createQueryBuilder(this.alias)
      : await this.createBuilder(parsed, options, true, withDeleted);

    if (shallow) {
      // no join here: only the columns of the entity
      this.checkSearchFieldsAreKnown(parsed.search, this.getQueryColumns(builder));
      this.setSearchCondition(builder, parsed.search, options.operators?.custom);
    }

    const found = withDeleted
      ? await builder.withDeleted().getOne()
      : await builder.getOne();

    if (!found) {
      this.throwNotFoundException(this.alias);
    }

    return found!;
  }

  protected prepareEntityBeforeSave(
    dto: DeepPartial<T>,
    parsed: CrudRequest['parsed'],
  ): T | undefined {
    /* istanbul ignore if */
    if (!isObject(dto)) {
      return undefined;
    }

    if (hasLength(parsed.paramsFilter)) {
      for (const filter of parsed.paramsFilter) {
        dto[filter.field] = filter.value;
      }
    }

    /* istanbul ignore if */
    if (!hasLength(objKeys(dto))) {
      return undefined;
    }

    return dto instanceof this.entityType
      ? Object.assign(dto, parsed.authPersist)
      : plainToClass(
          this.entityType,
          { ...dto, ...parsed.authPersist },
          parsed.classTransformOptions,
        );
  }

  protected getAllowedColumns(columns: string[], options: QueryOptions): string[] {
    return (!options.exclude || !options.exclude.length) &&
      (!options.allow || /* istanbul ignore next */ !options.allow.length)
      ? columns
      : columns.filter(
          (column) =>
            (options.exclude && options.exclude.length
              ? !options.exclude.some((col) => col === column)
              : /* istanbul ignore next */ true) &&
            (options.allow && options.allow.length
              ? options.allow.some((col) => col === column)
              : /* istanbul ignore next */ true),
        );
  }

  protected getEntityColumns(entityMetadata: EntityMetadata): {
    columns: string[];
    primaryColumns: string[];
  } {
    const columns =
      entityMetadata.columns.map((prop) => prop.propertyPath) ||
      /* istanbul ignore next */ [];
    const primaryColumns =
      entityMetadata.primaryColumns.map((prop) => prop.propertyPath) ||
      /* istanbul ignore next */ [];

    return { columns, primaryColumns };
  }

  protected getRelationMetadata(
    field: string,
    options: JoinOption,
  ): IAllowedRelation | null | undefined {
    try {
      let allowedRelation;
      let nested = false;

      if (this.entityRelationsHash.has(field)) {
        allowedRelation = this.entityRelationsHash.get(field);
      } else {
        const fields = field.split('.');
        let relationMetadata: EntityMetadata | null | undefined;
        let name: string | undefined;
        let path: string | undefined;
        let parentPath: string | undefined;

        if (fields.length === 1) {
          const found = this.repo.metadata.relations.find(
            (one) => one.propertyName === fields[0],
          );

          if (found) {
            name = fields[0];
            path = `${this.alias}.${fields[0]}`;
            relationMetadata = found.inverseEntityMetadata;
          }
        } else {
          nested = true;
          parentPath = '';

          const reduced = fields.reduce(
            (res, propertyName: string, i) => {
              const found = res.relations.length
                ? res.relations.find((one) => one.propertyName === propertyName)
                : null;
              relationMetadata = found ? found.inverseEntityMetadata : null;
              const relations = relationMetadata ? relationMetadata.relations : [];
              name = propertyName;

              if (i !== fields.length - 1) {
                parentPath = !parentPath
                  ? propertyName
                  : /* istanbul ignore next */ `${parentPath}.${propertyName}`;
              }

              return {
                relations,
                relationMetadata,
              };
            },
            {
              relations: this.repo.metadata.relations,
              relationMetadata: null as EntityMetadata | null,
            },
          );

          relationMetadata = reduced.relationMetadata;
        }

        if (relationMetadata) {
          const { columns, primaryColumns } = this.getEntityColumns(relationMetadata);

          if (!path && parentPath) {
            const parentAllowedRelation = this.entityRelationsHash.get(parentPath);

            /* istanbul ignore next */
            if (parentAllowedRelation) {
              path = parentAllowedRelation.alias
                ? `${parentAllowedRelation.alias}.${name}`
                : field;
            }
          }

          allowedRelation = {
            alias: options.alias,
            name,
            path,
            columns,
            nested,
            primaryColumns,
          };
        }
      }

      if (allowedRelation) {
        const allowedColumns = this.getAllowedColumns(allowedRelation.columns, options);
        const toSave: IAllowedRelation = { ...allowedRelation, allowedColumns };

        this.entityRelationsHash.set(field, toSave);

        if (options.alias) {
          this.entityRelationsHash.set(options.alias, toSave);
        }

        return toSave;
      }
    } catch (_) {
      /* istanbul ignore next */
      return null;
    }
  }

  private convertArrayToQuery(data: { str: string; params: { [key: string]: any } }[]): {
    str: string;
    params: { [key: string]: any };
  } {
    const queryStringParts: string[] = [];
    const params: { [key: string]: any } = {};

    for (const item of data) {
      const { str, params: itemParams } = item;
      queryStringParts.push(str);
      Object.assign(params, itemParams);
    }

    const combinedString = queryStringParts.join(' AND ');

    return { str: combinedString, params };
  }

  protected setJoin(
    cond: QueryJoin,
    joinOptions: JoinOptions,
    builder: SelectQueryBuilder<T>,
  ): boolean | undefined {
    const options = joinOptions[cond.field];

    if (!options) {
      console.warn(
        'relation "' +
          cond.field +
          '" not found in allowed relations in the controller. Did you mean to use one of these? [' +
          Object.keys(joinOptions).join(', ') +
          ']',
      );
      return true;
    }

    const columns = this.getQueryColumns(builder);
    const parentField = cond.field.split('.').slice(0, -1).join('.');

    // A nested relation is joined after the relation it starts from. Checked before
    // the metadata is read, which keeps what it finds.
    if (parentField) {
      const parentAlias =
        joinOptions[parentField]?.alias || parentField.split('.').pop()!;

      if (!columns.has(parentAlias)) {
        return true;
      }
    }

    const allowedRelation = this.getRelationMetadata(cond.field, options);

    if (!allowedRelation) {
      return true;
    }

    const relationType = options.required ? 'innerJoin' : 'leftJoin';
    const alias = options.alias ? options.alias : allowedRelation.name;

    // a relation is joined once
    if (columns.has(alias)) {
      return true;
    }

    if (cond.on) {
      columns.set(alias, allowedRelation.columns);
      cond.on.forEach((on) => this.checkFieldIsKnown(on.field, columns));

      const conds = cond.on.map((condition, i) =>
        this.mapOperatorsToQuery(condition, `andCondition${i}`, {}),
      );
      const { str, params } = this.convertArrayToQuery(conds);
      builder[relationType](allowedRelation.path, alias, str, params);
    } else {
      builder[relationType](allowedRelation.path, alias);
    }

    if (options.select !== false) {
      const columns = isArrayFull(cond.select)
        ? cond.select!.filter((column) =>
            allowedRelation.allowedColumns.some((allowed) => allowed === column),
          )
        : allowedRelation.allowedColumns;

      const select = [
        ...new Set([
          ...allowedRelation.primaryColumns,
          ...(isArrayFull(options.persist) ? options.persist! : []),
          ...columns,
        ]),
      ].map((col) => `${alias}.${col}`);

      builder.addSelect(Array.from(new Set(select)));
    }
  }

  protected setAndWhere(
    cond: QueryFilter,
    i: any,
    builder: SelectQueryBuilder<T> | WhereExpressionBuilder,
    customOperators: CustomOperators | undefined,
  ) {
    const { str, params } = this.mapOperatorsToQuery(
      cond,
      `andWhere${i}`,
      customOperators,
    );
    builder.andWhere(str, params);
  }

  protected setOrWhere(
    cond: QueryFilter,
    i: any,
    builder: SelectQueryBuilder<T> | WhereExpressionBuilder,
    customOperators: CustomOperators | undefined,
  ) {
    const { str, params } = this.mapOperatorsToQuery(
      cond,
      `orWhere${i}`,
      customOperators,
    );
    builder.orWhere(str, params);
  }

  protected setSearchCondition(
    builder: SelectQueryBuilder<T>,
    search: SCondition,
    customOperators: CustomOperators | undefined,
    condition: SConditionKey = '$and',
  ) {
    /* istanbul ignore else */
    if (isObject(search)) {
      const keys = objKeys(search);
      /* istanbul ignore else */
      if (keys.length) {
        // search: {$not: [...]}
        if (isArrayFull(search.$not)) {
          this.builderAddBrackets(
            builder,
            condition,
            new Brackets((qb: any) => {
              search.$not!.forEach((item: any) => {
                this.setSearchCondition(qb, item, customOperators, '$and');
              });
            }),
            true,
          );
        }
        // search: {$and: [...], ...}
        else if (isArrayFull(search.$and)) {
          // search: {$and: [{}]}
          if (search.$and!.length === 1) {
            this.setSearchCondition(builder, search.$and![0], customOperators, condition);
          }
          // search: {$and: [{}, {}, ...]}
          else {
            this.builderAddBrackets(
              builder,
              condition,
              new Brackets((qb: any) => {
                search.$and!.forEach((item: any) => {
                  this.setSearchCondition(qb, item, customOperators, '$and');
                });
              }),
            );
          }
        }
        // search: {$or: [...], ...}
        else if (isArrayFull(search.$or)) {
          // search: {$or: [...]}
          if (keys.length === 1) {
            // search: {$or: [{}]}
            if (search.$or!.length === 1) {
              this.setSearchCondition(
                builder,
                search.$or![0],
                customOperators,
                condition,
              );
            }
            // search: {$or: [{}, {}, ...]}
            else {
              this.builderAddBrackets(
                builder,
                condition,
                new Brackets((qb: any) => {
                  search.$or!.forEach((item: any) => {
                    this.setSearchCondition(qb, item, customOperators, '$or');
                  });
                }),
              );
            }
          }
          // search: {$or: [...], foo, ...}
          else {
            this.builderAddBrackets(
              builder,
              condition,
              new Brackets((qb: any) => {
                keys.forEach((field: string) => {
                  if (field !== '$or') {
                    const value = search[field];
                    if (!isObject(value)) {
                      this.builderSetWhere(qb, '$and', field, value, customOperators);
                    } else {
                      this.setSearchFieldObjectCondition(
                        qb,
                        '$and',
                        field,
                        value,
                        customOperators,
                      );
                    }
                  } else {
                    if (search.$or!.length === 1) {
                      this.setSearchCondition(
                        builder,
                        search.$or![0],
                        customOperators,
                        '$and',
                      );
                    } else {
                      this.builderAddBrackets(
                        qb,
                        '$and',
                        new Brackets((qb2: any) => {
                          search.$or!.forEach((item: any) => {
                            this.setSearchCondition(qb2, item, customOperators, '$or');
                          });
                        }),
                      );
                    }
                  }
                });
              }),
            );
          }
        }
        // search: {...}
        else {
          // search: {foo}
          if (keys.length === 1) {
            const field = keys[0];
            const value = search[field];
            if (!isObject(value)) {
              this.builderSetWhere(builder, condition, field, value, customOperators);
            } else {
              this.setSearchFieldObjectCondition(
                builder,
                condition,
                field,
                value,
                customOperators,
              );
            }
          }
          // search: {foo, ...}
          else {
            this.builderAddBrackets(
              builder,
              condition,
              new Brackets((qb: any) => {
                keys.forEach((field: string) => {
                  const value = search[field];
                  if (!isObject(value)) {
                    this.builderSetWhere(qb, '$and', field, value, customOperators);
                  } else {
                    this.setSearchFieldObjectCondition(
                      qb,
                      '$and',
                      field,
                      value,
                      customOperators,
                    );
                  }
                });
              }),
            );
          }
        }
      }
    }
  }

  protected builderAddBrackets(
    builder: SelectQueryBuilder<T>,
    condition: SConditionKey,
    brackets: Brackets,
    negated: boolean = false,
  ) {
    const where = negated ? new NotBrackets(brackets.whereFactory) : brackets;

    if (condition === '$and') {
      builder.andWhere(where);
    } else {
      builder.orWhere(where);
    }
  }

  protected builderSetWhere(
    builder: SelectQueryBuilder<T>,
    condition: SConditionKey,
    field: string,
    value: any,
    customOperators: CustomOperators | undefined,
    operator: ComparisonOperator = '$eq',
  ) {
    const time = process.hrtime();
    // const index = `${field}${time[0]}${time[1]}`;
    /**
     * Correcting the Error [Invalid Column Name] or [ syntax error at or near \":\".]
     * When using filter or search in relational/nested entities.
     */
    const safeFieldName = field.replace(/./g, '_');
    const index = `${safeFieldName}${time[0]}${time[1]}`;

    const args: [
      QueryFilter,
      string,
      SelectQueryBuilder<T>,
      CustomOperators | undefined,
    ] = [
      { field, operator: isNull(value) ? '$isnull' : operator, value },
      index,
      builder,
      customOperators,
    ];
    const fn = condition === '$and' ? this.setAndWhere : this.setOrWhere;
    fn.apply(this, args);
  }

  protected setSearchFieldObjectCondition(
    builder: SelectQueryBuilder<T>,
    condition: SConditionKey,
    field: string,
    object: any,
    customOperators: CustomOperators | undefined,
  ) {
    /* istanbul ignore else */
    if (isObject(object)) {
      const operators = objKeys(object);

      if (operators.length === 1 && operators[0] !== '$or') {
        const operator = operators[0] as ComparisonOperator;
        const value = object[operator];
        this.builderSetWhere(builder, condition, field, value, customOperators, operator);
      } else {
        this.builderAddBrackets(
          builder,
          condition,
          new Brackets((qb: any) => {
            operators.forEach((operator: ComparisonOperator) => {
              const value = object[operator];

              if (operator !== '$or') {
                this.builderSetWhere(
                  qb,
                  condition,
                  field,
                  value,
                  customOperators,
                  operator,
                );
              } else {
                const orKeys = objKeys(object.$or);

                if (orKeys.length === 1) {
                  this.setSearchFieldObjectCondition(
                    qb,
                    condition,
                    field,
                    object.$or,
                    customOperators,
                  );
                } else {
                  this.builderAddBrackets(
                    qb,
                    condition,
                    new Brackets((qb2: any) => {
                      this.setSearchFieldObjectCondition(
                        qb2,
                        '$or',
                        field,
                        object.$or,
                        customOperators,
                      );
                    }),
                  );
                }
              }
            });
          }),
        );
      }
    }
  }

  /**
   * Columns that a condition or a sort of this query may name, by alias: those of
   * the entity, and those of each relation joined so far.
   */
  protected getQueryColumns(builder: SelectQueryBuilder<T>): Map<string, string[]> {
    const columns = new Map<string, string[]>();

    for (const alias of builder.expressionMap.aliases) {
      if (alias.hasMetadata) {
        columns.set(
          alias.name,
          alias.metadata.columns.map((column) => column.propertyPath),
        );
      }
    }

    return columns;
  }

  /**
   * Fields named by a search condition: the ones `setSearchCondition` reads.
   */
  protected getSearchFields(search: SCondition): string[] {
    if (!isObject(search)) {
      return [];
    }
    if (isArrayFull(search.$not)) {
      return this.getSearchListFields(search.$not!);
    }
    if (isArrayFull(search.$and)) {
      return this.getSearchListFields(search.$and!);
    }
    if (isArrayFull(search.$or)) {
      const fields = objKeys(search).filter((key) => key !== '$or');
      return [...fields, ...this.getSearchListFields(search.$or!)];
    }

    return objKeys(search);
  }

  protected getSearchListFields(list: SCondition[]): string[] {
    const fields: string[] = [];

    for (const search of list) {
      fields.push(...this.getSearchFields(search));
    }

    return fields;
  }

  protected checkSearchFieldsAreKnown(
    search: SCondition,
    columns: Map<string, string[]>,
  ): void {
    this.getSearchFields(search).forEach((field) =>
      this.checkFieldIsKnown(field, columns),
    );
  }

  /**
   * Answer 400 to a field that the query does not have. The database would refuse it,
   * and the answer would be a 500.
   *
   * A field is `column`, or `alias.column` where the alias is the one of the entity
   * or of a joined relation. Only the last two parts of a longer path count, as in
   * `getFieldWithAlias`.
   *
   * @param field
   * @param columns columns of the query, by alias
   */
  protected checkFieldIsKnown(field: string, columns: Map<string, string[]>): void {
    if (!this.isValidFieldName(field)) {
      this.throwBadRequestException(`Invalid field name: "${field}"`);
    }

    const path = field.split('.');
    const column = path.pop()!;
    const alias = path.length ? path.pop()! : this.alias;
    const known = columns.has(alias) && columns.get(alias)!.includes(column);

    if (!known) {
      this.throwBadRequestException(`Invalid column name: "${field}"`);
    }
  }

  protected getSelect(query: ParsedRequestParams, options: QueryOptions): string[] {
    const allowed = this.getAllowedColumns(this.entityColumns, options);

    const columns =
      query.fields && query.fields.length
        ? query.fields.filter((field) => allowed.some((col) => field === col))
        : allowed;

    const select = [
      ...new Set([
        ...(options.persist && options.persist.length ? options.persist : []),
        ...columns,
        ...this.entityPrimaryColumns,
      ]),
    ].map((col) => `${this.alias}.${col}`);

    return Array.from(new Set(select));
  }

  /**
   * @param query
   * @param options
   * @param columns columns of the query, by alias: when given, a sort on any other
   * field is refused
   */
  protected getSort(
    query: ParsedRequestParams,
    options: QueryOptions,
    columns?: Map<string, string[]>,
  ) {
    return query.sort && query.sort.length
      ? this.mapSort(query.sort, columns)
      : options.sort && options.sort.length
      ? this.mapSort(options.sort, columns)
      : {};
  }

  protected getFieldWithAlias(field: string, sort: boolean = false) {
    // Cases 2 and `default` below return the field unquoted, so an unchecked
    // field name reaches the SQL verbatim and can inject.
    if (!this.isValidFieldName(field)) {
      this.throwBadRequestException(`Invalid field name: "${field}"`);
    }

    /* istanbul ignore next */
    const i = ['mysql', 'mariadb'].includes(this.dbName) ? '`' : '"';
    const cols = field.split('.');

    switch (cols.length) {
      case 1:
        // an unknown name would be read as `undefined` in `entityColumnsHash`
        if (!this.entityColumns.includes(field)) {
          this.throwBadRequestException(`Invalid column name: "${field}"`);
        }

        if (sort) {
          return `${this.alias}.${field}`;
        }

        const dbColName =
          this.entityColumnsHash[field] !== field ? this.entityColumnsHash[field] : field;

        return `${i}${this.alias}${i}.${i}${dbColName}${i}`;
      case 2:
        return field;
      default:
        return cols.slice(cols.length - 2, cols.length).join('.');
    }
  }

  // A plain identifier or dot-separated identifiers, e.g. `name`, `relation.name`.
  protected isValidFieldName(field: string): boolean {
    return /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/.test(field);
  }

  protected mapSort(sort: QuerySort[], columns?: Map<string, string[]>) {
    const params: ObjectLiteral = {};

    for (let i = 0; i < sort.length; i++) {
      if (columns) {
        this.checkFieldIsKnown(sort[i].field, columns);
      }

      const field = this.getFieldWithAlias(sort[i].field, true);
      const checkedFiled = this.checkSqlInjection(field);
      params[checkedFiled] = sort[i].order;
    }

    return params;
  }

  protected mapOperatorsToQuery(
    cond: QueryFilter,
    param: any,
    customOperators: CustomOperators = {},
  ): { str: string; params: ObjectLiteral } {
    const field = this.getFieldWithAlias(cond.field);
    const likeOperator =
      this.dbName === 'postgres' ? 'ILIKE' : /* istanbul ignore next */ 'LIKE';
    let str!: string;
    // NOTE: may be overridden by specific operators
    let params: ObjectLiteral = { [param]: cond.value };

    if (cond.operator[0] !== '$') {
      cond.operator = ('$' + cond.operator) as ComparisonOperator;
    }

    switch (cond.operator) {
      case '$eq':
        str = `${field} = :${param}`;
        break;

      case '$ne':
        str = `${field} != :${param}`;
        break;

      case '$gt':
        str = `${field} > :${param}`;
        break;

      case '$lt':
        str = `${field} < :${param}`;
        break;

      case '$gte':
        str = `${field} >= :${param}`;
        break;

      case '$lte':
        str = `${field} <= :${param}`;
        break;

      case '$starts':
        str = `${field} LIKE :${param}`;
        params = { [param]: `${cond.value}%` };
        break;

      case '$ends':
        str = `${field} LIKE :${param}`;
        params = { [param]: `%${cond.value}` };
        break;

      case '$cont':
        str = `${field} LIKE :${param}`;
        params = { [param]: `%${cond.value}%` };
        break;

      case '$excl':
        str = `${field} NOT LIKE :${param}`;
        params = { [param]: `%${cond.value}%` };
        break;

      case '$in':
        this.checkFilterIsArray(cond);
        str = `${field} IN (:...${param})`;
        break;

      case '$notin':
        this.checkFilterIsArray(cond);
        str = `${field} NOT IN (:...${param})`;
        break;

      case '$isnull':
        str = `${field} IS NULL`;
        params = {};
        break;

      case '$notnull':
        str = `${field} IS NOT NULL`;
        params = {};
        break;

      case '$between':
        this.checkFilterIsArray(cond, cond.value.length !== 2);
        str = `${field} BETWEEN :${param}0 AND :${param}1`;
        params = {
          [`${param}0`]: cond.value[0],
          [`${param}1`]: cond.value[1],
        };
        break;

      // case insensitive
      case '$eqL':
        str = `LOWER(${field}) = :${param}`;
        break;

      case '$neL':
        str = `LOWER(${field}) != :${param}`;
        break;

      case '$startsL':
        str = `LOWER(${field}) ${likeOperator} :${param}`;
        params = { [param]: `${cond.value}%` };
        break;

      case '$endsL':
        str = `LOWER(${field}) ${likeOperator} :${param}`;
        params = { [param]: `%${cond.value}` };
        break;

      case '$contL':
        str = `LOWER(${field}) ${likeOperator} :${param}`;
        params = { [param]: `%${cond.value}%` };
        break;

      case '$exclL':
        str = `LOWER(${field}) NOT ${likeOperator} :${param}`;
        params = { [param]: `%${cond.value}%` };
        break;

      case '$inL':
        this.checkFilterIsArray(cond);
        str = `LOWER(${field}) IN (:...${param})`;
        break;

      case '$notinL':
        this.checkFilterIsArray(cond);
        str = `LOWER(${field}) NOT IN (:...${param})`;
        break;

      case '$contArr':
        this.checkFilterIsArray(cond);
        str = `${field} @> ARRAY[:...${param}]${this.getArrayTypeCast(cond.field)}`;
        break;

      case '$intersectsArr':
        this.checkFilterIsArray(cond);
        str = `${field} && ARRAY[:...${param}]${this.getArrayTypeCast(cond.field)}`;
        break;

      /* istanbul ignore next */
      default:
        const customOperator = customOperators[cond.operator];
        if (!customOperator) {
          str = `${field} = :${param}`;
          break;
        }

        try {
          if (customOperator.isArray) {
            this.checkFilterIsArray(cond);
          }
          str = customOperator.query(field, param);
          if (customOperator.params) {
            params = customOperator.params;
          }
        } catch (error) {
          this.throwBadRequestException(`Invalid custom operator '${field}' query`);
        }
        break;
    }

    return { str, params };
  }

  protected checkFilterIsArray(cond: QueryFilter, withLength?: boolean) {
    /* istanbul ignore if */
    if (
      !Array.isArray(cond.value) ||
      !cond.value.length ||
      (!isNil(withLength) ? withLength : false)
    ) {
      this.throwBadRequestException(`Invalid column '${cond.field}' value`);
    }
  }

  protected checkSqlInjection(field: string): string {
    /* istanbul ignore else */
    if (this.sqlInjectionRegEx.length) {
      for (let i = 0; i < this.sqlInjectionRegEx.length; i++) {
        const regex = this.sqlInjectionRegEx[i];
        // an expression with the global flag keeps its position between calls
        regex.lastIndex = 0;
        /* istanbul ignore else */
        if (regex.test(field)) {
          this.throwBadRequestException(`SQL injection detected: "${field}"`);
        }
      }
    }

    return field;
  }

  /**
   * Type of a column, given as `column` or as `relation.column`.
   * Returns `undefined` when the column or one of the relations is unknown.
   */
  protected getColumnType(field: string): ColumnType | undefined {
    const path = field.split('.');
    const propertyName = path.pop();
    let metadata = this.repo.metadata;

    for (const relationName of path) {
      const relation = metadata.relations.find(
        (rel) => rel.propertyName === relationName,
      );
      if (!relation) {
        return undefined;
      }
      metadata = relation.inverseEntityMetadata;
    }

    const column = metadata.ownColumns.find((col) => col.propertyName === propertyName);
    return column ? column.type : undefined;
  }

  /**
   * Cast of the array given to `$contArr` and `$intersectsArr`.
   * Empty when the type of the column is not known as a database type name.
   */
  protected getArrayTypeCast(field: string): string {
    const type = this.getColumnType(field);
    return typeof type === 'string' ? `::${type}[]` : '';
  }
}
