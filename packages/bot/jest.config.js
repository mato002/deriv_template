const baseConfigForPackages = require('../../jest.config.base');

module.exports = {
    ...baseConfigForPackages,
    moduleNameMapper: {
        ...baseConfigForPackages.moduleNameMapper,
        '^Components/(.*)$': '<rootDir>/src/Components/$1',
        '^Constants/(.*)$': '<rootDir>/src/Constants/$1',
        '^Engine/(.*)$': '<rootDir>/src/Engine/$1',
        '^Stores/(.*)$': '<rootDir>/src/Stores/$1',
        '^Types$': '<rootDir>/src/Types/index.ts',
        '^blockly/javascript$': '<rootDir>/../../__mocks__/styleMock.js',
        '^blockly$': '<rootDir>/../../__mocks__/styleMock.js',
        '@deriv-com/ui': '<rootDir>/../../__mocks__/deriv-com.ui.mock.js',
    },
};
