# Contributing

## Development

```shell
yarn install
yarn build
docker compose up -d --wait
yarn test:coverage
```

`yarn test:coverage` runs the whole suite against MySQL, then against Postgres. The coverage thresholds are checked on the Postgres run.

### Supported versions

The `peerDependencies` of the packages declare the versions the library supports. The pull request checks run the suite on three combinations of them:

| NestJS | `@nestjs/swagger` | `@nestjs/typeorm` | TypeORM | Express |
| ------ | ----------------- | ----------------- | ------- | ------- |
| 12     | 12                | 12                | 1       | 5       |
| 11     | 11                | 11                | 1       | 5       |
| 10     | 7                 | 10                | 0.3     | 4       |

The first one is the content of `yarn.lock`. To run another one locally, install its packages over it, with the list given in `.github/workflows/main.yml`, for example:

```shell
yarn add -W @nestjs/common@^11 @nestjs/core@^11 @nestjs/platform-express@^11 @nestjs/testing@^11 @nestjs/swagger@^11 @nestjs/typeorm@^11
yarn build && yarn typecheck && yarn test:coverage
git checkout package.json yarn.lock && yarn install --frozen-lockfile
```

The last line puts the versions of `yarn.lock` back. Do not commit the `package.json` and `yarn.lock` changed by `yarn add`.

When a range of `peerDependencies` changes, change the combinations of `.github/workflows/main.yml` and this table with it.

## Commit messages

The changelog and the next version number are generated from the commit messages on `master`, so they follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<optional scope>): <description>
```

| Type                                                | Use it for                                   | Changelog section | Opens a release                |
| --------------------------------------------------- | -------------------------------------------- | ----------------- | ------------------------------ |
| `feat`                                              | a new feature                                | Features          | yes, minor                     |
| `fix`                                               | a bug fix                                    | Bug Fixes         | yes, patch                     |
| `perf`                                              | a performance improvement                    | Performance       | no, listed in the next release |
| `revert`                                            | reverting a previous commit                  | Reverts           | no, listed in the next release |
| `docs`                                              | documentation only                           | Documentation     | no, listed in the next release |
| `test`, `ci`, `build`, `refactor`, `style`, `chore` | changes that users of the library do not see | hidden            | no                             |

Only `feat` and `fix` commits (and breaking changes) open a release pull request.

A breaking change is marked with `!` after the type (`feat!: ...`) or with a `BREAKING CHANGE:` footer. It bumps the major version and gets its own section at the top of the entry.

Write the description for someone who uses the library: it is copied as is into the changelog.

## Pull requests

- Use a Conventional Commits title for the pull request.
- Maintainers merge with **Squash and merge**, so the title of the pull request becomes the commit message on `master`, and therefore the changelog line.
- Add or update tests with every change of behavior.

## Releases

Releases are prepared by [release-please](https://github.com/googleapis/release-please). The four packages always share the same version.

1. Each push to `master` updates a pull request named `chore: release x.y.z`. It contains the new `CHANGELOG.md` entry and the version bump of `lerna.json` and of every `package.json`.
2. Review that pull request. To reword an entry, edit the body of the pull request that introduced the change and add:

   ```
   BEGIN_COMMIT_OVERRIDE
   fix: the message you want in the changelog
   END_COMMIT_OVERRIDE
   ```

   The release pull request is regenerated on the next push to `master`. Do not edit `CHANGELOG.md` by hand on the release branch: the edit is lost when the pull request is regenerated.

3. Merge the release pull request. This creates the `vx.y.z` tag and the GitHub Release, then the same workflow run tests and publishes the four packages to npm.
4. Check the `publish` job of the `Release Please` workflow run. If it fails, fix the cause, then start the workflow by hand: Actions > Release Please > Run workflow, with the tag of the release (for example `v5.3.6`). Packages already published are skipped. **Re-run failed jobs** only helps when the workflow file itself did not need a fix, because a re-run uses the workflow file of the original commit.

### Publishing setup

Packages are published with [npm trusted publishing](https://docs.npmjs.com/trusted-publishers): the workflow authenticates with OIDC and no npm token is stored in the repository. Each of the four packages has a trusted publisher configured on npmjs.com (package > Settings > Trusted publishing):

| Field                | Value                |
| -------------------- | -------------------- |
| Publisher            | GitHub Actions       |
| Organization or user | `gid-oss`            |
| Repository           | `dataui-nestjs-crud` |
| Workflow filename    | `release-please.yml` |
| Environment name     | empty                |
| Allowed actions      | `npm publish`        |

Renaming the workflow file, the repository or the organization breaks publishing until these settings are recreated.

### Publishing by hand

If the workflow cannot publish, publish from an up-to-date `master` (you need to be logged in with publish rights on the `@dataui` scope):

```shell
git checkout master && git pull
docker compose up -d --wait
yarn install --frozen-lockfile
yarn test:coverage
yarn release:publish
```

`yarn release:publish` rebuilds and publishes the versions already written in the `package.json` files. Do not use `yarn pub` after a release pull request: it would bump the versions a second time.

### Notes

- The tests do not run automatically on the release pull request, because it is opened with the default `GITHUB_TOKEN`. Close and reopen it to trigger them.
- To force a version, add a `Release-As: x.y.z` footer to a commit on `master`.
- Security fixes: describe the fix in a `fix:` commit, then add the advisory identifier to the release notes before publishing.
