import { Routes } from '@angular/router';
import { Projects } from './projects';
import { ProjectDetail } from './project-detail';
export const routes: Routes = [
  { path: '', component: Projects },
  { path: 'projects/:id', component: ProjectDetail },
  { path: '**', redirectTo: '' },
];
