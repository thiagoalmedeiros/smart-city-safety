export type PartLayer = 'libs' | 'services' | 'apps' | 'tools';

export interface Violation {
  rule: string;
  file: string;
  line: number;
  message: string;
}

export interface GuardrailReport {
  ok: boolean;
  violations: Violation[];
  lines: string[];
}

export interface PartInfo {
  layer: PartLayer;
  name: string;
  relPath: string;
  absPath: string;
}
