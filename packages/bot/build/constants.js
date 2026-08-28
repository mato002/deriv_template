const CopyPlugin = require('copy-webpack-plugin');
const IgnorePlugin = require('webpack').IgnorePlugin;
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const CssMinimizerPlugin = require('css-minimizer-webpack-plugin');
const path = require('path');
const TerserPlugin = require('terser-webpack-plugin');
const { WebpackManifestPlugin } = require('webpack-manifest-plugin');

const { cssConfig } = require('./config');
const { css_loaders, file_loaders, html_loaders, js_loaders, IS_RELEASE } = require('./loaders-config');

const ALIASES = {
    'react/jsx-runtime.js': 'react/jsx-runtime',
    'react/jsx-runtime': 'react/jsx-runtime',
    Components: path.resolve(__dirname, '../src/Components'),
    Constants: path.resolve(__dirname, '../src/Constants'),
    Engine: path.resolve(__dirname, '../src/Engine'),
    Stores: path.resolve(__dirname, '../src/Stores'),
    Types: path.resolve(__dirname, '../src/Types'),
};

const rules = () => [
    {
        test: /\.m?js/,
        include: /node_modules/,
        resolve: { fullySpecified: false },
    },
    {
        test: /\.(js|jsx|ts|tsx)$/,
        exclude: /node_modules|__tests__/,
        include: /src/,
        use: js_loaders,
    },
    {
        test: /\.html$/,
        exclude: /node_modules/,
        use: html_loaders,
    },
    {
        test: /\.(png|jpg|gif|woff|woff2|eot|ttf|otf)$/,
        exclude: /node_modules/,
        use: file_loaders,
    },
    {
        test: /\.css$/,
        include: /node_modules/,
        use: [MiniCssExtractPlugin.loader, 'css-loader'],
    },
    {
        test: /\.(sc|sa|c)ss$/,
        exclude: /node_modules/,
        use: css_loaders,
    },
];

const MINIMIZERS = !IS_RELEASE ? [] : [new TerserPlugin({ test: /\.js$/, parallel: 2 }), new CssMinimizerPlugin()];

const plugins = () => [
    new IgnorePlugin({ resourceRegExp: /^\.\/locale$/, contextRegExp: /moment$/ }),
    new MiniCssExtractPlugin(cssConfig()),
    new CopyPlugin({
        patterns: [
            {
                from: path.resolve(__dirname, '../../../node_modules/blockly/media'),
                to: 'bot/media',
                noErrorOnMissing: true,
            },
        ],
    }),
    ...(IS_RELEASE
        ? []
        : [
              new WebpackManifestPlugin({
                  fileName: 'bot/asset-manifest.json',
                  filter: file => file.name !== 'CNAME',
              }),
          ]),
];

module.exports = {
    IS_RELEASE,
    ALIASES,
    plugins,
    rules,
    MINIMIZERS,
};
