import { Component, DestroyRef, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Api, Task } from './api';

@Component({
  selector: 'app-operations',
  imports: [FormsModule, RouterLink],
  template: `
    <a class="breadcrumb" [routerLink]="['/projects', id]">← タスク一覧</a>
    <h1>プロジェクトの運用</h1>
    @if (error()) {
      <p role="alert" class="error-banner">{{ error() }}</p>
    }
    @if (notice()) {
      <p role="status" class="success">{{ notice() }}</p>
    }
    <section class="panel" aria-label="共有メモ">
      <h2>共有メモ</h2>
      <label for="notes">メモ</label>
      <textarea
        id="notes"
        [ngModel]="note()"
        (ngModelChange)="note.set($event)"
        maxlength="2000"
      ></textarea>
      <p data-testid="note-version">版 {{ version() }}</p>
      <button class="primary" [disabled]="busy() || !notesReady()" (click)="saveNotes()">
        メモを保存
      </button>
      <button class="secondary" [disabled]="busy()" (click)="loadNotes()">メモを再取得</button>
    </section>
    <section class="panel" aria-label="外部連携">
      <h2>外部カタログから取り込み</h2>
      <label for="source">カタログID</label>
      <input id="source" [(ngModel)]="source" maxlength="120" [disabled]="busy()" />
      <button class="primary" [disabled]="busy()" (click)="externalImport()">
        外部から取り込む
      </button>
      @if (busy()) {
        <p role="status">処理中…</p>
      }
    </section>
    <section class="panel" aria-label="CSV入出力">
      <h2>CSV入出力</h2>
      <p>title, description, status, priority, due_date の順で1〜100件を取り込みます。</p>
      <label for="csv">CSVファイル</label>
      <input
        id="csv"
        type="file"
        accept=".csv,text/csv"
        [disabled]="busy()"
        (change)="readFile($event)"
      />
      <button class="primary" [disabled]="busy() || readingFile()" (click)="importCsv()">
        CSVを取り込む
      </button>
      <a [href]="root + '/export-csv'" download="tasks.csv">CSVをダウンロード</a>
    </section>
    <section class="panel" aria-label="一括変更">
      <h2>タスクの一括変更</h2>
      <label for="batch-status">変更先ステータス</label>
      <select id="batch-status" [(ngModel)]="status">
        <option value="todo">未着手</option>
        <option value="doing">進行中</option>
        <option value="done">完了</option>
      </select>
      @for (task of tasks(); track task.id) {
        <label class="batch-choice"
          ><input
            type="checkbox"
            [checked]="selected.has(task.id)"
            (change)="toggle(task.id)"
            [disabled]="busy()"
          />{{ task.title }}</label
        >
      }
      <button class="primary" [disabled]="busy()" (click)="batch()">選択タスクを更新</button>
    </section>
  `,
})
export class Operations {
  private http = inject(HttpClient);
  private api = inject(Api);
  private destroy = inject(DestroyRef);
  id = inject(ActivatedRoute).snapshot.paramMap.get('id')!;
  root = `/api/projects/${this.id}`;
  error = signal('');
  notice = signal('');
  busy = signal(false);
  notesReady = signal(false);
  readingFile = signal(false);
  private fileVersion = 0;
  version = signal(0);
  tasks = signal<Task[]>([]);
  note = signal('');
  source = '';
  csv = '';
  status = 'done';
  selected = new Set<string>();
  constructor() {
    this.loadNotes();
    this.loadTasks();
  }
  private fail(error: HttpErrorResponse) {
    this.busy.set(false);
    this.error.set(
      typeof error.error?.detail === 'string'
        ? error.error.detail
        : '処理できませんでした。入力を確認してください。',
    );
  }
  private begin() {
    this.error.set('');
    this.notice.set('');
    this.busy.set(true);
  }
  loadNotes() {
    this.http
      .get<{ body: string; version: number }>(this.root + '/notes')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (value) => {
          this.note.set(value.body);
          this.version.set(value.version);
          this.notesReady.set(true);
          this.error.set('');
        },
        error: (error) => this.fail(error),
      });
  }
  loadTasks() {
    this.api
      .tasks(this.id, {})
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (tasks) => this.tasks.set(tasks),
        error: (error) => this.fail(error),
      });
  }
  saveNotes() {
    if (this.busy() || !this.notesReady()) return;
    this.begin();
    this.http
      .put<{ body: string; version: number }>(this.root + '/notes', {
        body: this.note(),
        version: this.version(),
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (value) => {
          this.version.set(value.version);
          this.busy.set(false);
          this.notice.set('メモを保存しました');
        },
        error: (error) => this.fail(error),
      });
  }
  externalImport() {
    if (this.busy()) return;
    this.error.set('');
    this.notice.set('');
    if (!this.source.trim()) {
      this.error.set('カタログIDを入力してください');
      return;
    }
    this.begin();
    this.http
      .post<{ count: number; already_imported: boolean }>(this.root + '/external-import', {
        source: this.source.trim(),
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (value) => {
          this.busy.set(false);
          this.notice.set(
            value.already_imported ? '取り込み済みです' : `${value.count}件を取り込みました`,
          );
          this.loadTasks();
        },
        error: (error) => this.fail(error),
      });
  }
  async readFile(event: Event) {
    const version = ++this.fileVersion;
    const file = (event.target as HTMLInputElement).files?.[0];
    this.csv = '';
    this.readingFile.set(false);
    this.error.set('');
    if (!file) return;
    if (file.size > 100000) {
      this.error.set('CSVファイルは100KB以内にしてください');
      return;
    }
    this.readingFile.set(true);
    try {
      const content = await file.text();
      if (version === this.fileVersion) this.csv = content;
    } catch {
      if (version === this.fileVersion) this.error.set('CSVファイルを読み込めませんでした');
    } finally {
      if (version === this.fileVersion) this.readingFile.set(false);
    }
  }
  importCsv() {
    if (this.busy() || this.readingFile()) return;
    this.error.set('');
    this.notice.set('');
    if (!this.csv) {
      this.error.set('CSVファイルを選択してください');
      return;
    }
    this.begin();
    this.http
      .post<{ count: number }>(this.root + '/import-csv', { content: this.csv })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (value) => {
          this.busy.set(false);
          this.notice.set(`${value.count}件を取り込みました`);
          this.loadTasks();
        },
        error: (error) => this.fail(error),
      });
  }
  toggle(id: string) {
    this.selected.has(id) ? this.selected.delete(id) : this.selected.add(id);
  }
  batch() {
    if (this.busy()) return;
    this.error.set('');
    this.notice.set('');
    if (!this.selected.size) {
      this.error.set('タスクを選択してください');
      return;
    }
    this.begin();
    this.http
      .post<{ count: number }>(this.root + '/batch-status', {
        ids: [...this.selected],
        status: this.status,
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (value) => {
          this.busy.set(false);
          this.selected.clear();
          this.notice.set(`${value.count}件を更新しました`);
          this.loadTasks();
        },
        error: (error) => this.fail(error),
      });
  }
}
