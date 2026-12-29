const pug = require('pug');

module.exports = function (source) {
	if (this.resourcePath.endsWith('.pug')) {
		const render = pug.compile(source, { filename: this.resourcePath, doctype: 'html' });
		for (const filename of render.dependencies) this.addDependency(filename);
		source = render();
	}
	// Angular builds resources as separate entry points. Webpack skips JS output for asset/source entries.
	return 'module.exports = ' + JSON.stringify(source) + ';';
};
