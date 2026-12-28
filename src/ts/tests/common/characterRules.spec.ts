import '../lib';
import { expect } from 'chai';
import { cleanMessage, cleanName, validatePonyName } from '../../common/text';
import { replaceEmojis } from '../../common/emoji';
import { canFly, canMagic, canUseTag } from '../../common/characterRules';
import { createBasePony } from '../../common/ponyInfo';
import { PLAYER_NAME_MAX_LENGTH, SAY_MAX_LENGTH } from '../../common/constants';

describe('shared character rules', () => {
	it('normalizes a name before validation and keeps message-only characters out of names', () => {
		const text = ' Ａ\u3000  Б\u00ad\nש😺 ';
		expect(cleanName(text)).equal('A Б😺');
		expect(cleanMessage(text)).equal('A   Бש😺');
		expect(validatePonyName(cleanName('．＿'))).false;
		expect(validatePonyName('A'.repeat(PLAYER_NAME_MAX_LENGTH))).true;
		expect(validatePonyName('A'.repeat(PLAYER_NAME_MAX_LENGTH + 1))).false;
	});

	it('keeps alias replacement and message truncation in their original order', () => {
		expect(replaceEmojis(cleanMessage(' :slightsmile: :unknown: :apple: '))).equal('🙂 :unknown: 🍎');
		const prefix = 'x'.repeat(SAY_MAX_LENGTH - 2);
		expect(replaceEmojis(cleanMessage(prefix + ':apple:'))).equal(prefix + ':a');
	});

	it('uses the equipped wing and only magic-capable horn types', () => {
		const pony = createBasePony();
		expect(canFly(pony)).false;
		expect(canMagic(pony)).false;
		pony.wings = { type: 1 };
		expect(canFly(pony)).true;
		for (let type = 0; type <= 15; type++) {
			pony.horn = { type };
			expect(canMagic(pony), 'horn ' + type).equal([1, 2, 3, 14].includes(type));
		}
	});

	it('requires the exact role for staff tags, including developer specializations', () => {
		expect(canUseTag({}, 'owner')).false;
		expect(canUseTag({ roles: ['mod'] }, 'owner')).false;
		expect(canUseTag({ roles: ['owner'] }, 'mod')).false;
		expect(canUseTag({ roles: ['owner'] }, 'owner')).true;
		expect(canUseTag({ roles: ['dev'] }, 'dev:art')).true;
		expect(canUseTag({ roles: ['dev'] }, 'sup4')).false;
	});
});
