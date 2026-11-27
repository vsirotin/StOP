# ts-stop-test-node — Release notes

## Version: 1.0.3 build 5
test: Smoke test of the history target `<<<` through the SDK; the new SDK script `render-drawio.js` is in the list of shipped scripts (Refs #6).

## Version: 1.0.2 build 4
doc: Added dev-scripts for local integration testing (clear-ts-stop-lib-and-sdk.sh).

## Version: 1.0.1 build 3
doc: README.md and DEVELOPMENT.md updated.

## Version: 1.0.0 build 2
dist: Updated to validate the @vsirotin/ts-stop-sdk package; test-imports.js uses require.resolve for package root.

## Version: 1.0.0 build 1
dist: Renamed from ts-stop-local-test to ts-stop-test-node. Now validates the @vsirotin/ts-stop-sdk package (which depends on the @vsirotin/ts-stop library).