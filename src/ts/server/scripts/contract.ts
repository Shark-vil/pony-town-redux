import type { ScriptDiagnostic as Diagnostic } from '../../common/scriptReport';

export type { Diagnostic };

// Scripts receive a disposable description, never a live World, account or entity.
export interface ScriptMap {
	readonly id: string;
	readonly width: number;
	readonly height: number;
}

export interface Proposal {
	amount: number;
	respawnSeconds: number;
}

export type Rule<T extends string> = (target: T) => Proposal | Promise<Proposal>;
export type Initialize<T extends string> = (map: ScriptMap, warn: () => void) => Rule<T>;
export type RequestRule<T extends string> = (target: T, accept: (proposal: Proposal) => void) => void;

export interface CompileRequest {
	mode: string;
	revision: number;
	output: string;
}

export interface CompileResult {
	revision: number;
	errors: Diagnostic[];
}

export type WorkerRequest = { map: ScriptMap } | { id: number; target: string };
export type WorkerReply =
	| { ready: true; warning?: Diagnostic }
	| { error: Diagnostic }
	| { id: number; proposal: Proposal };

export function isRuleFile(file: string) {
	return file.length <= 160 && file.endsWith('.ts') &&
		file.split('/').every(part => /^[\p{L}\p{N}_-][\p{L}\p{N}_. -]*$/u.test(part));
}

export function diagnostic(message: string, file = 'index.ts', line = 1, column = 1): Diagnostic {
	return { file: isRuleFile(file) ? file : 'index.ts', line, column, message };
}
