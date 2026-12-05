import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Api, Task, TaskComment } from './api';
import { Dialog } from './dialog';

@Component({
  selector: 'app-task-detail',
  imports: [FormsModule, RouterLink, Dialog],
  template: `
    <a class="breadcrumb" [routerLink]="['/projects', id]">← タスク一覧</a>
    @if (error()) {
      <p role="alert" class="error-banner">{{ error() }}</p>
    }
    @if (task(); as t) {
      <p class="eyebrow task-eyebrow">TASK DETAIL</p>
      <h1>{{ t.title }}</h1>
      <section class="panel" aria-label="タスク情報">
        <p class="preserve-lines">{{ t.description || '説明はまだありません。' }}</p>
        <dl class="task-metadata">
          <div>
            <dt>ステータス</dt>
            <dd>{{ statusLabel(t.status) }}</dd>
          </div>
          <div>
            <dt>優先度</dt>
            <dd>{{ priorityLabel(t.priority) }}</dd>
          </div>
          <div>
            <dt>期限</dt>
            <dd>{{ t.due_date || '未設定' }}</dd>
          </div>
        </dl>
      </section>
      <section class="panel comments-panel" aria-label="コメント">
        <h2>コメント（{{ comments().length }}）</h2>
        @if (commentsError()) {
          <p role="alert" class="error-banner">{{ commentsError() }}</p>
        }
        <div class="comment-scroll" role="region" aria-label="コメント履歴" tabindex="0">
          @for (comment of comments(); track comment.id; let index = $index) {
            <article class="comment" data-testid="comment">
              <p class="preserve-lines">{{ comment.body }}</p>
              <button
                class="text-button danger"
                [attr.aria-label]="'コメント' + (index + 1) + 'を削除'"
                (click)="pendingDelete.set(comment)"
              >
                削除
              </button>
            </article>
          } @empty {
            <p class="muted">コメントはまだありません</p>
          }
        </div>
        <form (ngSubmit)="add()">
          <label for="comment-body">コメントを書く</label>
          <textarea
            id="comment-body"
            name="body"
            [(ngModel)]="body"
            maxlength="1000"
            rows="4"
          ></textarea>
          @if (invalid()) {
            <p role="alert" class="field-error">コメントを入力してください</p>
          }
          <div class="modal-actions">
            <button class="primary" [disabled]="saving()">コメントを追加</button>
          </div>
        </form>
        @if (notice()) {
          <p role="status" class="success">{{ notice() }}</p>
        }
      </section>
    }
    @if (pendingDelete(); as comment) {
      <app-dialog
        labelId="comment-delete-title"
        [busy]="saving()"
        (closed)="pendingDelete.set(null)"
      >
        <h2 id="comment-delete-title">コメントを削除しますか？</h2>
        <p class="preserve-lines">{{ comment.body }}</p>
        @if (deleteError()) {
          <p role="alert" class="error-banner">{{ deleteError() }}</p>
        }
        <div class="modal-actions">
          <button class="secondary" [disabled]="saving()" (click)="pendingDelete.set(null)">
            キャンセル
          </button>
          <button class="danger-button" [disabled]="saving()" (click)="remove(comment)">
            削除する
          </button>
        </div>
      </app-dialog>
    }
  `,
})
export class TaskDetail {
  private api = inject(Api);
  private route = inject(ActivatedRoute);
  id = this.route.snapshot.paramMap.get('id')!;
  taskId = this.route.snapshot.paramMap.get('taskId')!;
  task = signal<Task | null>(null);
  comments = signal<TaskComment[]>([]);
  error = signal('');
  commentsError = signal('');
  deleteError = signal('');
  notice = signal('');
  invalid = signal(false);
  saving = signal(false);
  pendingDelete = signal<TaskComment | null>(null);
  body = '';
  constructor() {
    this.api.task(this.id, this.taskId).subscribe({
      next: (task) => {
        this.task.set(task);
        this.loadComments();
      },
      error: () => this.error.set('タスクを取得できませんでした。タスク一覧へ戻ってください。'),
    });
  }
  loadComments() {
    this.commentsError.set('');
    this.api.comments(this.id, this.taskId).subscribe({
      next: (comments) => this.comments.set(comments),
      error: () =>
        this.commentsError.set('コメントを取得できませんでした。再読み込みしてください。'),
    });
  }
  add() {
    if (this.saving()) return;
    this.invalid.set(!this.body.trim());
    this.notice.set('');
    if (this.invalid()) return;
    this.saving.set(true);
    this.commentsError.set('');
    this.api.addComment(this.id, this.taskId, this.body).subscribe({
      next: (comment) => {
        this.comments.update((items) => [...items, comment]);
        this.body = '';
        this.saving.set(false);
        this.notice.set('コメントを追加しました');
      },
      error: () => {
        this.saving.set(false);
        this.commentsError.set('コメントを保存できませんでした。');
      },
    });
  }
  remove(comment: TaskComment) {
    if (this.saving()) return;
    this.saving.set(true);
    this.deleteError.set('');
    this.api.deleteComment(this.id, this.taskId, comment.id).subscribe({
      next: () => {
        this.comments.update((items) => items.filter((item) => item.id !== comment.id));
        this.pendingDelete.set(null);
        this.saving.set(false);
        this.notice.set('コメントを削除しました');
      },
      error: () => {
        this.saving.set(false);
        this.deleteError.set('コメントを削除できませんでした。');
      },
    });
  }
  statusLabel(s: string) {
    return ({ todo: '未着手', doing: '進行中', done: '完了' } as Record<string, string>)[s];
  }
  priorityLabel(p: string) {
    return ({ low: '低', medium: '中', high: '高' } as Record<string, string>)[p];
  }
}
