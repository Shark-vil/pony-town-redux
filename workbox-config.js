function workerConfig(hash) {
	return {
		mode: 'production',
		swDest: 'build/sw.min.js',
		inlineWorkboxRuntime: true,
		sourcemap: false,
		globDirectory: 'build/',
		globPatterns: ['assets/**/*.{js,css,png,jpg,wasm}'],
		globIgnores: ['**/bootstrap-tools*', '**/style-tools*', '**/style-inline*'],
		dontCacheBustURLsMatching: /-[a-f0-9]{10}\./,
		maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
		templatedURLs: { '/': hash },
		cleanupOutdatedCaches: true,
		skipWaiting: true,
		clientsClaim: true,
		navigateFallback: '/',
		// Only public app navigations use the shell. Unmatched requests go directly to the network.
		navigateFallbackDenylist: [
			/^\/(?:api(?:\d+|-[\w-]+)?|auth|adm(?:in)?|assets(?:-admin)?|blep|mep|tools|reload|sw\.js)(?:[/?]|$)/i,
			/\.html(?:\?|$)/i,
		],
		runtimeCaching: [{
			urlPattern: ({ sameOrigin, url }) => sameOrigin && /^\/assets\/music\/[^/]+-[a-f0-9]{10}\.(mp3|webm)$/.test(url.pathname),
			handler: 'CacheFirst',
			options: {
				cacheName: 'music-cache',
				// Keep only complete responses. Serve byte ranges from a complete cached track.
				cacheableResponse: { statuses: [200] },
				rangeRequests: true,
				expiration: { maxAgeSeconds: 30 * 24 * 60 * 60 },
			},
		}],
	};
}

module.exports = workerConfig;

if (require.main === module) {
	const { generateSW } = require('workbox-build');
	const { HASH } = require('./src/ts/generated/hash.json');
	generateSW(workerConfig(HASH)).then(({ count, size, warnings }) => {
		for (const warning of warnings) console.warn(warning);
		console.log('Service worker precache: %d files, %d bytes', count, size);
	});
}
