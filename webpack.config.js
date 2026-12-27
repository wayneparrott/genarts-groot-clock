const path = require('path')
const CopyPlugin = require('copy-webpack-plugin')
const { Compilation, sources } = require('webpack')

/**
 * Gives the script a new address in the page for each version. Browsers keep files for a while,
 * and an old script on a new page can fail to start the clock.
 */
class VersionedScriptPlugin {
    apply(compiler) {
        compiler.hooks.thisCompilation.tap('VersionedScript', compilation => {
            const stage = Compilation.PROCESS_ASSETS_STAGE_REPORT // once the hashes are final
            compilation.hooks.processAssets.tap({ name: 'VersionedScript', stage }, () => {
                const { hash } = compilation.entrypoints.get('main').getEntrypointChunk()
                compilation.updateAsset('index.html', page => {
                    const html = page.source().toString()
                    const versioned = html.replace(/index\.js(?=["'\s>])/, `index.js?v=${hash}`)
                    if (versioned == html) throw new Error('index.html does not load index.js')
                    return new sources.RawSource(versioned)
                })
            })
        })
    }
}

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
    // three.js alone is larger than webpack's default 244 KiB size warning, and so are the voices of the brothers
    performance: { maxAssetSize: 1200000, maxEntrypointSize: 1200000 },
    plugins: [
        new CopyPlugin({ patterns: ['src/index.html'] }),
        new VersionedScriptPlugin()
    ]
}
