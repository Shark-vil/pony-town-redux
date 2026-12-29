const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ESLint } = require('eslint');

test('lint keeps the project call restrictions, null checks and tracked generated template', async () => {
	const eslint = new ESLint();
	const filePath = 'src/ts/client/lint-check.ts';
	const [valid] = await eslint.lintText('if (value != null) console.log(value);\ninput.focus();\n', { filePath });
	assert.deepEqual(valid.messages, []);

	const calls = ['name', 'length', 'focus', 'console.debug', 'console.info', 'console.time', 'console.timeEnd', 'console.trace'];
	const [invalid] = await eslint.lintText(calls.map(name => `${name}();\n`).join('') + 'value == 1;\n', { filePath });
	assert.deepEqual(invalid.messages.map(m => m.ruleId), [...calls.map(() => 'no-restricted-syntax'), 'eqeqeq']);

	assert.equal(await eslint.isPathIgnored('src/ts/generated/sprites.ts'), true);
	assert.equal(await eslint.isPathIgnored('src/ts/generated/gamepad-template.ts'), false);
});
