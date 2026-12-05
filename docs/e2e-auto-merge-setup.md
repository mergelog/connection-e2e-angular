# マージ前E2Eと自動マージの設定手順

更新日：2026-12-05（JST）

`main` 向けPRでUI・API・DBを接続したE2Eを実行し、成功したPRを自動マージするための手順です。現在の構成を別環境で再設定する場合にも使えます。設定にはGitHub側のリポジトリ設定とworkflowファイルの両方が必要です。

## 対象と完成後の動き

| リポジトリ | 役割 | 必須チェックと自動マージの設定 |
| --- | --- | --- |
| `mergelog/connection-e2e-angular` | Angular UIとE2Eの起動 | 設定する |
| `mergelog/connection-e2e-python` | Python APIとE2Eの起動 | 設定する |
| `mergelog/connection-e2e-test` | 共通workflowとPython版Playwrightの50ケース | UI・APIから呼び出す。このリポジトリ自体には設定しない |

完成後は、同じリポジトリ内の非Draft PRについて次の順で動作します。

1. `main` 向けPRを作成、またはPRのブランチへ追加pushする。
2. `Connection E2E` が全50ケースを4並列で実行する。
3. `Enable auto-merge` が、そのPRの自動マージを有効にする。E2Eと並行して実行される。
4. 必須チェック `e2e / e2e` の成功を待ち、GitHubがマージコミットを作成して `main` へ取り込む。

E2Eが失敗した場合はマージを保留します。同じPRへ修正をpushすると再検証されます。Draftはレビュー準備完了時に自動マージを設定し、forkからのPRはメンテナーが判断して対応します。

## 事前準備

- GitHubアカウントは `mergelog` を使用し、UI・APIリポジトリの管理者権限を持つこと。
- 3リポジトリに `main` が存在し、共通workflowからUI・API・E2Eを取得できること。現在はすべて公開リポジトリ。
- UI・APIのActionsを有効にすること。
- ローカルで編集する場合は3リポジトリを同じ親ディレクトリへcloneすること。

公開リポジトリ同士の現在の構成では、追加の認証Secretは不要です。自動マージworkflowはGitHubが発行する `github.token` を使います。非公開化する場合の `REPOS_READ_TOKEN` は[README](../README.md#非公開リポジトリを使用する場合)を参照してください。

## 1 E2Eの起動用workflowを配置する

初回導入では、まずE2EだけをPRで実行できる状態にします。自動マージworkflowは、手順3で必須チェックを設定した後に追加します。

共通処理は[E2Eリポジトリのworkflow](https://github.com/mergelog/connection-e2e-test/blob/main/.github/workflows/e2e.yml)を使用します。UI側の `.github/workflows/e2e.yml` は次の内容です。

```yaml
name: Connection E2E
on:
  pull_request:
    branches: [main]
    types: [opened, synchronize, reopened, ready_for_review]
  workflow_dispatch:
    inputs:
      ui_ref:
        description: UI branch, tag or SHA (empty uses selected workflow commit)
        type: string
        default: ''
      api_ref:
        description: API branch, tag or SHA (empty uses latest main)
        type: string
        default: ''
      mode:
        description: Execution mode
        type: choice
        options: [parallel, serial, individual]
        default: parallel
      workers:
        description: Parallel workers (used in parallel mode)
        type: number
        default: 4
      test:
        description: Individual test node ID, e.g. tests/test_e2e.py::test_create_task
        type: string
        default: ''
permissions:
  contents: read
concurrency:
  group: connection-e2e-${{ github.event.pull_request.number || github.ref }}
  cancel-in-progress: true
jobs:
  e2e:
    uses: mergelog/connection-e2e-test/.github/workflows/e2e.yml@main
    with:
      ui_ref: ${{ inputs.ui_ref || github.sha }}
      api_ref: ${{ inputs.api_ref || 'main' }}
      e2e_ref: main
      mode: ${{ inputs.mode || 'parallel' }}
      workers: ${{ inputs.workers || 4 }}
      test: ${{ inputs.test || '' }}
    secrets:
      REPOS_READ_TOKEN: ${{ secrets.REPOS_READ_TOKEN }}
```

API側にも同じ起動用workflowを配置し、起動元となるAPIに `github.sha`、相手側のUIに `main` を渡します。API側のファイル全体は[こちら](https://github.com/mergelog/connection-e2e-python/blob/main/.github/workflows/e2e.yml)を参照してください。UI側との差分は入力欄の説明と、次の `with` の指定です。

```yaml
    with:
      ui_ref: ${{ inputs.ui_ref || 'main' }}
      api_ref: ${{ inputs.api_ref || github.sha }}
      e2e_ref: main
      mode: ${{ inputs.mode || 'parallel' }}
      workers: ${{ inputs.workers || 4 }}
      test: ${{ inputs.test || '' }}
```

### 取得するコードの考え方

| 起動元 | UI | API | E2Eコードと共通workflow |
| --- | --- | --- | --- |
| UIのPR | PRの変更をmainへ仮に取り込んだコミット | 取得時点の最新main | 最新main |
| APIのPR | 取得時点の最新main | PRの変更をmainへ仮に取り込んだコミット | 最新main |

PR時の `github.sha` は仮マージコミットを指します。相手側とE2Eの固定hashを手動更新する運用にはしていません。実際に取得したSHAは実行サマリーとArtifactsの `versions.json` で確認します。

手動実行では、起動元のrefが空欄なら選択したブランチの実行SHA、相手側は最新mainを使います。UI・APIのブランチ名・タグ・SHAを入力して対象を変更することもできます。

### 必須チェックを登録する前に一度実行する

UI・APIそれぞれで `main` 向けPRを作成し、Actionsで `Connection E2E` が起動することを確認します。PRのChecksには `e2e / e2e` が表示されます。この実績を作ってから、手順3の必須チェックに登録します。

この段階ではまだ自動マージworkflowを追加していないため、PRは開いたまま設定を進めます。現在のリポジトリでは導入済みなので、この準備実行は不要です。

## 2 リポジトリの自動マージを許可する

UI・APIの両リポジトリで、次を設定します。

1. リポジトリの **Settings → General** を開く。
2. **Pull Requests** で **Allow auto-merge** を有効にする。
3. マージコミットを許可する設定も有効にする。今回のworkflowは `--merge` を使う。

リポジトリでの許可に加え、PRごとの自動マージ有効化が必要です。後者は手順4のworkflowで自動化します。[GitHub公式の自動マージ設定手順](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-auto-merge-for-pull-requests-in-your-repository)も参照できます。

## 3 mainの必須チェックを設定する

UI・APIそれぞれの **Settings → Branches** で、クラシック形式のブランチ保護ルールを作成します。今回の構成はRulesetではなく、このブランチ保護を使っています。既存の保護ルールがある場合は、そのルールに条件を追加してください。

| 項目 | 設定値 |
| --- | --- |
| 対象ブランチ | `main` |
| Require status checks to pass before merging | 有効 |
| Require branches to be up to date before merging | 有効 |
| 必須チェック名 | `e2e / e2e` |
| チェックの提供元 | GitHub Actions |
| 管理者を含めて保護ルールの迂回を禁止 | 有効 |
| force pushとブランチ削除の許可 | 無効 |

保存後、対象が `main` になっていることと、必須チェック名を確認します。自動マージの登録ジョブである `enable` は必須チェックに指定しません。[GitHub公式のブランチ保護手順](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/managing-a-branch-protection-rule)でも各操作を確認できます。

現在は、追加のレビュー承認人数やmerge queueは設定していません。E2E成功を必須条件にしています。

### GitHub APIでの対応値

実施時はGitHub REST APIで設定し、設定後に読み戻して確認しました。GitHub画面で設定した場合も、次の状態になれば同じ構成です。

リポジトリの設定は `allow_auto_merge: true`、mainの保護は次の内容です。

```json
{
  "required_status_checks": {
    "strict": true,
    "checks": [
      {
        "context": "e2e / e2e",
        "app_id": 15368
      }
    ]
  },
  "enforce_admins": true,
  "required_pull_request_reviews": null,
  "restrictions": null
}
```

`15368` は、今回の実行チェックで確認したGitHub ActionsのアプリIDです。このJSONは今回の構成の記録です。既存の保護設定を更新する場合は、既存のレビュー条件や制限も維持してください。

## 4 PRごとの自動マージを有効にするworkflowを追加する

UI・APIの両方に `.github/workflows/auto-merge.yml` を追加します。

```yaml
name: Enable auto-merge
on:
  pull_request:
    branches: [main]
    types: [opened, synchronize, reopened, ready_for_review]
permissions:
  contents: write
  pull-requests: write
jobs:
  enable:
    if: >-
      !github.event.pull_request.draft &&
      github.event.pull_request.head.repo.full_name == github.repository
    runs-on: ubuntu-24.04
    steps:
      - name: Enable auto-merge after required checks pass
        env:
          GH_TOKEN: ${{ github.token }}
          GH_REPO: ${{ github.repository }}
          PR_NUMBER: ${{ github.event.pull_request.number }}
          PR_HEAD_SHA: ${{ github.event.pull_request.head.sha }}
        run: gh pr merge "$PR_NUMBER" --auto --merge --match-head-commit "$PR_HEAD_SHA"
```

このworkflowの動作は次のとおりです。

- 同じリポジトリ内の、DraftではないPRだけで実行する。
- PRのコードをcheckoutせず、GitHub CLIで自動マージを有効にする。
- `contents: write` と `pull-requests: write` を、このworkflowだけに指定する。E2E側は `contents: read` のままにする。
- `--match-head-commit` で処理対象のPR先頭SHAを照合する。
- `--auto` で必須チェックの完了を待ち、`--merge` でマージコミットを作る。[GitHub CLIの各オプション](https://cli.github.com/manual/gh_pr_merge)を参照できます。

現在の構成ではActionsの既定権限は読み取りのままです。必要な書き込み権限は上のYAMLで指定します。ActionsによるPR作成・レビュー承認を許可する追加設定は使っていません。

初回導入用PRでも、必須チェックとリポジトリの自動マージ許可を先に設定します。自動設定workflowがまだ動かない場合は、そのPRだけ画面から自動マージを有効にしてください。以降はworkflowが設定します。

## 5 GitHub上で動作確認する

1. UIまたはAPIでブランチを作り、変更をpushする。
2. 同じリポジトリから `main` 向けの非Draft PRを作成する。
3. Actionsで `Connection E2E` と `Enable auto-merge` が起動することを確認する。
4. `Enable auto-merge` の成功後、PRが自動マージ待ちになることを確認する。このジョブの成功はE2Eの成功を意味しない。
5. E2E完了前はPRが開いたままで、`e2e / e2e` の成功を待っていることを確認する。
6. E2Eの全50ケースが成功した後、PRが `Merged` になることを確認する。自動設定・マージの実行者は `github-actions[bot]`。
7. E2EのActions実行画面で、テスト対象SHAのサマリーとArtifactsを確認する。

| 成果物 | 確認内容 |
| --- | --- |
| `junit.xml` | tests=50、errors=0、failures=0、skipped=0 |
| `timings.json` | workers=4、準備・起動・テスト・後片付けを含む時間 |
| `versions.json` | UI・API・E2Eの取得SHAとPostgreSQLイメージ |
| `isolation.json` | remaining_projects=0、remaining_tasks=0、remaining_comments=0 |
| `ui.log`、`api.log`、`postgres.log` | 起動・実行時のログ |

Artifactsの保存期間は14日です。失敗時にはPlaywrightのスクリーンショット・トレースも確認します。

### 初回導入時の確認結果（15ケース時点）

2026-12-05（JST）に、UI・APIの両方で自動設定からマージ完了まで確認しました。

| 起動元 | PR | 自動マージ設定の実行 | E2Eの実行 | 結果 |
| --- | --- | --- | --- | --- |
| UI | [PR #2](https://github.com/mergelog/connection-e2e-angular/pull/2) | [成功](https://github.com/mergelog/connection-e2e-angular/actions/runs/47486192105) | [15ケース成功](https://github.com/mergelog/connection-e2e-angular/actions/runs/47486192656) | botによる自動マージ完了 |
| API | [PR #2](https://github.com/mergelog/connection-e2e-python/pull/2) | [成功](https://github.com/mergelog/connection-e2e-python/actions/runs/47486195476) | [15ケース成功](https://github.com/mergelog/connection-e2e-python/actions/runs/47486196111) | botによる自動マージ完了 |

## 困ったときの確認箇所

| 状況 | 確認と対応 |
| --- | --- |
| E2Eが成功しても自動マージされない | リポジトリの自動マージ許可、PRごとの自動マージ状態、`Enable auto-merge` の結果、Draft・forkの条件を確認する |
| 必須チェックが見つからない | E2Eを一度実行して `e2e / e2e` を表示させ、提供元GitHub Actionsとともに登録する |
| 自動マージ設定だけが成功し、マージされない | 必須E2Eの完了・成功、競合、マージ先に対するブランチの最新状態を確認する |
| main更新後にマージ待ちになる | PRで最新mainを取り込んでブランチを更新し、追加pushによりE2Eを再実行する。現在のworkflowはブランチの自動更新を行わない |
| 自動マージworkflowが権限不足で失敗する | YAMLの `contents: write` と `pull-requests: write`、リポジトリや組織のActionsポリシーを確認する |
| `pull_request_target` のstartup_failureが出る | 今回の公開リポジトリでは既定ポリシーにより起動を拒否された。最終版の `pull_request` のworkflowを使う |
| E2Eが失敗する | Artifactsのログ・JUnit・トレースを調べ、同じPRへ修正をpushする |

自動マージを停止したい場合は、対象PRで自動マージを解除したうえで、`auto-merge.yml` の自動設定を止めます。mainの必須E2Eチェックを維持すれば、E2E成功後に手動でマージする運用にできます。
