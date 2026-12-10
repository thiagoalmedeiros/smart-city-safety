export interface TaskInclude {
  alias: string;
  dir: string | undefined;
  taskfile: string | undefined;
  line: number;
}

export interface TaskEntry {
  name: string;
  line: number;
  invokedTasks: string[];
}

export interface ParsedTaskfile {
  vars: Map<string, string>;
  includes: Map<string, TaskInclude>;
  tasks: Map<string, TaskEntry>;
}

function unquoteYaml(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function indentOf(line: string): number {
  let count = 0;
  while (count < line.length && line[count] === ' ') count++;
  return count;
}

export function parseTaskfile(content: string): ParsedTaskfile {
  const vars = new Map<string, string>();
  const includes = new Map<string, TaskInclude>();
  const tasks = new Map<string, TaskEntry>();

  const lines = content.split(/\r?\n/);
  let section: 'none' | 'vars' | 'includes' | 'tasks' = 'none';
  let childIndent: number | null = null;
  let currentInclude: TaskInclude | null = null;
  let currentTask: TaskEntry | null = null;

  for (let index = 0; index < lines.length; index++) {
    const rawLine = lines[index]!;
    const trimmed = rawLine.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;

    const indent = indentOf(rawLine);
    if (indent === 0) {
      currentInclude = null;
      currentTask = null;
      childIndent = null;
      if (trimmed === 'vars:') section = 'vars';
      else if (trimmed === 'includes:') section = 'includes';
      else if (trimmed === 'tasks:') section = 'tasks';
      else section = 'none';
      continue;
    }

    if (section === 'vars') {
      if (childIndent === null) childIndent = indent;
      if (indent === childIndent) {
        const kvMatch = /^([A-Za-z0-9_.-]+):\s*(.*)$/.exec(trimmed);
        if (kvMatch !== null) {
          vars.set(kvMatch[1]!, unquoteYaml(kvMatch[2]!));
        }
      }
      continue;
    }

    if (section === 'includes') {
      if (childIndent === null) childIndent = indent;
      if (indent === childIndent) {
        const keyMatch = /^([A-Za-z0-9_.-]+):\s*(.*)$/.exec(trimmed);
        if (keyMatch !== null) {
          const alias = keyMatch[1]!;
          const inlineVal = keyMatch[2]!.trim();
          currentInclude = {
            alias,
            dir: undefined,
            taskfile: inlineVal !== '' ? unquoteYaml(inlineVal) : undefined,
            line: index + 1,
          };
          includes.set(alias, currentInclude);
        }
      } else if (currentInclude !== null && indent > childIndent) {
        const subMatch = /^(dir|taskfile):\s*(.+)$/.exec(trimmed);
        if (subMatch !== null) {
          if (subMatch[1] === 'dir') currentInclude.dir = unquoteYaml(subMatch[2]!);
          else currentInclude.taskfile = unquoteYaml(subMatch[2]!);
        }
      }
      continue;
    }

    if (section === 'tasks') {
      if (childIndent === null) childIndent = indent;
      if (indent === childIndent) {
        const taskMatch = /^([A-Za-z0-9_.:-]+):\s*(.*)$/.exec(trimmed);
        if (taskMatch !== null) {
          currentTask = {
            name: taskMatch[1]!,
            line: index + 1,
            invokedTasks: [],
          };
          tasks.set(currentTask.name, currentTask);
        }
      } else if (currentTask !== null && indent > childIndent) {
        const taskCallMatch = /^(?:-\s*)?task:\s*([A-Za-z0-9_.:-]+)\s*$/.exec(trimmed);
        if (taskCallMatch !== null) {
          currentTask.invokedTasks.push(unquoteYaml(taskCallMatch[1]!));
        }
        const depsInlineMatch = /^deps:\s*\[([^\]]+)\]\s*$/.exec(trimmed);
        if (depsInlineMatch !== null) {
          for (const item of depsInlineMatch[1]!.split(',')) {
            const clean = unquoteYaml(item);
            if (clean !== '') currentTask.invokedTasks.push(clean);
          }
        }
      }
    }
  }

  return { vars, includes, tasks };
}

export function extractVarDefaultList(rawValue: string): string[] {
  const defaultMatch = /default\s+(['"])([^'"]*)\1/.exec(rawValue);
  const target = defaultMatch !== null ? defaultMatch[2]! : rawValue;
  return target
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');
}
