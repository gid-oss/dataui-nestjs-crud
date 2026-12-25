# Changelog

## [6.1.0](https://github.com/gid-oss/dataui-nestjs-crud/compare/v6.0.0...v6.1.0) (2026-12-25)


### Features

* compile in TypeScript strict mode and publish stricter types ([#94](https://github.com/gid-oss/dataui-nestjs-crud/issues/94)) ([3e6f7be](https://github.com/gid-oss/dataui-nestjs-crud/commit/3e6f7be09dbb7fff14c1acd4810adc7318f2a302))


### Bug Fixes

* answer 400 to unknown columns and negative paging ([#98](https://github.com/gid-oss/dataui-nestjs-crud/issues/98)) ([d7d7a79](https://github.com/gid-oss/dataui-nestjs-crud/commit/d7d7a794df12615dfd2f5173370584c0e514d488))
* **crud-request:** keep all the values and conditions of a join `on` clause ([#95](https://github.com/gid-oss/dataui-nestjs-crud/issues/95)) ([b5327ed](https://github.com/gid-oss/dataui-nestjs-crud/commit/b5327ed3d742f091aa74facc98e952ddebafc8c6))

## [6.0.0](https://github.com/gid-oss/dataui-nestjs-crud/compare/v5.3.6...v6.0.0) (2026-12-07)


### ⚠ BREAKING CHANGES

* the packages now require NestJS 10, 11 or 12 and TypeORM 0.3 or 1, and npm refuses to install them next to older versions. Projects on NestJS 8 or 9 can stay on version 5 (`npm i @dataui/crud@5 @dataui/crud-typeorm@5`), which still works there but no longer receives new features. Projects on TypeORM 0.2 stay on `@dataui/crud-typeorm@~5.1`, as before.

### Features

* **crud-typeorm:** support TypeORM 1.x ([6a6ef94](https://github.com/gid-oss/dataui-nestjs-crud/commit/6a6ef9406587a75f5aa8dc3c994d6b8c02e278c3))
* declare the supported NestJS and TypeORM versions as peer dependencies ([#92](https://github.com/gid-oss/dataui-nestjs-crud/issues/92)) ([a2c04b3](https://github.com/gid-oss/dataui-nestjs-crud/commit/a2c04b3134ddd568948c9b9530f14e1b074373d4))


### Bug Fixes

* **crud-request:** support the default query parser of Express 5 ([fcdf296](https://github.com/gid-oss/dataui-nestjs-crud/commit/fcdf29698b24ba26a35a0121fa136ccb3e7b524f))
* **crud:** support NestJS 12 and @nestjs/swagger 11 and later ([2d6fb11](https://github.com/gid-oss/dataui-nestjs-crud/commit/2d6fb116ed2d0eb84451eb22ddfaa47624046caf))

## [5.3.6](https://github.com/gid-oss/dataui-nestjs-crud/compare/v5.3.5...v5.3.6) (2026-12-06)


### Bug Fixes

* **crud-request:** keep all nested `extra` params sharing the same parent ([#82](https://github.com/gid-oss/dataui-nestjs-crud/issues/82)) ([bb98279](https://github.com/gid-oss/dataui-nestjs-crud/commit/bb9827943441c5f063d8c0569a6b7fef186bf65e))
* **crud-request:** strip the configured prefix from `extra` params ([#83](https://github.com/gid-oss/dataui-nestjs-crud/issues/83)) ([56cf0e8](https://github.com/gid-oss/dataui-nestjs-crud/commit/56cf0e8753036f8ecc73bb572b99c05c299cdcb4))
* **crud-request:** validate the conditions of a join `on` clause ([#81](https://github.com/gid-oss/dataui-nestjs-crud/issues/81)) ([dada7d2](https://github.com/gid-oss/dataui-nestjs-crud/commit/dada7d27ff1eb608035ef92bd6f4f90bf2f42829))
* **crud-typeorm:** make `checkSqlInjection` independent of previous calls ([#86](https://github.com/gid-oss/dataui-nestjs-crud/issues/86)) ([efba9c3](https://github.com/gid-oss/dataui-nestjs-crud/commit/efba9c3b9799759bd17dc4833069593b8801499f))
* **crud-typeorm:** stop `$contArr` and `$intersectsArr` from failing on relation fields ([#84](https://github.com/gid-oss/dataui-nestjs-crud/issues/84)) ([dee37a4](https://github.com/gid-oss/dataui-nestjs-crud/commit/dee37a4569802715f17c1647b0ecee4cb611647d))
* **crud:** make `CrudResponseInterceptor` work on controllers without `@Crud` ([#85](https://github.com/gid-oss/dataui-nestjs-crud/issues/85)) ([829006a](https://github.com/gid-oss/dataui-nestjs-crud/commit/829006a7751641222c833a4295862d79589dee2c))

## [5.3.5] - 2026-12-05

### Security

- Fix SQL injection through client-supplied field names in `filter`, `or`, `s` and join conditions (GHSA-fpq6-mr59-mf28). `TypeOrmCrudService.getFieldWithAlias` now rejects any condition or sort field name that is not a plain or dotted identifier, before it reaches the query.

### Features

- Export the reflection, Swagger and validation helpers of `@dataui/crud` (`R`, `Swagger`, `Validation`) from the package entry point ([#56](https://github.com/gid-oss/dataui-nestjs-crud/issues/56))

### Bug Fixes

- Cast the array of `$contArr` and `$intersectsArr` to the type of the column

## [5.3.4] - 2024-04-09

### Features

- Add join conditions (`on` clause) to the query builder and the request parser

## [5.3.3] - 2024-03-21

### Bug Fixes

- Remove duplicates from the selected columns ([#32](https://github.com/gid-oss/dataui-nestjs-crud/issues/32))

## [5.3.2] - 2024-03-13

### Bug Fixes

- Combine `$and` and `$or` search conditions given as objects

## [5.3.1] - 2023-11-10

- 7377c0d - feat: add array operators

## [5.3.0] - 2023-07-10

- c69a25a - nestjs 10 support fix spelling error

## [5.2.4] - 2023-06-01

- d6d3c4eb - Merge pull requestfrom xTCry/class-transform-options
  Support
- 96043ecb - Implement `$not` operator in `search`

## [5.1.13] - 2023-06-01

- d6d3c4eb - Merge pull requestfrom xTCry/class-transform-options
  Support
- 96043ecb - Implement `$not` operator in `search`

## [5.2.3] - 2023-03-16

### Features

- Support passing options to class-transformer
- Support auth and extra parameters in CrudRequest, thanks to [gantispam](https://github.com/gantispam)

## [5.2.2] - 2022-12-05

### Features

- Switch to typeorm 0.3.6

## [5.1.2] - 2022-05-24

### Fix deps

- 0028dba0 - Merge pull request #9 from H4ad/fix/deps
  fix(deps): upgrade all dependencies, thanks to [Vinicius Lourenço](https://github.com/H4ad)

## [5.1.2] - 2022-05-24

### Fix deps

- 0028dba0 - Merge pull request #9 from H4ad/fix/deps
  fix(deps): upgrade all dependencies, thanks to [Vinicius Lourenço](https://github.com/H4ad)

## [5.1.1] - 2022-01-11

### Fix

- 56d49d3 - Merge remote-tracking branch 'dschoeni/fix/117-eager-breaks-update', thanks to [Dschoeni](https://github.com/dschoeni)

## [5.1.0] - 2021-12-08

### Features

- 0692be2 - feat: add custom operators, thanks to [Darkein](https://github.com/Darkein)

## [5.0.17] - 2021-11-28

### Bug Fixes

- 041f761 - fix(crud-typeorm): bug ability to use search and filter features with nested entities

## [5.0.16] - 2021-11-28

### Bug Fixes

- bd28914 - fix(typeorm-crud): fix(typeorm): correct quotes for column identifiers when driver is mariadb
- 91e2bae - fix(typeorm-crud): fix sql injection check looping on the first regex
- b5f05c7 - fix(typeorm-crud): add warning when using disallowed relation
- e17847f - fix(crud-update): make updateOneBase dto type partial
- 0d1eed2 - fix(auth): fix filter for user in meController
- 0f3fd22 - fix(swagger): fix constant when getting swagger extra models
- 3e1e5ca - fix(crud): typo fix getMayRouteOptions -> getManyRouteOptions
- 453d438 - (origin/master) feat(readme): update readme
- 6cc1c28 - feat(readme): update release readme

## [5.0.15] - 2021-11-28

### Bug Fixes

- **crud** - Fix select boolean type in join option [#4](https://github.com/dataui/crud/pull/4))

## [5.0.14] - 2021-11-27

### Bug Fixes

- **typeorm** - fixed cache - do not use cache when updating resources [#3](https://github.com/dataui/crud/pull/3))

## [5.0.13] - 2021-11-27

Update readme to include release steps

## [5.0.12] - 2021-11-27

Migrate repo from nestjsx to rewiko

## [4.6.2] - 2020-05-14

### Bug Fixes

- **typeorm** - fixed selected fields on joins [#510](https://github.com/nestjsx/crud/issues/510)). Kudos to @jbrousseau for finding this bug

## [4.6.1] - 2020-05-08

### Bug Fixes

- **typeorm** - fixed query generation when a column display name differs from its name in db [#401](https://github.com/nestjsx/crud/issues/401)). Kudos to @farhad2161 for finding this bug

## [4.6.0] - 2020-05-07

### Features

- **crud**/**typeorm** - added `select` (boolean) to `join` options which allows to join relation but not select it ([#218](https://github.com/nestjsx/crud/issues/218))

### Bug Fixes

- **typeorm** - fixed column identifier for MySQL ([#401](https://github.com/nestjsx/crud/issues/401))
- **typeorm** - fixed nested relations aliases, filtering, sorting ([#419](https://github.com/nestjsx/crud/issues/419), [#450](https://github.com/nestjsx/crud/issues/450), [#267](https://github.com/nestjsx/crud/issues/267), [#385](https://github.com/nestjsx/crud/issues/385))

## [4.5.0] - 2020-05-01

### Improvements

- **crud** - added enum support for params Swagger. Kudos to @tbrannam

### Bug Fixes

- **crud** - fixed auth property definition. Kudos to @lafeuil
- **typeorm** - fixed request generation with aliases ([#321](https://github.com/nestjsx/crud/issues/321), [#401](https://github.com/nestjsx/crud/issues/401)). Kudos to @joennlae

## [4.4.5] - 2020-04-18

## Deps

- **crud** fixted imports

## [4.4.4] - 2020-04-18

### Deps

- **dev** fixted lerna

## [4.4.3] - 2020-04-18

### Bug Fixes

- **crud** fixed returning `pageCount` in some cases ([#465](https://github.com/nestjsx/crud/pull/465))
- **typeorm** fixed critical bug with possible SQL injections when using query `?sort=` (big kudos to João Maurício)
- **typeorm** fixed filter conditions for LIKE/iLIKE operators ([#395](https://github.com/nestjsx/crud/pull/395))

## [4.4.2] - 2020-03-17

### Bug Fixes

- **crud** fixed custom routes params caused by NestJs v7 breaking changes ([#443](https://github.com/nestjsx/crud/issues/443))

## [4.4.1] - 2019-12-28

### Bug Fixes

- **crud** fixed `CrudRequestInterceptor` validation status code from 500 to 400 ([#374](https://github.com/nestjsx/crud/issues/374), [#247](https://github.com/nestjsx/crud/issues/247))

## [4.4.0] - 2019-12-27

### Features

- **crud** added `serialize` to the global options

## [4.3.0] - 2019-12-21

### Features

- **crud** added `dto` to the `CrudOptions` ([#132](https://github.com/nestjsx/crud/issues/132))
- **crud** added `serialize` to the `CrudOptions`
- **crud** added `search` query param and a new search condition api
- **crud** added new condition operators: `$eqL`, `$neL`, `$startsL`, `$endsL`, `$contL`, `$exclL`, `$inL`, `$notinL` for case insensitive queries ([#77](https://github.com/nestjsx/crud/issues/77))
- **crud** added `@crudAuth()` class decorator for authorized requests

### Improvements

- **crud** `CrudRequestInterceptor` can be used for both crud and non-crud controllers or for custom routes within crud controller
- **crud** support `@nestjs/swagger` major versions: v3 and v4 ([#340](https://github.com/nestjsx/crud/issues/340))
- **crud** added `returnShallow` option to the `CrudOptions.routes` `createOneBase`, `updateOneBase`, `replaceOneBase` methods ([#158](https://github.com/nestjsx/crud/issues/158))
- **crud** added `alias` to the `CrudOptions.join` ([#350](https://github.com/nestjsx/crud/issues/55))
- **crud** added `alwaysPaginate` to the `CrudOptions.query`, can be used globally as well ([#213](https://github.com/nestjsx/crud/issues/213))
- **crud** `CrudOptions.query.filter` can be a function that returns transformed `search` object
- **crud** added `disabled` for an objects withing `CrudOptions.params`
- **request** query builder: now uses [qs](https://www.npmjs.com/package/qs) package
- **request** query builder: `filter` and `or` methods can accept array of filter objects
- **typeorm** changed visibility of all methods ([#226](https://github.com/nestjsx/crud/issues/226))
- **typeorm** use `ILIKE` for PostgreSQL ([#212](https://github.com/nestjsx/crud/issues/212))

### Bug Fixes

- **crud** swagger: fixed response models ([#350](https://github.com/nestjsx/crud/issues/350))
- **crud** swagger: fixed query params ([#196](https://github.com/nestjsx/crud/issues/196))
- **crud** swagger: fixed renamed params ([#283](https://github.com/nestjsx/crud/issues/283))
- **crud** swagger: fixed swagger method decoration on overridden methods
- **crud** query parser: fixed parsing integers when it's a big int
- **typeorm** fixed load embedded entities ([#138](https://github.com/nestjsx/crud/issues/138))
- **typeorm** fixed left join issues ([#31](https://github.com/nestjsx/crud/issues/31), [#98](https://github.com/nestjsx/crud/issues/98))
- **typeorm** fixed composite key joins ([#238](https://github.com/nestjsx/crud/issues/238))
- **typeorm** fixed entity events ([#51](https://github.com/nestjsx/crud/issues/51))
- **typeorm** all methods return entity instances ([#259](https://github.com/nestjsx/crud/issues/259))

## [4.2.0] - 2019-07-26

### Features

- **crud** added support for older versions of `UUID` ([#186])

### Bug Fixes

- **crud** fixed `BulkDto` swagger description ([#159])
- **crud** fixed `CrudRequestInterceptor` request parsing
- **requests** added `@nestjsx/util` as a dependency ([#184])
- **requests** fixed condition operators mapping ([#148])
- **requests** fixed ISO date string validation ([#161])
- **typeorm** fixed filtering and sorting by nested fields ([#105])
- **typeorm** fixed `too many nested levels` exception ([#87])
- **typeorm** fixed pagination `pageCount` ([#179])

### Deps

- **dev** updated deps

## [4.1.0] - 2019-06-27

### Features

- **crud** added `PUT` request handling ([#107])
- **requests** added creating request builder with params ([#131])
- **requests** improved query params naming parsing ([#101])

### Bug Fixes

- **crud** set decorators after Swagger so metadata can be overwritten
- **requests** added support for ISO-8610 date strings

## [4.0.1] - 2019-06-21

### Bug Fixes

- **requests** fixed query parser to properly accept numbers and booleans ([#97])

## [4.0.0] - 2019-06-12

### BREAKING CHANGES

- **crud:** changed `CrudOptions` ([docs](https://github.com/nestjsx/crud/wiki/Controllers#options))
- **crud:** remove decorators: `@ParsedOptions`, `@ParsedParams`, `@ParsedQuery`. Add decorator `@ParsedRequest` instead.
- **crud:** change interfaces
- **services:** remove `RestfulOptions` from services
- **services:** changed base abstract class

### Features

- **repo:** refactor to monorepository
- **docs:** new [documentation](https://github.com/nestjsx/crud/wiki)
- **packages:** totally refactor `@nestjsx/crud` to be service (ORM) agnostic
- **packages:** add `@nestjsx/crud-typeorm` ([docs](https://github.com/nestjsx/crud/wiki/ServiceTypeorm))
- **packages:** add `@nestjsx/crud-request` ([docs](https://github.com/nestjsx/crud/wiki/Requests#description), [#53])
- **crud:** add global options ([docs](https://github.com/nestjsx/crud/wiki/Controllers#global-options), [#64])
- **crud:** add eager relations option ([#54], [#67])

### Bug Fixes

- several fixes

[4.6.2]: https://github.com/nestjsx/crud/compare/v4.6.1...v4.6.2
[4.6.1]: https://github.com/nestjsx/crud/compare/v4.6.0...v4.6.1
[4.6.0]: https://github.com/nestjsx/crud/compare/v4.5.0...v4.6.0
[4.5.0]: https://github.com/nestjsx/crud/compare/v4.4.5...v4.5.0
[4.4.5]: https://github.com/nestjsx/crud/compare/v4.4.4...v4.4.5
[4.4.4]: https://github.com/nestjsx/crud/compare/v4.4.3...v4.4.4
[4.4.3]: https://github.com/nestjsx/crud/compare/v4.4.2...v4.4.3
[4.4.2]: https://github.com/nestjsx/crud/compare/v4.4.1...v4.4.2
[4.4.1]: https://github.com/nestjsx/crud/compare/v4.4.0...v4.4.1
[4.4.0]: https://github.com/nestjsx/crud/compare/v4.3.0...v4.4.0
[4.3.0]: https://github.com/nestjsx/crud/compare/v4.2.0...v4.3.0
[4.2.0]: https://github.com/nestjsx/crud/compare/v4.1.0...v4.2.0
[4.1.0]: https://github.com/nestjsx/crud/compare/v4.0.1...v4.1.0
[4.0.1]: https://github.com/nestjsx/crud/compare/v4.0.0...v4.0.1
[4.0.0]: https://github.com/nestjsx/crud/compare/v.3.2.0...v4.0.0
[#97]: https://github.com/nestjsx/crud/issues/97
[#53]: https://github.com/nestjsx/crud/issues/53
[#64]: https://github.com/nestjsx/crud/issues/64
[#54]: https://github.com/nestjsx/crud/issues/54
[#67]: https://github.com/nestjsx/crud/issues/67
[#107]: https://github.com/nestjsx/crud/issues/107
[#131]: https://github.com/nestjsx/crud/issues/131
[#101]: https://github.com/nestjsx/crud/issues/101
[#186]: https://github.com/nestjsx/crud/pull/186
[#184]: https://github.com/nestjsx/crud/issues/184
[#148]: https://github.com/nestjsx/crud/issues/148
[#105]: https://github.com/nestjsx/crud/issues/105
[#87]: https://github.com/nestjsx/crud/issues/87
[#159]: https://github.com/nestjsx/crud/issues/159
[#161]: https://github.com/nestjsx/crud/issues/161
[#179]: https://github.com/nestjsx/crud/issues/179
