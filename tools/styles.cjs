const path = require('node:path');
const autoprefixer = require('autoprefixer');
const cssnano = require('cssnano');

exports.sassOptions = {
	loadPaths: [path.resolve(__dirname, '../src/styles'), path.resolve(__dirname, '../node_modules')],
	// Bootstrap 5 still shares Sass variables across partials via @import.
	quietDeps: true,
	silenceDeprecations: ['import'],
};

exports.postcssPlugins = development => development ? [autoprefixer()] : [autoprefixer(), cssnano()];
