import { Routes } from '@angular/router';
import { Projects } from './projects';
import { ProjectDetail } from './project-detail';
import { ProjectSettings } from './project-settings';
import { TaskDetail } from './task-detail';
export const routes: Routes = [
  { path: '', component: Projects },
  { path: 'projects/:id/settings', component: ProjectSettings },
  { path: 'projects/:id/tasks/:taskId', component: TaskDetail },
  { path: 'projects/:id', component: ProjectDetail },
  { path: '**', redirectTo: '' },
];
