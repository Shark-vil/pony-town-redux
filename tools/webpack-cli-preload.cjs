// shortcut: webpack-cli 3's compile cache treats ESM dependencies as CommonJS, remove this preload when upgrading the CLI.
process.env.DISABLE_V8_COMPILE_CACHE = '1';
