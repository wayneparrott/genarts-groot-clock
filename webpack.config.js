const path = require('path')
const CopyPlugin = require('copy-webpack-plugin')

module.exports = {
    mode: 'development',
    devtool: 'source-map',
    entry: './src/index.ts',
    output: {
        path: path.resolve(__dirname, 'dist'),
        filename: 'index.js',
        clean: true
    },
    module: {
        rules: [
            { test: /\.ts$/, use: 'ts-loader', exclude: /node_modules/ }
        ]
    },
    resolve: { extensions: ['.ts', '.js'] },
    // three.js alone is larger than webpack's default 244 KiB size warning
    performance: { maxAssetSize: 1000000, maxEntrypointSize: 1000000 },
    plugins: [
        new CopyPlugin({ patterns: ['src/index.html'] })
    ]
}
