import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Api } from './api';
import { Dialog } from './dialog';

@Component({
  selector: 'app-project-settings',
  imports: [FormsModule, RouterLink, Dialog],
  template: `
    <a class="breadcrumb" [routerLink]="['/projects', id]">← タスク一覧</a>
    <h1>プロジェクト設定</h1>
    @if (error()) {
      <p role="alert" class="error-banner">{{ error() }}</p>
    }
    @if (loaded()) {
      <section class="panel settings-panel" aria-label="プロジェクト設定">
        <form (ngSubmit)="save()">
          <label for="settings-name">プロジェクト名</label>
          <input id="settings-name" name="name" [(ngModel)]="name" maxlength="100" />
          @if (invalid()) {
            <p role="alert" class="field-error">プロジェクト名を入力してください</p>
          }
          <label for="settings-description">プロジェクトの説明</label>
          <textarea
            id="settings-description"
            name="description"
            [(ngModel)]="description"
            maxlength="1000"
            rows="5"
          ></textarea>
          <div class="modal-actions">
            <button class="primary" [disabled]="saving()">設定を保存</button>
          </div>
        </form>
        @if (notice()) {
          <p role="status" class="success">{{ notice() }}</p>
        }
      </section>
      <section class="panel settings-panel danger-zone" aria-label="プロジェクトの削除">
        <h2>プロジェクトの削除</h2>
        <p>所属するタスクとコメントもすべて削除します。</p>
        <button class="danger-button" (click)="confirmDelete.set(true)">プロジェクトを削除</button>
      </section>
    }
    @if (confirmDelete()) {
      <app-dialog
        labelId="project-delete-title"
        [busy]="saving()"
        (closed)="confirmDelete.set(false)"
      >
        <h2 id="project-delete-title">プロジェクトを削除しますか？</h2>
        <p>「{{ savedName }}」と所属するタスク・コメントを削除します。この操作は取り消せません。</p>
        @if (deleteError()) {
          <p role="alert" class="error-banner">{{ deleteError() }}</p>
        }
        <div class="modal-actions">
          <button class="secondary" [disabled]="saving()" (click)="confirmDelete.set(false)">
            キャンセル
          </button>
          <button class="danger-button" [disabled]="saving()" (click)="remove()">削除する</button>
        </div>
      </app-dialog>
    }
  `,
})
export class ProjectSettings {
  private api = inject(Api);
  private router = inject(Router);
  id = inject(ActivatedRoute).snapshot.paramMap.get('id')!;
  name = '';
  description = '';
  savedName = '';
  loaded = signal(false);
  error = signal('');
  deleteError = signal('');
  notice = signal('');
  invalid = signal(false);
  saving = signal(false);
  confirmDelete = signal(false);
  constructor() {
    this.api.project(this.id).subscribe({
      next: (p) => {
        this.name = this.savedName = p.name;
        this.description = p.description;
        this.loaded.set(true);
      },
      error: () => this.error.set('プロジェクトを取得できませんでした。'),
    });
  }
  save() {
    if (this.saving()) return;
    this.invalid.set(!this.name.trim());
    this.notice.set('');
    this.error.set('');
    if (this.invalid()) return;
    this.saving.set(true);
    this.api.updateProject(this.id, { name: this.name, description: this.description }).subscribe({
      next: (p) => {
        this.name = this.savedName = p.name;
        this.description = p.description;
        this.saving.set(false);
        this.notice.set('プロジェクト設定を保存しました');
      },
      error: () => {
        this.saving.set(false);
        this.error.set('設定を保存できませんでした。');
      },
    });
  }
  remove() {
    if (this.saving()) return;
    this.saving.set(true);
    this.deleteError.set('');
    this.api.deleteProject(this.id).subscribe({
      next: () => {
        this.router.navigateByUrl('/');
      },
      error: () => {
        this.saving.set(false);
        this.deleteError.set('プロジェクトを削除できませんでした。');
      },
    });
  }
}
