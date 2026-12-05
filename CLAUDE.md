# AI法務共通モジュール (legal-core)

社内限定の契約管理・AIレビュー・弁護士相談管理システム。将来、人事総務/SFA/RPO等から共通API経由で利用される。

## 技術スタック
Next.js 15 (App Router) / TypeScript / Tailwind / shadcn互換UI / Supabase (Postgres, Auth, Storage Private) / Vercel。電子署名はCloudSign(手動連携。API実装は契約プラン確定まで禁止)。

## ディレクトリ方針
- `src/lib/` 業務ロジック(UI非依存)。`src/app/api/v1/` 共通API。`src/app/(app)/` 社内UI。
- `src/lib/ai/` AI Provider抽象。プロバイダは `AI_PROVIDER` 環境変数で切替。
- `supabase/migrations/` スキーマ。マイクロサービス化など過剰設計はしない。

## セキュリティ規約(必須)
- 全テーブルRLS有効。クライアントからservice_roleキーを使わない(サーバー専用 `src/lib/supabase/admin.ts` のみ)。
- Storageは非公開バケットのみ。取得は署名付きURL(短寿命)。
- AI APIキー・Secretキーは `NEXT_PUBLIC_` を付けない。コミット禁止(.env* は gitignore)。
- 外部AIへは必要最小限のテキストのみ送る(個人情報はマスキング)。
- 重要操作は `audit_logs` に記録。
- AI出力は必ず「法的な最終判断ではない」旨を表示。
- 本番データを開発/テストに使わない。

## 承認が必要な操作
DBの破壊的変更、本番へのマイグレーション適用、契約書の外部送信、課金が発生する操作。

## DB運用メモ
- このSupabaseプロジェクトはテーブルに自動GRANTされない。**新テーブルを作るマイグレーションでは、RLSと同時に `grant ... to authenticated / service_role` を必ず書く**(anonには付与しない)。
- 権限・RLSの検証は、トランザクション内でテストユーザーを作り、最後に例外でロールバックして本番に何も残さない方式で行う。
