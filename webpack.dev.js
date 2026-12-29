const path = require('path');
const common = require('./webpack.common.js');
const config = require(path.resolve(__dirname, process.env.PONY_DEV_CONFIG || 'config.json'));

module.exports = {
	...common(true, { TOOLS: true, BETA: true, TIMING: true }),
	mode: 'development',
	entry: {
		'bootstrap': './ts/bootstrap',
		'bootstrap-admin': './ts/bootstrap-admin',
		'bootstrap-tools': './ts/bootstrap-tools',
	},
	devtool: 'cheap-module-source-map',
	devServer: {
		host: '127.0.0.1',
		port: 8091,
		// The local game loads scripts from the same loopback host on a different port.
		allowedOrigins: [new URL(config.host).origin],
		static: false,
		hot: true,
		devMiddleware: { publicPath: '/assets/scripts/' },
		liveReload: true,
		// Gulp writes the admin stylesheet last. Reload once after the four stylesheets are ready.
		watchFiles: ['build/assets-admin/styles/style-admin.css', 'build/**/*.js'],
	},
	stats: 'minimal',
	output: {
		path: path.resolve(__dirname, 'build/assets/scripts'),
		publicPath: 'auto',
		crossOriginLoading: 'anonymous',
		filename: '[name].js',
		pathinfo: false,
	},
	watchOptions: { ignored: /node_modules/ },
	optimization: {
		splitChunks: {
			cacheGroups: {
				default: false,
				defaultVendors: false,
				vendor: {
					test: /[\\/]node_modules[\\/]/,
					name: 'vendor',
					chunks: 'all',
				},
			},
		},
	},
};
