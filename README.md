# pm-interview-prep
Password-protected personal interview study guide

## 学习材料音频

Physical AI 页的「答题方法与表达」「技术基础」「架构与任务推演」
「九个架构组件」「录屏总结与摘录」「音频全文转写」「视频重点」
和「行业与 SAP 洞见」均支持逐条播放、暂停、停止、拖动进度与调速。
技术基础和架构组件展开条目后显示播放器；架构图与任务模拟会播放当前选项的讲解。
切换中英文后，朗读与正文语言对应。全文转写保留原语言，播放的是整理文本的朗读。

新增朗读使用本机离线语音生成，音频与学习材料均加密保存。

## 本地预览

运行 `python3 -m http.server 8765 --bind 127.0.0.1`，打开
`http://127.0.0.1:8765/physical-ai/`，使用原访问码解锁。

更新网站时需同时发布 `physical-ai/index.html`、`physical-ai/section-audio.js`
和新增的 `physical-ai/audio/reading-*.bin` 音频文件。
