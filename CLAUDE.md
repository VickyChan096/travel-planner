# CLAUDE.md

## Commit 規則

**commit 前一定要先把完整的 commit 文字給使用者檢查，得到同意後才能 commit。** 每次同意只適用於當次的 commit。

格式依照 [Conventional Commits](https://www.conventionalcommits.org/)：

```
類型: 簡短描述

- 詳細說明（選填，內容簡單時可省略）
```

| 類型 | 用途 |
|---|---|
| `feat` | 新增功能 |
| `fix` | 修正錯誤 |
| `refactor` | 重整程式，不改變功能 |
| `docs` | 只改文件 |
| `style` | 只改排版格式，不影響執行 |
| `chore` | 清理、套件、設定等雜項 |

- 類型用英文小寫，描述用繁體中文，結尾不加句號。
- 一個 commit 只做一件事，不相關的改動要分開。
- 破壞相容性的改動（例如移除功能）在類型後加 `!`，例如 `feat!: 移除翻譯與語言切換功能`。
