import type { OGCProcessRecord } from '#lib/ogc/commom/OGCRecord';
import { csvRecords } from '#lib/shared/ogc/records.svelte';

export function upsertRecord(rec: OGCProcessRecord) {
	csvRecords.ogcProcessRecord = [...csvRecords.ogcProcessRecord.filter(r => r.id !== rec.id), rec];
}

export function clearRecords() {
	csvRecords.ogcProcessRecord = [];
}
