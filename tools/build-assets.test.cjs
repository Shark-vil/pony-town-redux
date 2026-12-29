const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { createCanvas, loadImage } = require('canvas');
const { parseChangelog, optimizeImages } = require('./build-assets.cjs');

test('group changelog entries by release and flatten nested sections and bullets', () => {
	const markdown = [
		'# Dev Changelog', '', '## First', '### Group', '- Entry', '  - [test] Detail  ', '---',
		'## Next', 'A paragraph', '* Another change',
	].join('\r\n');
	assert.deepEqual(parseChangelog(markdown), [
		{ version: 'First', changes: ['Entry', '<span class="badge badge-secondary">test</span> Detail  '] },
		{ version: 'Next', changes: ['A paragraph', 'Another change'] },
	]);
	assert.deepEqual(parseChangelog(''), []);
});

async function pixels(data) {
	const image = await loadImage(data);
	const { width, height } = image;
	const context = createCanvas(width, height).getContext('2d');
	context.drawImage(image, 0, 0);
	return { width, height, data: Buffer.from(context.getImageData(0, 0, width, height).data) };
}

test('optimize PNG, JPEG and GIF by content and pass other asset types through', async () => {
	const names = ['loading.gif', 'update_previews/season1.png', 'loading-pony.gif'];
	const originals = names.map(name => fs.readFileSync(path.join(__dirname, '../assets/images', name)));
	originals.push(Buffer.from('other binary data'));
	const stream = optimizeImages();
	for (const contents of originals) stream.write({ contents, isBuffer: () => true });
	stream.end();
	let i = 0;
	for await (const { contents } of stream) {
		const original = originals[i++];
		if (i <= names.length) {
			assert.deepEqual(await pixels(contents), await pixels(original));
		} else {
			assert.equal(contents, original);
		}
	}
	assert.equal(i, originals.length);
});
