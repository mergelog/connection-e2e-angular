# connection-e2e-angular

Angular 21のプロジェクト・タスク管理UIです。一覧から詳細へ遷移し、タスクの追加・編集・削除、検索、絞り込み、並び替えを操作できます。

## 追加した画面・操作

- プロジェクト詳細 → 設定：名前・説明の編集、確認ダイアログからプロジェクトの削除。
- タスク名 → タスク詳細：情報の表示、コメントの追加・削除、一覧へ戻る。
- ダイアログ：Escapeでキャンセル、Tabのフォーカス制御、閉じた後のフォーカス復帰、背景スクロール抑止。
- 長いタスク一覧の先頭へ戻る、モバイルでの表の横スクロール、コメント履歴の縦スクロール。
- プロジェクト削除時は所属するタスク・コメントも削除します。

## ローカルでUIを起動

Node.js 22.12以降の22系とnpmを使用します。APIの起動方法は `connection-e2e-python/README.md` を参照してください。

```bash
npm ci
npm start
```

http://127.0.0.1:4200 を開きます。`/api` は `http://127.0.0.1:8000` へ転送します。別のAPIを使う場合は `API_TARGET=http://127.0.0.1:別ポート npm start` を指定します。

```bash
npm run build
```

## E2Eのローカル実行

以下の3リポジトリを同じ親ディレクトリへcloneします。Python 3.11、Node.js 22、Dockerの起動が必要です。

```text
workspace/
  connection-e2e-angular/
  connection-e2e-python/
  connection-e2e-test/
```

```bash
cd ../connection-e2e-test
python3 -m venv .venv
source .venv/bin/activate
# 初回: 依存関係とChromiumの準備も行う
python scripts/run.py --mode parallel
# 準備済みの場合
python scripts/run.py --skip-install --mode parallel --workers 4
# 調査用
python scripts/run.py --skip-install --mode serial
python scripts/run.py --skip-install --mode individual --test tests/test_e2e.py::test_create_task
```

- 毎回、PostgreSQL 18.7の専用コンテナ・API・UIを起動します。ポートは動的に割り当てます。
- テストごとにfixtureで専用プロジェクトとブラウザーコンテキストを準備し、終了時にデータを削除します。
- 終了時は成功・失敗にかかわらず専用コンテナとプロセスを削除します。開発用DBは使用しません。
- ローカルでは各リポジトリの作業ツリーを使います。CIの再現時は、Actionsの実行サマリーに記録された3つのSHAを各リポジトリでcheckoutしてから実行します。
- 結果は `connection-e2e-test/artifacts/` に保存します。`junit.xml`、`versions.json`、UI・API・PostgreSQLのログ、失敗時のスクリーンショット・トレースを確認できます。
- トレースを開く例: `python -m playwright show-trace artifacts/playwright/対象ケース/trace.zip`

## GitHub Actionsの動き

設定を再現する手順は[マージ前E2Eと自動マージの設定手順](docs/e2e-auto-merge-setup.md)を参照してください。

- `main` 向けPRの作成・追加push・再オープン・レビュー準備完了時に、マージ前のE2Eを全150ケース・4並列で実行します。
- `main` へのpushでも、取り込み後の最新UI/API/E2Eの組み合わせを検証します。別々のPRで成功しても同時取り込みで競合する場合を検出するためです。
- UI側のワークフローは、E2Eリポジトリの再利用可能ワークフローを呼びます。
- 共通ワークフローが3リポジトリを取得し、ローカルと同じ `scripts/run.py` で実行します。
- UIはPRの変更をマージ先へ仮に取り込んだコミット（`github.sha`）、API・E2Eは取得時点の最新 `main` を使用します。
- 共通ワークフローは `uses: ...@main`、E2Eコードは `e2e_ref: main` で追従します。APIやE2EのSHAを手動更新する作業は不要です。
- Actionsの実行サマリーに3リポジトリのSHAとPostgreSQLイメージを表示します。
- ログ・テスト結果はActions実行画面のArtifactsから取得できます（保存期間14日）。
- 結果はPRのChecksで確認できます。失敗時は同じPRへ修正をpushすると再実行されます。
- GitHub側で `main` の必須チェックを `e2e / e2e`（GitHub Actions）に設定しています。マージ先の最新状態での成功を要求し、管理者にも適用します。
- リポジトリの自動マージを有効にしています。同じリポジトリ内の非Draft PRは `.github/workflows/auto-merge.yml` が自動マージを設定し、必須E2Eの成功後にマージコミットで `main` へ取り込みます。
- Draftはレビュー準備完了時に自動マージを設定します。forkからのPRは自動設定の対象外で、メンテナーが確認して手動でマージまたは自動マージを有効化します。
- 自動マージのworkflowは `pull_request` を使い、PRのコードをcheckoutせず、GitHub CLIで対象のhead SHAを照合して設定します。書き込み権限を持つこのworkflowは同じリポジトリ内のPRだけで実行します。E2Eは読み取り権限の別workflowで実行します。

## 手動実行

Actions → **Connection E2E** → **Run workflow** から実行します。

- `ui_ref` / `api_ref`: 空欄ならUIは選択したブランチの実行SHA、APIは最新 `main` を使います。ブランチ名・タグ・コミットSHAも指定できます。
- `mode`: `parallel`（並列）、`serial`（直列）、`individual`（個別）。
- `test`: 個別実行時に `tests/test_e2e.py::test_create_task` などのノードIDを指定します。
- `e2e_ref`: runnerコードのブランチ・タグ・SHA。既定は `main`。共通workflow自体は `@main` のままです。workflow自体の変更を試す場合は、E2Eリポジトリの変更ブランチで **Verify shared E2E** を手動実行し、`ui_ref` / `api_ref` に対象SHAを指定します。

## 非公開リポジトリを使用する場合

- 公開リポジトリ同士では追加トークンは不要です。
- API・E2Eが非公開の場合は、3リポジトリのContentsを読み取れるトークンをUIリポジトリのActions Secret `REPOS_READ_TOKEN` に登録します。
- 共通ワークフローが非公開の場合は、E2Eリポジトリの Settings → Actions → General → Access で呼び出し元からの利用を許可します。公開リポジトリから非公開の共通ワークフローは利用できません。
- API起点の実行でも、APIリポジトリ側に同じ認証設定が必要です。

## E2Eの並列実行と時間短縮

ローカル・GitHub Actionsとも全150ケースを既定4並列で実行します。手動実行のworkers入力で並列数を変更できます。同じPRへの追加pushでは、以前のE2Eをキャンセルします。
改善内容と準備・後片付けを含む計測結果は [E2E全体時間の改善](https://github.com/mergelog/connection-e2e-test/blob/main/docs/e2e-performance.md) を参照してください。`artifacts/timings.json` とActionsの実行サマリーに段階別の時間を記録します。

実行基盤の調査・失敗ケース再実行・期限・成果物の指定は、[E2E運用手順](https://github.com/mergelog/connection-e2e-test/blob/main/README.md)を参照してください。

## 運用パターン検証画面

プロジェクト詳細の「プロジェクトの運用」から、版番号付き共有メモ、選択タスクの一括変更、CSV取込・ダウンロード、外部カタログ取込を利用できます。CSVは `title,description,status,priority,due_date` の順で1〜100件です。不正な行を含むファイルは全件取り消します。共有メモの競合時は下書きを保持し、再取得してから保存できます。同じカタログIDはプロジェクトごとに一度だけ取り込みます。

外部連携先はAPI側の `EXTERNAL_API_URL` で設定します。E2E runnerが独立したmock HTTPサーバーを起動し、遅延・障害・不正データを再現します。

## 高度なタスク作業

プロジェクト一覧の各プロジェクトから「高度なタスク作業」を開けます。ライブ検索、共有メモの自動保存と競合検出、仮想スクロール、タスク編集、説明表示設定のタブ間同期を備えます。未保存メモがあるSPA内遷移では確認します。再取得ボタンは入力中の本文をサーバーの値に置き換えるため、競合した本文は先に控えてください。

既存のtasks/notes APIを使います。説明設定はproject単位で保存し、メモはDBへ保存します。仮想化はブラウザー側のDOMだけが対象で、APIからは全件取得します。reload・タブ終了時の未保存保護は対象外です。E2E側の `docs/e2e-failure-scenarios.md` に失敗観点と検証記録があります。
