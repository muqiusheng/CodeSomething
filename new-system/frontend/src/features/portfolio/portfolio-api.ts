import {learningRequest} from '../../api/learning-api';

export const portfolioRequest = <T,>(path: string, body?: unknown) => learningRequest<T>('/portfolio' + path, body);
