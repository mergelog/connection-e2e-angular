import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';

export interface Project {
  id: string;
  name: string;
  description: string;
}
export interface Task {
  id: string;
  project_id: string;
  title: string;
  description: string;
  status: 'todo' | 'doing' | 'done';
  priority: 'low' | 'medium' | 'high';
  due_date: string | null;
}
export type TaskInput = Omit<Task, 'id' | 'project_id'>;
export interface TaskComment {
  id: string;
  task_id: string;
  body: string;
  created_at: string;
}
@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);
  projects() {
    return this.http.get<Project[]>('/api/projects');
  }
  project(id: string) {
    return this.http.get<Project>(`/api/projects/${id}`);
  }
  createProject(body: { name: string; description: string }) {
    return this.http.post<Project>('/api/projects', body);
  }
  updateProject(id: string, body: { name: string; description: string }) {
    return this.http.put<Project>(`/api/projects/${id}`, body);
  }
  deleteProject(id: string) {
    return this.http.delete<void>(`/api/projects/${id}`);
  }
  task(id: string, taskId: string) {
    return this.http.get<Task>(`/api/projects/${id}/tasks/${taskId}`);
  }
  comments(id: string, taskId: string) {
    return this.http.get<TaskComment[]>(`/api/projects/${id}/tasks/${taskId}/comments`);
  }
  addComment(id: string, taskId: string, body: string) {
    return this.http.post<TaskComment>(`/api/projects/${id}/tasks/${taskId}/comments`, { body });
  }
  deleteComment(id: string, taskId: string, commentId: string) {
    return this.http.delete<void>(`/api/projects/${id}/tasks/${taskId}/comments/${commentId}`);
  }
  tasks(id: string, filters: Record<string, string>) {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) if (value) params = params.set(key, value);
    return this.http.get<Task[]>(`/api/projects/${id}/tasks`, { params });
  }
  saveTask(id: string, body: TaskInput, taskId?: string) {
    const url = `/api/projects/${id}/tasks`;
    return taskId ? this.http.put<Task>(`${url}/${taskId}`, body) : this.http.post<Task>(url, body);
  }
  deleteTask(id: string, taskId: string) {
    return this.http.delete<void>(`/api/projects/${id}/tasks/${taskId}`);
  }
}
