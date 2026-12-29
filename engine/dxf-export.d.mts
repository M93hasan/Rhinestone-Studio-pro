import type {ProfileSpec} from './stone-profile.mjs';
export interface CutHole extends ProfileSpec {
  angle?:number;
  x: number;
  y: number;
  holeDiameter: number;
}

export interface DxfExportPoint {
  x: number;
  y: number;
}

export interface DxfExportReference {
  outlines?: Array<{ points: DxfExportPoint[]; closed?: boolean; layer?: string; colorNumber?: number }>;
  details?: Array<{ points: DxfExportPoint[]; layer?: string; colorNumber?: number }>;
  openPaths?: Array<{ points: DxfExportPoint[]; layer?: string; colorNumber?: number }>;
  auxMarks?: Array<
    | { kind: 'point'; point: DxfExportPoint; layer?: string; colorNumber?: number }
    | {
        kind: 'text' | 'mtext';
        point: DxfExportPoint;
        text: string;
        heightMm: number;
        rotationDeg: number;
        layer?: string;
        colorNumber?: number;
      }
  >;
}

export interface ExportCutDxfOptions {
  heightMm?: number;
  includeReference?: boolean;
  reference?: DxfExportReference;
}

/** Returns an R2000 (AC1015) DXF using millimetres ($INSUNITS=4). */
export function exportCutDxf(stones: CutHole[], options?: ExportCutDxfOptions): string;
