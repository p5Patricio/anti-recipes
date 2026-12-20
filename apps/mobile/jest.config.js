/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  // Screen tests render full trees; the 5 s default is too tight under parallel load.
  testTimeout: 30000,
  maxWorkers: '50%',
  testMatch: ['<rootDir>/test/**/*.test.{ts,tsx}'],
  moduleNameMapper: {
    '^@/assets/(.*)$': '<rootDir>/assets/$1',
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  transformIgnorePatterns: [
    'node_modules/(?!(.pnpm/|((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg|@anti-recipes/shared))',
  ],
};
