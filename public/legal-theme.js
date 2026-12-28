(function () {
	function applyTheme() {
		const root = document.documentElement;
		let theme;

		try {
			theme = JSON.parse(localStorage.getItem('browser-settings'))?.interfaceTheme;
		} catch {
			// Fall back to the system theme if storage is unavailable or invalid.
		}

		if (theme === 'dark' || theme === 'light') {
			root.setAttribute('data-interface-theme', theme);
		} else {
			root.removeAttribute('data-interface-theme');
		}
	}

	applyTheme();
	window.addEventListener('storage', event => {
		if (event.key === 'browser-settings' || event.key === null) applyTheme();
	});
})();
