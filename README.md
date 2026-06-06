# 背单词小游戏

一个支持英译中、中译英和混合挑战的网页背单词游戏。

## 在线发布

项目已配置 GitHub Pages 自动发布。推送到 `main` 分支后，GitHub Actions 会自动更新在线网页。

## 以后如何更新题库

游戏页面只读取 `words.js`。以后更新题库时，只需重新生成并上传这个文件，页面代码无需修改。

本地题库源文件放在：

```text
D:\.codex\mao\wordlist
```

支持的题库源文件：

- Word：`.doc`、`.docx`
- 文本：`.txt`、`.md`
- 数据：`.csv`、`.json`
- 截图：`.png`、`.jpg`、`.jpeg`、`.webp`、`.bmp`、`.tif`、`.tiff`

文件名示例：

```text
YiLin_XB3U3.doc
YiLin_XB3U4.doc
YiLin_XB4U1.docx
```

游戏中会显示为：

```text
译林 选择性必修3 Unit 3
译林 选择性必修3 Unit 4
译林 选择性必修4 Unit 1
```

更新源文件后运行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File D:\.codex\mao_game\sync_wordlists.ps1
```

脚本会重新生成 `words.js`。将新的 `words.js` 更新到 GitHub 后，在线游戏会自动发布最新版题库。

截图需要先识别为同名 `.ocr.txt`。将截图放入题库文件夹后，可以让 Codex 识别并同步。
