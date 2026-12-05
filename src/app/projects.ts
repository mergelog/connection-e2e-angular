import { Component, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, Project } from './api';

@Component({
  selector: 'app-projects',
  imports: [FormsModule, RouterLink],
  template: `
    <div class="page-intro">
      <p class="eyebrow">YOUR WORKSPACE</p>
      <h1>プロジェクト</h1>
      <p class="muted">チームの取り組みを整理し、次の一歩を見つけましょう。</p>
    </div>
    @if (error()) {
      <p role="alert" class="error-banner">{{ error() }}</p>
    }
    <div class="project-layout">
      <section aria-label="プロジェクト一覧">
        <div class="section-heading">
          <h2>すべてのプロジェクト</h2>
          <span class="count">{{ projects().length }}</span>
        </div>
        @if (loading()) {
          <p role="status">読み込み中…</p>
        }
        <div class="project-grid">
          @for (project of projects(); track project.id) {
            <a
              class="project-card"
              [routerLink]="['/projects', project.id]"
              [attr.aria-label]="project.name"
            >
              <span class="project-icon">{{ project.name.slice(0, 1) }}</span>
              <h3>{{ project.name }}</h3>
              <p>{{ project.description || '説明はまだありません。' }}</p>
              <span class="card-action">タスクを確認 <span>↗</span></span>
            </a>
          } @empty {
            @if (!loading()) {
              <div class="empty-state">プロジェクトを作成して、仕事を整理しましょう。</div>
            }
          }
        </div>
      </section>
      <aside class="panel">
        <p class="eyebrow">START SOMETHING</p>
        <h2>新しいプロジェクト</h2>
        <p class="muted">まずは名前をつけるところから。</p>
        <form #form="ngForm" (ngSubmit)="create(form)">
          <label for="project-name">プロジェクト名 <span class="required">必須</span></label>
          <input
            id="project-name"
            name="name"
            [(ngModel)]="name"
            maxlength="100"
            placeholder="例：Webサイトのリニューアル"
          />
          @if (invalid()) {
            <p role="alert" class="field-error">プロジェクト名を入力してください</p>
          }
          <label for="project-description">プロジェクトの説明</label>
          <textarea
            id="project-description"
            name="description"
            [(ngModel)]="description"
            maxlength="1000"
            rows="4"
            placeholder="このプロジェクトで実現したいこと"
          ></textarea>
          <button class="primary full" [disabled]="saving()" type="submit">
            プロジェクトを作成
          </button>
          @if (notice()) {
            <p role="status" class="success">{{ notice() }}</p>
          }
        </form>
      </aside>
    </div>
  `,
})
export class Projects {
  private api = inject(Api);
  projects = signal<Project[]>([]);
  loading = signal(true);
  error = signal('');
  saving = signal(false);
  invalid = signal(false);
  notice = signal('');
  name = '';
  description = '';
  constructor() {
    this.load();
  }
  load() {
    this.api.projects().subscribe({
      next: (p) => {
        this.projects.set(p);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('プロジェクトを取得できませんでした。再読み込みしてください。');
        this.loading.set(false);
      },
    });
  }
  create(form: NgForm) {
    this.invalid.set(!this.name.trim());
    this.notice.set('');
    if (this.invalid()) return;
    this.saving.set(true);
    this.error.set('');
    this.api.createProject({ name: this.name.trim(), description: this.description }).subscribe({
      next: (p) => {
        this.projects.update((items) => [...items, p]);
        form.resetForm({ name: '', description: '' });
        this.saving.set(false);
        this.notice.set('プロジェクトを作成しました');
      },
      error: () => {
        this.error.set('保存できませんでした。もう一度お試しください。');
        this.saving.set(false);
      },
    });
  }
}
