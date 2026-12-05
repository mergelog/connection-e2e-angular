import { Routes } from '@angular/router';
import { Projects } from './projects';
import { ProjectDetail } from './project-detail';
import { ProjectSettings } from './project-settings';
import { TaskDetail } from './task-detail';
import { Operations } from './operations';
import { Workbench } from './workbench';
export const routes: Routes = [
  { path: '', component: Projects },
  { path: 'projects/:id/settings', component: ProjectSettings },
  { path: 'projects/:id/operations', component: Operations },
  {
    path: 'projects/:id/workbench',
    component: Workbench,
    canDeactivate: [
      (view: Workbench) =>
        !view.hasUnsavedNote() || window.confirm('未保存のメモがあります。移動しますか？'),
    ],
  },
  { path: 'projects/:id/tasks/:taskId', component: TaskDetail },
  { path: 'projects/:id', component: ProjectDetail },
  { path: '**', redirectTo: '' },
];
