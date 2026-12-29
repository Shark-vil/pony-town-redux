const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const sass = require('sass');
const { sassOptions } = require('./styles.cjs');

function compile(file) {
	return sass.compile(path.resolve(__dirname, '../src', file), sassOptions).css;
}

test('Bootstrap uses the project colors, gutters and application-specific components', () => {
	for (const role of ['', '-admin', '-tools', '-inline']) {
		const css = compile(`styles/style${role}.scss`);
		assert.match(css, /--grass-color: #90ee90;/);
		assert.equal(css.includes('--bs-success-rgb: 92, 184, 92;'), role !== '-inline');
		assert.equal(css.includes('--bs-gutter-x: 30px;'), role !== '-inline');
		assert.equal(css.includes('.visually-hidden,'), role !== '-inline');
		assert.equal(css.includes('.table-sm >'), role === '-admin' || role === '-tools');
		if (role !== '-inline') {
			assert.doesNotMatch(css, /\.form-inline \.form-control\s*[,{]/);
			assert.match(css, /\.clearfix::after \{/);
			assert.match(css, /\.text-truncate \{[^}]*text-overflow: ellipsis;/);
			assert.match(css, /\.dropdown-menu \{\s*top: 100%;\s*left: 0;/);
			assert.match(css, /\.dropdown-in-outlet \{[^}]*\sleft: 0;[^}]*\stop: 0;/);
		}
	}
});

test('the character screen keeps the tablet breakpoint and component styles stay local', () => {
	const css = compile('ts/components/app/character/character.scss');
	assert.match(css, /max-width: 767\.98px/);
	assert.match(css, /max-width: 575\.98px/);
	assert.doesNotMatch(css, /:root|\.btn-primary/);
	const slider = compile('ts/components/shared/slider-bar/slider-bar.scss');
	assert.match(slider, /padding: 2px 11px/);
});

test('chat uses the content width for lines and collapses tab captions only below 350px', () => {
	const css = compile('ts/components/shared/chat-log/chat-log.scss');
	assert.match(css, /\.chat-log-content \{[^}]*container-type: inline-size;/);
	assert.match(css, /\.chat-log-scroll-inner-inner \{[^}]*width: 100cqi;/);
	assert.match(css, /@container \(width < 350px\) \{[^@]*\.chat-tab-caption \{[^}]*display: none;/);
});

test('the timeline overrides the cell text color on light frames', () => {
	const css = compile('ts/components/tools/tools-animation/tools-animation.scss');
	assert.match(css, /\.table-frames \{[^}]*--bs-table-color: #444;/);
});

test('only Bootstrap partials need legacy Sass imports', () => {
	for (const file of fs.globSync('src/**/*.scss')) {
		const imports = fs.readFileSync(file, 'utf8').match(/^\s*@import .+/gm) || [];
		for (const line of imports) assert.match(line.trim(), /^@import "bootstrap\/scss\//, file);
	}
});
