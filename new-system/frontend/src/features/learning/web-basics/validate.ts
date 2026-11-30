export type StageOneChecklist = {
  hasHeading: boolean;
  hasTitleInput: boolean;
  hasTitleLabel: boolean;
  hasAddButton: boolean;
  hasTasksList: boolean;
  isTasksListEmpty: boolean;
};

export function validateStageOneChecklist(check: StageOneChecklist): {
  passed: boolean;
  missing: string[];
  message: string;
} {
  const missing: string[] = [];
  if (!check.hasHeading) missing.push('可见标题（如 <h1>我的任务</h1>）');
  if (!check.hasTitleInput) missing.push('id="title" 的可见输入框（<input id="title">）');
  else if (!check.hasTitleLabel) missing.push('给 #title 关联标签（<label for="title">任务标题</label> 或 aria-label）');
  if (!check.hasAddButton) missing.push('id="add" 且文字含「添加」的可见按钮（<button id="add">添加</button>）');
  if (!check.hasTasksList) missing.push('id="tasks" 的任务列表容器（<ul id="tasks"></ul>）');
  else if (!check.isTasksListEmpty) missing.push('#tasks 列表需先保持空白（不要预先填入 <li>）');

  if (!missing.length) {
    return {
      passed: true,
      missing: [],
      message: '骨架齐了！下一关给它加样式。',
    };
  }
  return {
    passed: false,
    missing,
    message: `还差：${missing.join('；')}。`,
  };
}

/** Lightweight static check for unit tests or pre-flight hints without DOM. */
export function inspectStageOneHtml(html: string) {
  const hasHeading = /<h[1-3][^>]*>[\s\S]*?\S[\s\S]*?<\/h[1-3]>/i.test(html);
  const hasTitleInput = /<input\b[^>]*\bid\s*=\s*(?:"title"|'title'|title\b)[^>]*>/i.test(html);
  const hasForLabel = /<label\b[^>]*\bfor\s*=\s*(?:"title"|'title'|title\b)[^>]*>[\s\S]*?\S[\s\S]*?<\/label>/i.test(html);
  const hasWrappedLabel = /<label\b[^>]*>[\s\S]*?<input\b[^>]*\bid\s*=\s*(?:"title"|'title'|title\b)[\s\S]*?<\/label>/i.test(html);
  const hasAriaLabel = /<input\b[^>]*\bid\s*=\s*(?:"title"|'title'|title\b)[^>]*\baria-label\s*=\s*["'][^"']*\S[^"']*["'][^>]*>/i.test(html);
  const hasTitleLabel = hasForLabel || hasWrappedLabel || hasAriaLabel;
  const addMatch = html.match(/<button\b[^>]*\bid\s*=\s*(?:"add"|'add'|add\b)[^>]*>([\s\S]*?)<\/button>/i);
  const hasAddButton = Boolean(addMatch && /添加/.test(addMatch[1]));
  const listMatch = html.match(/<(?:ul|ol)\b[^>]*\bid\s*=\s*(?:"tasks"|'tasks'|tasks\b)[^>]*>([\s\S]*?)<\/(?:ul|ol)>/i);
  const hasTasksList = Boolean(listMatch);
  const isTasksListEmpty = Boolean(listMatch && !/<li\b/i.test(listMatch[1]));
  return validateStageOneChecklist({
    hasHeading,
    hasTitleInput,
    hasTitleLabel,
    hasAddButton,
    hasTasksList,
    isTasksListEmpty,
  });
}
