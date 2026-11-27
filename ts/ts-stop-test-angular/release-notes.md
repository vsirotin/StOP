# ts-stop-test-angular — Release notes

## Version: 1.0.6 build 7
test: Depends on `@vsirotin/ts-stop` `^3.15.0`; smoke test of the history target `<<<` (shown in the page, test `test_app_history_back`) (Refs #6).

## Version: 1.0.5 build 6
doc: Verified the local ts-stop-lib integration scripts (clear/install-ts-stop-lib.sh) still work after the tsconfig moduleResolution change; test target passes with the locally built library.

## Version: 1.0.4 build 5
fix: tsconfig.json moduleResolution changed from deprecated node10 to bundler (with module esnext); removes the TS deprecation error in the editor.

## Version: 1.0.3 build 4
test: Added working test target (@angular/build:unit-test with vitest) and app.spec.ts smoke-test.

## Version: 1.0.2 build 3
fix: Angular web app is now fully functional — added angular.json, start script, and missing @angular dependencies; fixed serve script.

## Version: 1.0.1 build 2
doc: README.md and DEVELOPMENT.md updated.

## Version: 1.0.0 build 2
feat: Reads the library version via VERSION export from @vsirotin/ts-stop; conventional src/ layout.

## Version: 1.0.0 build 1
feat: New Angular smoke-test project that loads the actual @vsirotin/ts-stop library and reports its version.