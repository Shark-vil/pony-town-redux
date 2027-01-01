import { defineConfig } from 'vitepress'

export default defineConfig({
	title: 'Pony Town Redux',
	description: 'Build a game mode with the Redux server SDK',
	themeConfig: {
		search: { provider: 'local' },
		nav: [
			{ text: 'Server SDK', link: '/api/index.html', target: '_self' },
			{ text: 'Engine API', link: '/engine/index.html', target: '_self' }
		],
		sidebar: [
			{ text: 'Start here', link: '/' },
			{ text: 'Find an API', link: '/reference' },
			{
				text: 'Network API',
				items: [
					{ text: 'Messages and Native contracts', link: '/network' },
					{ text: 'Build a mode channel', link: '/network-sdk' },
					{ text: 'Build the Native chest', link: '/network-native' },
					{ text: 'Trace a Native RPC', link: '/network-rpc' },
					{ text: 'Recipients and state', link: '/network-state' }
				]
			},
			{ text: 'Place a sign', link: '/sign' },
			{ text: 'Gather and share', link: '/gather' },
			{ text: 'Gather two branches', link: '/pine' },
			{ text: 'Reload a rule', link: '/reload' },
			{ text: 'Edit a map', link: '/editor' },
			{ text: 'Prepare a sprite and trader', link: '/studio' },
			{ text: 'Build a locked chest', link: '/blueprint' },
			{ text: 'Object logic', link: '/logic' },
			{ text: 'SDK and Blueprint', link: '/sdk-and-blueprint' },
			{ text: 'Zombie Survival', link: '/survival' },
			{ text: 'Bind an action', link: '/actions' },
			{ text: 'Add a server-only mode', link: '/mode' },
			{ text: 'Install and update a mode', link: '/distribution' },
			{ text: 'Replace a tree and sound', link: '/orchard' },
			{ text: 'Trace movement', link: '/movement' }
		]
	}
})
