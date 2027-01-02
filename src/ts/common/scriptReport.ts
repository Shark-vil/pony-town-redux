export interface ScriptDiagnostic {
	file: string;
	line: number;
	column: number;
	message: string;
	stack?: string;
}

export interface ScriptReport {
	mode: string;
	revision: number;
	active: number;
	watcherStopped?: boolean;
	status: 'Compiling' | 'Success' | 'Warning' | 'Error';
	diagnostics: ScriptDiagnostic[];
}
