import { parseProject, serializeProject, type Project } from './projectFile';

const AUTOSAVE_KEY = 'rhinestone-autosave-v1';
const MAX_AUTOSAVE_BYTES = 2 * 1024 * 1024;

export interface AutosaveDraft extends Project {
  savedAt: string;
}

export function saveAutosaveDraft(project: Project, savedAt = new Date().toISOString()): boolean {
  try {
    const serialized = serializeProject(project);
    if (new Blob([serialized]).size > MAX_AUTOSAVE_BYTES) return false;
    const payload = JSON.stringify({ savedAt, project: serialized });
    localStorage.setItem(AUTOSAVE_KEY, payload);
    return true;
  } catch {
    return false;
  }
}

export function loadAutosaveDraft(): AutosaveDraft | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: unknown; project?: unknown };
    if (!parsed || typeof parsed.savedAt !== 'string' || typeof parsed.project !== 'string') {
      return null;
    }
    const project = parseProject(parsed.project);
    return { ...project, savedAt: parsed.savedAt };
  } catch {
    return null;
  }
}

export function clearAutosaveDraft(): void {
  try {
    localStorage.removeItem(AUTOSAVE_KEY);
  } catch {
    // localStorage kısıtlı ortamlarda sessizce geç
  }
}
