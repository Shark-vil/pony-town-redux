import type { ScriptDiagnostic as Diagnostic } from '../../common/scriptReport';

export type { Diagnostic };

// The disposable description uses template dimensions before any published resize.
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

/** Check a relative TypeScript rule path against allowed segment characters and the 160-character limit. */
export function isRuleFile(file: string) {
	return file.length <= 160 && file.endsWith('.ts') &&
		file.split('/').every(part => /^[\p{L}\p{N}_-][\p{L}\p{N}_. -]*$/u.test(part));
}

/** Create a source diagnostic with one-based defaults. Unsafe file names fall back to index.ts. */
export function diagnostic(message: string, file = 'index.ts', line = 1, column = 1): Diagnostic {
	return { file: isRuleFile(file) ? file : 'index.ts', line, column, message };
}
