import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Api, Task } from './api';
import { Dialog } from './dialog';

@Component({
  selector: 'app-workbench',
  imports: [FormsModule, RouterLink, Dialog],
  template: `
    <a class="breadcrumb" [routerLink]="['/projects', id]">← タスク一覧</a>
    <h1>高度なタスク作業</h1>
    <section class="panel" aria-label="ライブ検索">
      <h2>ライブ検索</h2>
      <label for="live-query">タスクを検索</label>
      <input id="live-query" maxlength="150" [ngModel]="query()" (ngModelChange)="search($event)" />
      <button class="secondary" (click)="search(query(), true)">検索を再実行</button>
      <p role="status" data-testid="search-state">{{ searchState() }}</p>
      @if (searchError()) {
        <p role="alert">{{ searchError() }}</p>
      }
      <label
        ><input
          type="checkbox"
          [ngModel]="showDescription()"
          (ngModelChange)="setDescription($event)"
        />説明を表示</label
      >
      <p>検索結果 {{ tasks().length }}件 / 「{{ appliedQuery() }}」</p>
      <div
        #viewport
        class="virtual-viewport"
        role="list"
        aria-label="検索結果"
        [attr.aria-busy]="searchPending()"
        (scroll)="scroll($event)"
      >
        <div [style.height.px]="start() * 64" aria-hidden="true"></div>
        @for (task of visibleTasks(); track task.id; let index = $index) {
          <article
            role="listitem"
            class="virtual-task"
            [attr.data-task-id]="task.id"
            [attr.aria-posinset]="start() + index + 1"
            [attr.aria-setsize]="tasks().length"
          >
            <div>
              <strong>{{ task.title }}</strong>
              @if (showDescription()) {
                <p class="small muted">{{ task.description }}</p>
              }
            </div>
            <button class="secondary" (click)="open(task)">編集</button>
          </article>
        }
        <div
          [style.height.px]="(tasks().length - start() - visibleTasks().length) * 64"
          aria-hidden="true"
        ></div>
      </div>
      @if (!searchPending() && !tasks().length) {
        <p>該当するタスクはありません</p>
      }
    </section>
    <section class="panel" aria-label="メモの自動保存">
      <h2>メモの自動保存</h2>
      <label for="auto-note">共有メモ</label>
      <textarea
        id="auto-note"
        maxlength="2000"
        [disabled]="!notesReady() || conflict()"
        [ngModel]="note()"
        (ngModelChange)="editNote($event)"
      ></textarea>
      <p role="status" data-testid="save-state">{{ saveState() }}</p>
      <p data-testid="auto-version">版 {{ version() }}</p>
      @if (noteError()) {
        <p role="alert">{{ noteError() }}</p>
      }
      <button
        class="primary"
        [disabled]="!notesReady() || saving() || conflict()"
        (click)="saveNote()"
      >
        保存する
      </button>
      <button class="secondary" [disabled]="saving()" (click)="loadNotes()">
        サーバーのメモを再取得
      </button>
    </section>
    @if (editing(); as task) {
      <app-dialog labelId="workbench-editor" [busy]="taskSaving()" (closed)="editing.set(null)">
        <h2 id="workbench-editor">タスクを編集</h2>
        <p>{{ task.title }}</p>
        <label for="workbench-title">タスク名</label>
        <input id="workbench-title" maxlength="150" [(ngModel)]="draftTitle" />
        @if (taskError()) {
          <p role="alert">{{ taskError() }}</p>
        }
        <div class="modal-actions">
          <button class="secondary" [disabled]="taskSaving()" (click)="editing.set(null)">
            キャンセル
          </button>
          <button class="primary" [disabled]="taskSaving()" (click)="saveTask(task)">
            保存する
          </button>
        </div>
      </app-dialog>
    }
  `,
  styles: `
    .virtual-viewport {
      height: 256px;
      overflow-y: auto;
      overflow-anchor: none;
      border: 1px solid #dce3e0;
    }
    .virtual-task {
      height: 64px;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 8px 16px;
      border-bottom: 1px solid #dce3e0;
    }
    .virtual-task > div {
      min-width: 0;
    }
    .virtual-task strong,
    .virtual-task p {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      margin: 0;
    }
    input[type='checkbox'] {
      width: auto;
      margin-right: 8px;
    }
  `,
})
export class Workbench {
  private viewport = viewChild<ElementRef<HTMLElement>>('viewport');
  private api = inject(Api);
  private http = inject(HttpClient);
  private destroy = inject(DestroyRef);
  id = inject(ActivatedRoute).snapshot.paramMap.get('id')!;
  private root = `/api/projects/${this.id}`;
  private storageKey = `connection:workbench:${this.id}:description`;
  query = signal('');
  appliedQuery = signal('');
  tasks = signal<Task[]>([]);
  start = signal(0);
  visibleTasks = computed(() => this.tasks().slice(this.start(), this.start() + 8));
  searchPending = signal(true);
  searchState = signal('検索中');
  searchError = signal('');
  showDescription = signal(true);
  private searchGeneration = 0;
  private searchTimer?: ReturnType<typeof setTimeout>;
  note = signal('');
  version = signal(0);
  notesReady = signal(false);
  saving = signal(false);
  conflict = signal(false);
  saveState = signal('読込中');
  noteError = signal('');
  private savedNote = '';
  private noteTimer?: ReturnType<typeof setTimeout>;
  editing = signal<Task | null>(null);
  draftTitle = '';
  taskSaving = signal(false);
  taskError = signal('');

  constructor() {
    try {
      this.showDescription.set(localStorage.getItem(this.storageKey) !== 'false');
    } catch {
      /* Storage may be unavailable. */
    }
    const storage = (event: StorageEvent) => {
      if (event.key === this.storageKey || event.key === null)
        this.showDescription.set(event.newValue !== 'false');
    };
    window.addEventListener('storage', storage);
    this.destroy.onDestroy(() => {
      clearTimeout(this.searchTimer);
      clearTimeout(this.noteTimer);
      window.removeEventListener('storage', storage);
    });
    this.search('', true);
    this.loadNotes();
  }
  search(query: string, immediate = false) {
    this.query.set(query);
    const generation = ++this.searchGeneration;
    clearTimeout(this.searchTimer);
    this.searchPending.set(true);
    this.searchState.set(`検索中：「${query}」`);
    this.searchError.set('');
    const run = () =>
      this.api
        .tasks(this.id, { q: query, sort: 'title' })
        .pipe(takeUntilDestroyed(this.destroy))
        .subscribe({
          next: (tasks) => {
            if (generation !== this.searchGeneration) return;
            this.tasks.set(tasks);
            this.appliedQuery.set(query);
            this.start.set(0);
            const viewport = this.viewport()?.nativeElement;
            if (viewport) viewport.scrollTop = 0;
            this.searchPending.set(false);
            this.searchState.set(`検索完了：「${query}」 ${tasks.length}件`);
          },
          error: () => {
            if (generation !== this.searchGeneration) return;
            this.searchPending.set(false);
            this.searchState.set(`検索失敗：「${query}」`);
            this.searchError.set('検索できませんでした。再実行してください。');
          },
        });
    if (immediate) run();
    else this.searchTimer = setTimeout(run, 250);
  }
  scroll(event: Event) {
    const top = (event.target as HTMLElement).scrollTop;
    this.start.set(Math.max(0, Math.min(Math.floor(top / 64), this.tasks().length - 4)));
  }
  setDescription(value: boolean) {
    this.showDescription.set(value);
    try {
      localStorage.setItem(this.storageKey, String(value));
    } catch {
      /* View still works without persistence. */
    }
  }
  loadNotes() {
    clearTimeout(this.noteTimer);
    this.notesReady.set(false);
    this.http
      .get<{ body: string; version: number }>(this.root + '/notes')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (value) => {
          this.note.set(value.body);
          this.savedNote = value.body;
          this.version.set(value.version);
          this.notesReady.set(true);
          this.conflict.set(false);
          this.noteError.set('');
          this.saveState.set(`保存済み（版 ${value.version}）`);
        },
        error: () => {
          this.saveState.set('読込失敗');
          this.noteError.set('メモを取得できませんでした。再取得してください。');
        },
      });
  }
  editNote(body: string) {
    this.note.set(body);
    clearTimeout(this.noteTimer);
    this.noteError.set('');
    this.saveState.set('未保存');
    this.noteTimer = setTimeout(() => this.saveNote(), 400);
  }
  saveNote() {
    clearTimeout(this.noteTimer);
    if (!this.notesReady() || this.saving() || this.conflict()) return;
    const body = this.note();
    if (body === this.savedNote) {
      this.saveState.set(`保存済み（版 ${this.version()}）`);
      return;
    }
    this.saving.set(true);
    this.saveState.set('保存中');
    this.noteError.set('');
    this.http
      .put<{ body: string; version: number }>(this.root + '/notes', {
        body,
        version: this.version(),
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (value) => {
          this.saving.set(false);
          this.version.set(value.version);
          this.savedNote = body;
          if (this.note() !== body) this.saveNote();
          else this.saveState.set(`保存済み（版 ${value.version}）`);
        },
        error: (error: HttpErrorResponse) => {
          this.saving.set(false);
          clearTimeout(this.noteTimer);
          this.conflict.set(error.status === 409);
          this.saveState.set(error.status === 409 ? '競合・未保存' : '保存失敗・未保存');
          this.noteError.set(
            error.status === 409
              ? '別の画面で更新されました。内容を控えてからサーバーのメモを再取得してください。'
              : 'メモを保存できませんでした。保存するボタンで再試行できます。',
          );
        },
      });
  }
  hasUnsavedNote() {
    return this.saving() || (this.notesReady() && this.note() !== this.savedNote);
  }
  open(task: Task) {
    this.draftTitle = task.title;
    this.taskError.set('');
    this.editing.set(task);
  }
  saveTask(task: Task) {
    if (this.taskSaving()) return;
    if (!this.draftTitle.trim()) {
      this.taskError.set('タスク名を入力してください');
      return;
    }
    this.taskSaving.set(true);
    this.api
      .saveTask(this.id, { ...task, title: this.draftTitle.trim() }, task.id)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.taskSaving.set(false);
          this.editing.set(null);
          this.search(this.query(), true);
        },
        error: () => {
          this.taskSaving.set(false);
          this.taskError.set('タスクを保存できませんでした。');
        },
      });
  }
}
