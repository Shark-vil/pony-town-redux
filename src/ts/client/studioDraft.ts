import { readTrader, TraderPrefab } from '../common/trader';
import { createStudioTrader, studioTrade } from '../modes/shared';
import { exportSpriteProject, MAX_SPRITE_PROJECT_BYTES, parseSpriteProject, SpriteProject } from './spriteProject';
import type { StudioAtlas } from './studioAtlas';

interface Snapshot { project: string; trader: string; }

/** Keep undo entries detached from inspector inputs. Never put a failed import on the recovery stack. */
export class StudioDraft {
	project: SpriteProject;
	trader: TraderPrefab;
	readonly undo: Snapshot[] = [];
	readonly redo: Snapshot[] = [];
	private current: Snapshot;
	revision = 0;
	constructor(private atlas: StudioAtlas, private pack: string) {
		this.project = {
			version: 1, provenance: 'redux', name: 'market:bench', pack, boxes: [],
			...atlas.layer('bench_1'),
		};
		this.trader = createStudioTrader(pack);
		this.current = this.snapshot();
	}
	private snapshot(): Snapshot {
		const project = exportSpriteProject(this.project, this.atlas.lookup);
		const trader = JSON.stringify(this.trader, null, '\t') + '\n';
		return { project, trader };
	}
	private restore({ project, trader }: Snapshot) {
		const sprite = parseSpriteProject(project, this.atlas.lookup, this.pack);
		const prefab = readTrader(trader, this.pack, key => this.atlas.traders.has(key), [studioTrade]);
		this.project = sprite;
		this.trader = prefab;
	}
	recover(text: string) {
		if (text.length > MAX_SPRITE_PROJECT_BYTES * 2) throw new Error('Draft too large.');
		const saved = JSON.parse(text);
		if (typeof saved?.project !== 'string' || typeof saved.trader !== 'string') throw new Error('Invalid Studio draft.');
		this.restore(saved);
		this.current = this.snapshot();
	}
	get saved() { return JSON.stringify(this.current); }
	edit(apply: () => void) {
		try {
			apply();
			this.restore(this.snapshot());
			const next = this.snapshot();
			if (this.current.project === next.project && this.current.trader === next.trader) return;
			this.undo.push(this.current);
			if (this.undo.length > 32) this.undo.shift();
			this.redo.length = 0;
			this.revision++;
			this.current = next;
		} catch (error) {
			this.restore(this.current);
			throw error;
		}
	}
	import(text: string, trader: boolean) {
		this.edit(() => this.restore(trader ? { ...this.current, trader: text } : { ...this.current, project: text }));
	}
	step(forward: boolean) {
		const next = (forward ? this.redo : this.undo).pop();
		if (!next) return;
		this.restore(next);
		(forward ? this.undo : this.redo).push(this.current);
		this.current = next;
		this.revision++;
	}
}
