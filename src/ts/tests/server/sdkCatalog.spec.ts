import '../lib';
import { expect } from 'chai';
import { readFileSync } from 'node:fs';
import * as ts from 'typescript';
import { createLogicNode, logicCatalog, compileGraph, logicError, LogicGraph } from '../../server/sdk';
import { nodeSpecs } from '../../common/logicGraph';
import { signOperation } from '../../common/blueprint';
import { cutKeyOperation, lockedChest } from '../../modes/expedition/shared/reward';
import { keyTrade } from '../../modes/expedition/shared/trader';
import { describeOperation } from '../../server/mapActions';
import { expedition } from '../../modes/expedition/server';
import { town } from '../../server/maps/town';

describe('SDK and Blueprint inventory', () => {
	const entries = logicCatalog(expedition.operations);
	const guide = readFileSync('docs/guide/sdk-and-blueprint.md', 'utf8');
	function source(name: string) {
		const path = 'src/ts/' + name + '.ts';
		return ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true).statements;
	}

	it('accounts for the SDK exports and both exported classes including type-only members', () => {
		const documented = (name: string) => expect(guide, name).to.contain('`' + name + '`');
		for (const item of source('server/sdk')) {
			if (ts.isExportDeclaration(item)) {
				if (!item.exportClause || !ts.isNamedExports(item.exportClause)) throw new Error('Review the new SDK exports');
				for (const { name } of item.exportClause.elements) documented(name.text);
			} else if (ts.canHaveModifiers(item) && ts.getModifiers(item)?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) {
				if (ts.isVariableStatement(item)) {
					for (const v of item.declarationList.declarations) documented(v.name.getText());
				} else if ('name' in item && item.name) documented(item.name.getText());
				else throw new Error('Review the new SDK export');
			}
		}
		for (const name of ['server/logic', 'server/modeNetwork']) {
			const declaration = source(name).find(ts.isClassDeclaration)!;
			for (const member of declaration.members) {
				if (ts.getCombinedModifierFlags(member) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)) continue;
				if (ts.isConstructorDeclaration(member)) {
					for (const field of member.parameters) if (ts.getCombinedModifierFlags(field) & ts.ModifierFlags.Readonly) documented(field.name.getText());
				}
				if (ts.getJSDocTags(member).some(tag => tag.tagName.text === 'internal')) continue;
				documented(member.name?.getText() ?? 'constructor');
			}
		}
	});

	it('maps every context member and callback in both directions', () => {
		const members = source('common/logic').filter(ts.isInterfaceDeclaration)
			.filter(d => d.name.text === 'LogicContext' || d.name.text === 'Behavior')
			.flatMap(d => d.members.map(m => d.name.text + '.' + m.name!.getText()))
			.filter(name => name !== 'Behavior.variables');
		expect([...new Set(entries.map(n => n.member))].sort()).eql([...members, 'compileGraph'].sort());
		expect(entries.map(n => n.id)).eql([...nodeSpecs.map(n => n.op), ...expedition.operations.map(op => 'use:' + op.id)]);
		expect(new Set(entries.map(n => n.id)).size).equal(entries.length);
		for (const entry of entries) {
			const draft = createLogicNode('node', entry.id, expedition.operations);
			expect(draft.version).equal(entry.version);
			expect(draft.moduleVersion).equal(entry.moduleVersion);
			expect(draft.values).eql(entry.defaults);
			expect(entry.help, entry.id).not.empty;
			expect(entry.kind, entry.id).oneOf(['Event', 'Action', 'Pure value']);
		}
	});

	it('matches the shipped modules, isolates public records and refuses unavailable operations', () => {
		const published = [signOperation, cutKeyOperation, lockedChest, keyTrade];
		expect(expedition.operations.map(describeOperation)).eql(published);
		expect(town.operations.map(describeOperation)).eql([signOperation]);
		expect(logicCatalog(published)).eql(entries);
		const copy = logicCatalog(published);
		copy[0].outputs[0].type = 'int';
		copy[0].execution.length = 0;
		expect(logicCatalog(expedition.operations)).eql(entries);
		const custom = { ...lockedChest, version: 3, moduleVersion: 5 };
		const text = logicCatalog([custom]).at(-1)!;
		expect(text.help).contain('v3').and.contain('Module v5').and.contain('Once per map load');
		expect(() => createLogicNode('locked', 'use:' + lockedChest.id, town.operations)).to.throw(/Unavailable/);
	});

	it('builds the guide graph and compiles the same draft as the canvas', () => {
		const operations = town.operations;
		const sign = createLogicNode('sign', 'use:core.readSign', operations);
		const graph: LogicGraph = {
			schema: 2, types: 1, variables: [], nodes: [createLogicNode('click', 'event.use'), sign],
			execution: [['click.next', 'sign.in']], values: [],
		};
		expect(logicError(graph, operations)).include({ node: 'sign' });
		sign.values = { value: 'The orchard is north.' };
		expect(logicError(graph, operations)).undefined;
		expect(compileGraph(graph, undefined, operations).use).a('function');
	});
});
