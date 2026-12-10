module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src', '<rootDir>/test', '<rootDir>/tutorial'],
  testMatch: [
    '**/__tests__/**/*.ts',
    '**/?(*.)+(spec|test).ts'
  ],
  transform: {
    '^.+\\.ts$': 'ts-jest',
  },
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.d.ts',
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'html'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  // #7 behaviour injection is temporarily off (interfaces and tests only, no implementation yet):
  // its tests are not run. Remove the #7 patterns when the work on #7 resumes (site-map.md, "Temporarily off").
  testPathIgnorePatterns: [
    '/node_modules/',
    '<rootDir>/test/sfsm/validate-injection.test.ts', // #7
  ],
  verbose: true
};