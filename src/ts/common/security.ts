import { urlRegexTexts, ipRegexText } from './filterUtils';

export const urlRegex = new RegExp(urlRegexTexts.join('|'), 'ui');
export const ipRegex = new RegExp(ipRegexText, 'ui');

// forbidden name

export function isForbiddenName(_value: string): boolean {
	// NOTE: uncomment, to filter offensive names
	// if (/niggers$/.test(_value) || /faggots?/.test(_value) || /hitler/.test(_value)) return true;

	// NOTE: uncomment, to filter links in names
	// if (ipRegex.test(_value) && !ipExceptionRegex.test(_value)) return true;
	// if (urlRegex.test(_value) && !urlExceptionRegex.test(_value)) return true;

	// NOTE: add more filters here

	return false;
}
