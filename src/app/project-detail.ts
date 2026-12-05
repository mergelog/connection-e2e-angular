import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Api, Project, Task, TaskInput } from './api';
import { Dialog } from './dialog';

const blank = (): TaskInput => ({
  title: '',
  description: '',
  status: 'todo',
  priority: 'medium',
  due_date: null,
});
@Component({
  selector: 'app-project-detail',
  imports: [FormsModule, RouterLink, Dialog],
  template: `
    <a routerLink="/" class="breadcrumb">← プロジェクト一覧</a>
    @if (error()) {
      <p role="alert" class="error-banner">{{ error() }}</p>
    }
    @if (project(); as p) {
      <div class="detail-intro">
        <div>
          <p class="eyebrow">PROJECT OVERVIEW</p>
          <h1>{{ p.name }}</h1>
          <p class="muted">{{ p.description }}</p>
        </div>
        <div class="detail-actions">
          <a class="secondary" [routerLink]="['/projects', id, 'settings']">プロジェクト設定</a>
          <a class="secondary" [routerLink]="['/projects', id, 'operations']">プロジェクトの運用</a>
          <a class="secondary" [routerLink]="['/projects', id, 'workbench']">高度なタスク作業</a>
          <button class="primary" (click)="open()">＋ タスクを追加</button>
        </div>
      </div>
      <div class="stats">
        <div>
          <span>表示中のタスク</span><strong>{{ tasks().length }}</strong>
        </div>
        <div>
          <span>進行中</span><strong>{{ doing() }}</strong>
        </div>
        <div>
          <span>完了</span><strong class="green">{{ done() }}</strong>
        </div>
      </div>
      <section class="task-panel" aria-label="タスク一覧">
        <div class="section-heading">
          <h2>タスク</h2>
          <span class="muted small">{{ tasks().length }} 件を表示</span>
        </div>
        <div class="filters">
          <div class="search-control">
            <label for="search">タスクを検索</label
            ><input
              id="search"
              name="search"
              [(ngModel)]="search"
              (ngModelChange)="reload()"
              maxlength="150"
              placeholder="タイトルで検索"
            />
          </div>
          <div>
            <label for="status-filter">ステータスで絞り込み</label
            ><select id="status-filter" [(ngModel)]="statusFilter" (ngModelChange)="reload()">
              <option value="">すべてのステータス</option>
              <option value="todo">未着手</option>
              <option value="doing">進行中</option>
              <option value="done">完了</option>
            </select>
          </div>
          <div>
            <label for="priority-filter">優先度で絞り込み</label
            ><select id="priority-filter" [(ngModel)]="priorityFilter" (ngModelChange)="reload()">
              <option value="">すべての優先度</option>
              <option value="high">高</option>
              <option value="medium">中</option>
              <option value="low">低</option>
            </select>
          </div>
          <div>
            <label for="sort">並び順</label
            ><select id="sort" [(ngModel)]="sort" (ngModelChange)="reload()">
              <option value="created">作成順</option>
              <option value="title">タイトル順</option>
              <option value="priority">優先度順</option>
            </select>
          </div>
        </div>
        <button class="text-button" (click)="resetFilters()">絞り込みをリセット</button>
        @if (loading()) {
          <p role="status">読み込み中…</p>
        }
        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                <th>タスク名</th>
                <th>ステータス</th>
                <th>優先度</th>
                <th>期限</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              @for (task of tasks(); track task.id) {
                <tr data-testid="task-row">
                  <td>
                    <strong
                      ><a class="task-link" [routerLink]="['/projects', id, 'tasks', task.id]">{{
                        task.title
                      }}</a></strong
                    >
                    <p class="task-description">{{ task.description }}</p>
                  </td>
                  <td>
                    <span class="badge" [class]="'badge ' + task.status">{{
                      statusLabel(task.status)
                    }}</span>
                  </td>
                  <td>
                    <span [class]="'priority ' + task.priority"
                      >● {{ priorityLabel(task.priority) }}</span
                    >
                  </td>
                  <td class="muted">{{ task.due_date || '未設定' }}</td>
                  <td class="row-actions">
                    <button
                      class="text-button"
                      (click)="open(task)"
                      [attr.aria-label]="task.title + 'を編集'"
                    >
                      編集</button
                    ><button
                      class="text-button danger"
                      (click)="confirmRemove(task)"
                      [attr.aria-label]="task.title + 'を削除'"
                    >
                      削除
                    </button>
                  </td>
                </tr>
              } @empty {
                @if (!loading()) {
                  <tr>
                    <td colspan="5" class="empty-state">該当するタスクはありません</td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
        <div class="list-footer">
          <button class="secondary" (click)="scrollTop()">ページ先頭へ</button>
        </div>
      </section>
      @if (notice()) {
        <p role="status" class="toast">{{ notice() }}</p>
      }
    }
    @if (editorOpen()) {
      <app-dialog labelId="editor-title" [busy]="saving()" (closed)="editorOpen.set(false)">
        <div class="section-heading">
          <h2 id="editor-title">{{ editingId ? 'タスクを編集' : '新しいタスク' }}</h2>
          <button
            class="icon-button"
            aria-label="閉じる"
            [disabled]="saving()"
            (click)="editorOpen.set(false)"
          >
            ×
          </button>
        </div>
        @if (dialogError()) {
          <p role="alert" class="error-banner">{{ dialogError() }}</p>
        }
        <form (ngSubmit)="save()">
          <label for="task-title">タスク名 <span class="required">必須</span></label
          ><input
            id="task-title"
            name="title"
            [(ngModel)]="draft.title"
            maxlength="150"
            placeholder="取り組むことを入力"
          />
          @if (invalid()) {
            <p role="alert" class="field-error">タスク名を入力してください</p>
          }
          <label for="task-description">タスクの説明</label
          ><textarea
            id="task-description"
            name="description"
            [(ngModel)]="draft.description"
            maxlength="2000"
            rows="3"
          ></textarea>
          <div class="form-row">
            <div>
              <label for="task-status">ステータス</label
              ><select id="task-status" name="status" [(ngModel)]="draft.status">
                <option value="todo">未着手</option>
                <option value="doing">進行中</option>
                <option value="done">完了</option>
              </select>
            </div>
            <div>
              <label for="task-priority">優先度</label
              ><select id="task-priority" name="priority" [(ngModel)]="draft.priority">
                <option value="low">低</option>
                <option value="medium">中</option>
                <option value="high">高</option>
              </select>
            </div>
          </div>
          <label for="due-date">期限</label
          ><input id="due-date" name="due_date" type="date" [(ngModel)]="draft.due_date" />
          <div class="modal-actions">
            <button
              type="button"
              class="secondary"
              [disabled]="saving()"
              (click)="editorOpen.set(false)"
            >
              キャンセル</button
            ><button class="primary" type="submit" [disabled]="saving()">保存する</button>
          </div>
        </form>
      </app-dialog>
    }
    @if (pendingDelete(); as task) {
      <app-dialog labelId="delete-title" [busy]="saving()" (closed)="pendingDelete.set(null)">
        <h2 id="delete-title">タスクを削除しますか？</h2>
        <p class="muted">「{{ task.title }}」を削除します。この操作は取り消せません。</p>
        @if (dialogError()) {
          <p role="alert" class="error-banner">{{ dialogError() }}</p>
        }
        <div class="modal-actions">
          <button class="secondary" [disabled]="saving()" (click)="pendingDelete.set(null)">
            キャンセル</button
          ><button class="danger-button" [disabled]="saving()" (click)="remove(task)">
            削除する
          </button>
        </div>
      </app-dialog>
    }
  `,
})
export class ProjectDetail {
  private api = inject(Api);
  private route = inject(ActivatedRoute);
  id = this.route.snapshot.paramMap.get('id')!;
  project = signal<Project | null>(null);
  tasks = signal<Task[]>([]);
  error = signal('');
  dialogError = signal('');
  notice = signal('');
  editorOpen = signal(false);
  pendingDelete = signal<Task | null>(null);
  invalid = signal(false);
  saving = signal(false);
  loading = signal(true);
  doing = computed(() => this.tasks().filter((t) => t.status === 'doing').length);
  done = computed(() => this.tasks().filter((t) => t.status === 'done').length);
  draft = blank();
  editingId: string | undefined;
  search = '';
  statusFilter = '';
  priorityFilter = '';
  sort = 'created';
  private requestId = 0;
  constructor() {
    this.api.project(this.id).subscribe({
      next: (p) => {
        this.project.set(p);
        this.reload();
      },
      error: () => this.error.set('プロジェクトを取得できませんでした。一覧へ戻ってください。'),
    });
  }
  reload() {
    const request = ++this.requestId;
    this.loading.set(true);
    this.api
      .tasks(this.id, {
        q: this.search,
        status: this.statusFilter,
        priority: this.priorityFilter,
        sort: this.sort,
      })
      .subscribe({
        next: (tasks) => {
          if (request === this.requestId) {
            this.tasks.set(tasks);
            this.loading.set(false);
          }
        },
        error: () => {
          if (request === this.requestId) {
            this.error.set('タスクを取得できませんでした。');
            this.loading.set(false);
          }
        },
      });
  }
  open(task?: Task) {
    this.editingId = task?.id;
    this.draft = task
      ? {
          title: task.title,
          description: task.description,
          status: task.status,
          priority: task.priority,
          due_date: task.due_date,
        }
      : blank();
    this.invalid.set(false);
    this.error.set('');
    this.dialogError.set('');
    this.notice.set('');
    this.editorOpen.set(true);
  }
  resetFilters() {
    this.search = this.statusFilter = this.priorityFilter = '';
    this.sort = 'created';
    this.reload();
  }
  scrollTop() {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  confirmRemove(task: Task) {
    this.dialogError.set('');
    this.pendingDelete.set(task);
  }
  save() {
    if (this.saving()) return;
    this.dialogError.set('');
    this.invalid.set(!this.draft.title.trim());
    if (this.invalid()) return;
    this.saving.set(true);
    this.api
      .saveTask(this.id, { ...this.draft, due_date: this.draft.due_date || null }, this.editingId)
      .subscribe({
        next: () => {
          this.editorOpen.set(false);
          this.saving.set(false);
          this.notice.set('タスクを保存しました');
          this.reload();
        },
        error: () => {
          this.saving.set(false);
          this.dialogError.set('タスクを保存できませんでした。');
        },
      });
  }
  remove(task: Task) {
    if (this.saving()) return;
    this.dialogError.set('');
    this.saving.set(true);
    this.api.deleteTask(this.id, task.id).subscribe({
      next: () => {
        this.pendingDelete.set(null);
        this.saving.set(false);
        this.notice.set('タスクを削除しました');
        this.reload();
      },
      error: () => {
        this.saving.set(false);
        this.dialogError.set('タスクを削除できませんでした。');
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
