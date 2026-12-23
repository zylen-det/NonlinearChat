## Trace root cause first. Patching is the last choice

## Repository scope

This repo is a standalone local tool and reusable canvas UI source. Do not add Sites/plugin adapters, remote persistence clients, host protocols, account authorization, or platform bootstraps. UI callback types may remain transport-free; concrete implementations belong in the consuming private repo. Run `npm run check:public` after boundary changes.

Dependencies must point from a consumer to this package, never from public to a private repo. Reuse the same UI through props, callbacks and children; do not duplicate the canvas UI in consumers. See [UI reuse and repository boundary](docs/integration.md).

## Canvas UI version

- Settings displays the shared canvas UI version as a plain, background-free span for debugging deployed builds. The source of truth is `Infinity-Explainer-public/src/version.ts` (`CANVAS_VERSION`); Cloudflare uses the synced `packages/core/src/version.ts`.
- For every change to canvas UI or behavior, bump this version once per delivered change using `MAJOR.MINOR.PATCH`: increment PATCH for compatible fixes, MINOR for compatible features (reset PATCH to 0), and MAJOR for incompatible changes (reset MINOR and PATCH to 0). During 0.x development, use MINOR for incompatible changes and keep MAJOR at 0 until the stable 1.0.0 release. Documentation-only changes do not require a bump.
- Make the version change in Public first, then sync the version and affected shared source/styles into Cloudflare `packages/core` in the same change. Verify the version is visible in Cloudflare canvas Settings before considering the UI change complete. This is the canvas UI version, independent of the Cloudflare service/package version.

## Testing

- Prefer e2e: tests prove the built thing works (real binary/app/user flows), not that functions match expectations.
- Delete tests whose scope duplicates e2e or each other.
- Unit tests only for what e2e cannot reasonably cover (pure algorithms, edge parsing); state why.
- Expect total LOC to shrink when refactoring tests.
