const { ALIASES, MINIMIZERS, plugins, rules } = require('./constants');
const path = require('path');
const nodeExternals = require('webpack-node-externals');

module.exports = function () {
    return {
        context: path.resolve(__dirname, '../src'),
        entry: './index.tsx',
        externals: [nodeExternals()],
        mode: 'development',
        module: { rules: rules() },
        optimization: { chunkIds: 'named', minimize: false, minimizer: MINIMIZERS },
        output: { filename: 'js/[name].js', publicPath: '/' },
        plugins: plugins(),
        resolve: { alias: ALIASES, extensions: ['.js', '.jsx', '.ts', '.tsx'] },
        target: 'node',
    };
};
