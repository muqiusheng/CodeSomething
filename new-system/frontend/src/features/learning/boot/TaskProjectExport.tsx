import {useState} from 'react';
import {localState} from '../../../api/browser-state.mjs';
import type {LearningProgress} from '../../../api/learning-api';
import {useAuth} from '../../auth/AuthContext';
import {ProjectCardExport} from '../../portfolio/ProjectCardExport';
import {taskProjectCard, taskRecapPrompts, type TaskRecap} from '../../portfolio/project-card';

const storageKey = 'cs-task-project-recap';

export function TaskProjectExport({progress}: {progress: LearningProgress}) {
  const {user, config} = useAuth();
  const owner = user?.userId ?? '';
  if (config?.enabled && !owner) return null;
  return <TaskProjectRecap key={owner} owner={owner} progress={progress}/>;
}

function TaskProjectRecap({owner, progress}: {owner: string; progress: LearningProgress}) {
  const [recap, setRecap] = useState<TaskRecap>(() => {
    try {
      const stored = JSON.parse(localState.getItem(storageKey, owner) ?? 'null');
      if (Array.isArray(stored) && stored.length === 3 && stored.every(value => typeof value === 'string')) return stored as TaskRecap;
    } catch { /* The export still works for this session. */ }
    return ['', '', ''];
  });
  const [storageError, setStorageError] = useState(false);

  function update(index: number, value: string) {
    const next: TaskRecap = [...recap];
    next[index] = value;
    setRecap(next);
    try {
      localState.setItem(storageKey, JSON.stringify(next), owner);
      setStorageError(false);
    } catch { setStorageError(true); }
  }

  return <ProjectCardExport markdown={taskProjectCard(progress, recap)}>
    <fieldset className="takeaway-fields">
      <legend>3 句话讲清项目</legend>
      <p className="takeaway-field-note">自述保存在当前浏览器的账号下。</p>
      {taskRecapPrompts.map((prompt, index) => <label key={prompt}>{prompt}
        <textarea className="textarea" value={recap[index]} maxLength={1500}
          onChange={event => update(index, event.target.value)}/>
      </label>)}
      {storageError && <p role="status">浏览器无法保存自述，本次仍可复制卡片。</p>}
    </fieldset>
  </ProjectCardExport>;
}
