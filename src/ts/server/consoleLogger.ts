import { console } from 'tracer';
import chalk from 'chalk';

const { reset, gray, magenta, cyan, green, yellow, red } = chalk;

function format(color: (text: string) => string) {
	//'[{{timestamp}}] [{{title}}] {{message}} ({{file}}:{{line}})',
	return [
		reset('['),
		gray('{{timestamp}}'),
		reset('] ['),
		color('{{title}}'),
		reset('] {{message}} '),
		gray('({{file}}:{{line}})'),
	].join('');
}

export const logger = console({
	level: 0,
	dateformat: 'mmm dd HH:MM:ss',
	format: [
		format(reset),
		{
			trace: format(cyan),
			debug: format(magenta),
			info: format(green),
			warn: format(yellow),
			error: format(red),
		}
	],
} as any);
