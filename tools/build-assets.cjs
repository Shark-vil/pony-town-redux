const { Duplex } = require('node:stream');

function parseChangelog(text) {
	const releases = [];
	for (const source of text.split(/\r?\n/)) {
		const line = source.trimStart();
		if (line.startsWith('## ')) {
			releases.push({ version: line.slice(3).trim(), changes: [] });
		} else if (line && !/^#+\s|^---\s*$/.test(line)) {
			const change = line.replace(/^[-*]\s+/, '').replace(/^\[test\]/, '<span class="badge badge-secondary">test</span>');
			releases.at(-1)?.changes.push(change);
		}
	}
	return releases;
}

async function optimizeImage(data) {
	// loading.gif is a PNG and season1.png is a JPEG. Keep their public names.
	if (data.length >= 8 && data.readUInt32BE(0) === 0x89504e47 && data.readUInt32BE(4) === 0x0d0a1a0a) {
		return require('@napi-rs/image').losslessCompressPng(data, { strip: true });
	}
	if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
		return require('@napi-rs/image').compressJpeg(data);
	}
	const header = data.toString('latin1', 0, 6);
	if (header === 'GIF87a' || header === 'GIF89a') {
		return require('@movable/gifsicle-wasm')(data);
	}
	return data;
}

function optimizeImages() {
	return Duplex.from(async function* (files) {
		for await (const file of files) {
			if (file.isBuffer()) file.contents = await optimizeImage(file.contents);
			yield file;
		}
	});
}

module.exports = { parseChangelog, optimizeImages };
