const { createHash } = require('crypto')
const path = require('path')
const CopyPlugin = require('copy-webpack-plugin')
const { Compilation, sources } = require('webpack')

/**
 * Gives the script a new address in the page for each version. Browsers keep files for a while,
 * and an old script on a new page can fail to start the clock. The picture for shared links gets
 * one too, as sites like LinkedIn keep pictures for days.
 */
class VersionedFilesPlugin {
    apply(compiler) {
        compiler.hooks.thisCompilation.tap('VersionedFiles', compilation => {
            const stage = Compilation.PROCESS_ASSETS_STAGE_REPORT // once the hashes are final
            compilation.hooks.processAssets.tap({ name: 'VersionedFiles', stage }, () => {
                const { hash } = compilation.entrypoints.get('main').getEntrypointChunk()
                const picture = compilation.getAsset('link-preview.jpg').source.buffer()
                const versions = {
                    'index.js': hash,
                    'link-preview.jpg': createHash('sha256').update(picture).digest('hex').slice(0, 20)
                }
                compilation.updateAsset('index.html', page => {
                    let versioned = page.source().toString()
                    for (const [file, version] of Object.entries(versions)) {
                        const html = versioned
                        versioned = html.replace(new RegExp(`${file.replace('.', '\\.')}(?=["'\\s>])`), `${file}?v=${version}`)
                        if (versioned == html) throw new Error(`index.html does not name ${file}`)
                    }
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
        new CopyPlugin({ patterns: ['src/index.html', 'src/link-preview.jpg'] }),
        new VersionedFilesPlugin()
    ]
}
