type Task = { id: number; title: string; completed: boolean };

export const demoTasks: readonly Task[] = [
  { id: 1, title: '打开我的待办网站', completed: true },
  { id: 2, title: '试着添加一条任务', completed: false },
];

export type DemoAction = { type: 'list' } | { type: 'add'; title: string }
  | { type: 'toggle'; id: number } | { type: 'missing' };

const explanations = {
  list: '网页请 Java 把待办任务都拿回来。',
  add: '网页把你写的标题交给 Java，请它存一条新任务。',
  toggle: '网页告诉 Java，把这条任务的完成状态改一下。',
  missing: '网页请 Java 找 99 号任务，Java 查完发现没有这一条。',
};

const java = {
  list: ['@GetMapping("/api/tasks")', 'List<Task> list() {', '  return tasks.findAll();', '}'],
  add: ['@PostMapping("/api/tasks")', 'Task add(@RequestBody NewTask input) {', '  return tasks.insert(input.title(), false);', '}'],
  toggle: ['@PatchMapping("/api/tasks/{id}")', 'Task update(@PathVariable long id,', '    @RequestBody TaskStatus input) {', '  return tasks.update(id, input.completed());', '}'],
  missing: ['@GetMapping("/api/tasks/{id}")', 'ResponseEntity<?> find(@PathVariable long id) {', '  var task = tasks.find(id);', '  if (task == null) {', '    return ResponseEntity.notFound().build();', '  }', '  return ResponseEntity.ok(task);', '}'],
};

type RequestBody = { title?: string; completed: boolean };
type DemoTrace = {
  type: DemoAction['type'];
  method: 'GET' | 'POST' | 'PATCH';
  path: string;
  status: 200 | 201 | 404;
  body?: RequestBody;
  rows: readonly Task[];
  highlighted: number[];
  explanation: string;
  java: string[];
  line: number;
  sql: string;
  parameters?: string;
};

export function runDemo(rows: readonly Task[], action: DemoAction): DemoTrace {
  const common = {
    type: action.type, explanation: explanations[action.type], java: java[action.type],
    path: '/api/tasks', rows,
  };
  switch (action.type) {
    case 'list':
      return { ...common, method: 'GET', status: 200, highlighted: rows.map(row => row.id), line: 2,
        sql: 'SELECT id, title, completed\nFROM tasks ORDER BY id;' };
    case 'add': {
      const next = Math.max(0, ...rows.map(row => row.id)) + 1;
      const body = { title: action.title.trim(), completed: false };
      const task = { id: next === 99 ? 100 : next, ...body };
      return { ...common, method: 'POST', status: 201, body, rows: [...rows, task], highlighted: [task.id], line: 2,
        sql: 'INSERT INTO tasks (title, completed)\nVALUES (?, ?);', parameters: JSON.stringify([body.title, 0]) };
    }
    case 'toggle': {
      const task = rows.find(row => row.id === action.id);
      if (!task) return runDemo(rows, { type: 'list' });
      const body = { completed: !task.completed };
      return { ...common, method: 'PATCH', path: '/api/tasks/' + task.id, status: 200, body,
        rows: rows.map(row => row.id === task.id ? { ...row, ...body } : row), highlighted: [task.id], line: 3,
        sql: 'UPDATE tasks SET completed = ?\nWHERE id = ?;', parameters: JSON.stringify([Number(body.completed), task.id]) };
    }
    case 'missing':
      return { ...common, method: 'GET', path: '/api/tasks/99', status: 404, highlighted: [], line: 4,
        sql: 'SELECT id, title, completed\nFROM tasks WHERE id = ?;', parameters: '[99]' };
  }
}
