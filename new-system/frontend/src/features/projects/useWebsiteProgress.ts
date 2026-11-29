import { learningRequest, type LearningResume } from '../../api/learning-api';
import { localState } from '../../api/browser-state.mjs';
import { useLearningProgress } from '../../hooks/useLearningProgress';
import { useScopedRead } from '../../hooks/useScopedRead';
import { readStudyPosition } from '../learning/journey/study-position';
import { websiteProjects, websiteResume, type WebsiteCourse, type WebsiteWork } from './website-progress';

const resumePath = '/learning/continue';
const portfolioPath = '/portfolio';
const readResume = () => learningRequest<LearningResume>(resumePath);
const readWorks = () => learningRequest<WebsiteWork[]>(portfolioPath);

function savedTliasChapter() {
  try {
    const id = localState.getItem('cs-tlias-chapter-v1');
    return id && /^[a-z][a-z0-9-]*$/.test(id) ? id : undefined;
  } catch {
    return undefined;
  }
}

function useWebsiteRecords() {
  const resume = useScopedRead(resumePath, readResume, { persist: true, refreshOnFocus: true });
  const works = useScopedRead(portfolioPath, readWorks, { persist: true, refreshOnFocus: true });
  const local = readStudyPosition();
  const tlias = savedTliasChapter();
  return { resume, works, local, tlias };
}

function useCourse(course: WebsiteCourse) {
  return useLearningProgress('/learning/progress/' + course + '/' + websiteProjects[course].version);
}

export function useWebsiteProgress() {
  const records = useWebsiteRecords();
  const http = useCourse('http-json-basics');
  const sql = useCourse('sql-foundations');
  const boot = useCourse('boot-foundations');
  const tasks = useCourse('task-manager');
  const teams = useCourse('collaboration');
  const resources = { 'http-json-basics': http, 'sql-foundations': sql, 'boot-foundations': boot, 'task-manager': tasks, collaboration: teams };
  const courses = {
    'http-json-basics': http.progress, 'sql-foundations': sql.progress, 'boot-foundations': boot.progress,
    'task-manager': tasks.progress, collaboration: teams.progress,
  };
  const failures = new Set(Object.entries(resources).filter(([, value]) => value.error && !value.progress).map(([course]) => course));
  if (records.works.error && !records.works.data) failures.add('portfolio');
  const position = websiteResume(records.resume.data, records.local, records.works.data, records.tlias, courses);
  const pending = !position && (
    (!records.resume.data && !records.resume.error) || (!records.works.data && !records.works.error)
    || Object.values(resources).some(value => !value.progress && !value.error)
  );
  const retry = () => {
    for (const resource of [records.resume, records.works, http, sql, boot, tasks, teams]) {
      if (resource.error) void resource.reload();
    }
  };
  return { ...records, courses, failures, position, pending, retry };
}

export function useWebsiteResume() {
  const { resume, works, local, tlias } = useWebsiteRecords();
  return websiteResume(resume.data, local, works.data, tlias);
}
