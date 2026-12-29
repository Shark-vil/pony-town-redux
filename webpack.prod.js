const path = require('path');
const webpack = require('webpack');
const TerserPlugin = require('terser-webpack-plugin');
const { BundleAnalyzerPlugin } = require('webpack-bundle-analyzer');
const common = require('./webpack.common.js');
const config = require(path.resolve(__dirname, process.env.PONY_DEV_CONFIG || 'config.json'));

const analytics = config.analytics ? `
	window.startAnalytics = function() {
		window['ga-disable-${config.analytics.trackingID}'] = false;
		if (window.ga) return;
		(function(i, s, o, g, r, a, m) {i['GoogleAnalyticsObject']=r; i[r]=i[r]||function() {
		(i[r].q=i[r].q||[]).push(arguments) }, i[r].l=1*new Date(); a=s.createElement(o),
		m=s.getElementsByTagName(o)[0]; a.async=1; a.src=g; m.parentNode.insertBefore(a, m)
		}) (window, document, 'script', '//www.google-analytics.com/analytics.js', 'ga');
		ga('create', '${config.analytics.trackingID}', 'auto');
		ga('send', 'pageview');
	};
	window.stopAnalytics = function() { window['ga-disable-${config.analytics.trackingID}'] = true; };
` : ``;

const entries = ['app', 'admin', 'tools'];

module.exports = (args = {}) => {
	const scripts = args.main || args.analyze ? [entries[0]] : args.admin ? [entries[1]] : entries;
	const builds = scripts.map(role => {
		const script = role === 'app' ? 'bootstrap' : 'bootstrap-' + role;
		const flags = { TOOLS: role !== 'app', BETA: !!args.beta, TIMING: !!args.timing };
		const base = common(false, flags, 'tsconfig-aot-' + role + '.json');
		const assets = role === 'admin' ? 'assets-admin' : 'assets';
		return {
			...base,
			name: script,
			mode: 'production',
			performance: { maxEntrypointSize: 10000000, maxAssetSize: 10000000 },
			entry: { [script]: './ts/' + script },
			output: {
				filename: '[name]-[contenthash:10].js',
				path: path.resolve(__dirname, 'build', assets, 'scripts'),
				publicPath: '/' + assets + '/scripts/',
			},
			devtool: script === 'bootstrap' ? 'source-map' : false,
			optimization: {
				minimizer: [new TerserPlugin({
					parallel: 1,
					extractComments: false,
					terserOptions: { ecma: 2022, mangle: !args.debug, format: { comments: false } },
				})],
			},
			plugins: [
				...base.plugins,
				analytics && script === 'bootstrap' && !args.analyze && new webpack.BannerPlugin({ banner: analytics, raw: true }),
				args.analyze && new BundleAnalyzerPlugin({ analyzerMode: 'static', openAnalyzer: false }),
			].filter(Boolean),
		};
	});
	if (!args.parallel) builds.parallelism = 1;
	return builds;
};
