module.exports = {
    extends: ['../../.eslintrc.js'],
    rules: {
        'import/no-extraneous-dependencies': ['off', { devDependencies: ['**/*.spec.*', '**/*.test.*', '**/*.d.ts*'] }],
        'import/no-unresolved': 'off',
        'simple-import-sort/imports': 'warn',
        'prettier/prettier': 'warn',
        'no-await-in-loop': 'off',
        'no-loop-func': 'off',
        '@typescript-eslint/no-this-alias': 'off',
        '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
};
