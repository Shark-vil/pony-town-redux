const path = require('path');
const webpack = require('webpack');
const { AngularWebpackPlugin } = require('@ngtools/webpack');

const resource = require.resolve('./tools/angular-resource.cjs');

module.exports = (development, flags, tsconfig = 'tsconfig-aot.json') => ({
	context: path.resolve(__dirname, 'src'),
	target: ['web', 'es2022'],
	resolve: { extensions: ['.ts', '.js', '.mjs'] },
	module: {
		rules: [
			{ test: /\.ts$/, loader: '@ngtools/webpack' },
			{
				test: /\.m?js$/,
				include: /[\\/]node_modules[\\/](@angular|@fortawesome|ngx-bootstrap)[\\/]/,
				loader: 'babel-loader',
				options: {
					cacheDirectory: true,
					compact: false,
					plugins: [require.resolve('@angular/compiler-cli/linker/babel')],
				},
			},
			{ test: /\.(css|html|pug)$/, loader: resource },
			{
				test: /\.scss$/,
				use: [
					resource,
					{
						loader: 'postcss-loader',
						options: {
							postcssOptions: {
								plugins: [require('autoprefixer')(), require('cssnano')()],
							},
						},
					},
					{
						loader: 'sass-loader',
						options: { sassOptions: { loadPaths: [__dirname, path.resolve(__dirname, 'src/styles')] } },
					},
				],
			},
		],
	},
	plugins: [
		new AngularWebpackPlugin({
			tsconfig: path.resolve(__dirname, tsconfig),
			directTemplateLoading: false,
		}),
		new webpack.DefinePlugin({
			DEVELOPMENT: development, SERVER: false, TESTS: false, ...flags,
			...(!development && { ngDevMode: false }), ngJitMode: false, ngI18nClosureMode: false,
		}),
		new webpack.IgnorePlugin({ resourceRegExp: /^\.\/locale$/, contextRegExp: /moment$/ }),
	],
});
