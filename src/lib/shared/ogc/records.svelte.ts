import type { OGCProcessRecord } from '../../ogc/commom/OGCRecord';

export const csvRecords = $state<{ogcProcessRecord: OGCProcessRecord[]} >({ ogcProcessRecord: [] });
