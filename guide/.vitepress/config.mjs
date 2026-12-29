import { defineConfig } from 'vitepress'

export default defineConfig({
	title: 'Pony Town Redux',
	description: 'Build a game mode with the Redux server SDK',
	themeConfig: {
		search: { provider: 'local' },
		nav: [{ text: 'Server SDK', link: '/api/index.html', target: '_self' }],
		sidebar: [
			{ text: 'Start here', link: '/' },
			{ text: 'Place a sign', link: '/sign' },
			{ text: 'Gather and share', link: '/gather' },
			{ text: 'Gather two branches', link: '/pine' },
			{ text: 'Replace a tree and sound', link: '/orchard' },
			{ text: 'Trace movement', link: '/movement' }
		]
	}
})
