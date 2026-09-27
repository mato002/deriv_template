const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const path = require('path');

const IS_RELEASE =
    process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging' || process.env.NODE_ENV === 'test';

const js_loaders = [
    {
        loader: 'babel-loader',
        options: {
            cacheDirectory: true,
            rootMode: 'upward',
        },
    },
];

const html_loaders = [{ loader: 'html-loader' }];

const file_loaders = [
    {
        loader: 'file-loader',
        options: { name: '[path][name].[ext]' },
    },
];

const css_loaders = [
    { loader: MiniCssExtractPlugin.loader },
    {
        loader: 'css-loader',
        options: {
            sourceMap: !IS_RELEASE,
            import: url => !(/^https?:\/\//.test(url) || url.startsWith('//')),
        },
    },
    {
        loader: 'postcss-loader',
        options: {
            sourceMap: !IS_RELEASE,
            postcssOptions: { config: path.resolve(__dirname) },
        },
    },
    { loader: 'resolve-url-loader', options: { sourceMap: true } },
    { loader: 'sass-loader', options: { sourceMap: !IS_RELEASE } },
    {
        loader: 'sass-resources-loader',
        options: {
            resources: [
                path.resolve(__dirname, '../../../packages/shared/src/styles/constants/layout.scss'),
                path.resolve(__dirname, '../../../packages/shared/src/styles/mixins.scss'),
                path.resolve(__dirname, '../../../packages/shared/src/styles/fonts.scss'),
                path.resolve(__dirname, '../../../packages/shared/src/styles/inline-icons.scss'),
                path.resolve(__dirname, '../../../packages/shared/src/styles/devices.scss'),
            ],
        },
    },
];

module.exports = {
    js_loaders,
    html_loaders,
    file_loaders,
    css_loaders,
    IS_RELEASE,
};
