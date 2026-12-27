# Quartz 前端检查记录 · 2.0.0-preview.7

以 a88cae8 为基线，在本地生产构建中用 Chromium 检查。外部服务使用隔离测试或禁用，未使用玩家账号。首屏测量关闭 Service Worker，不代表 248 的公网延迟。

| 检查项 | 发现与处理 |
| --- | --- |
| 总览和查分首屏 | JS 解码总量从 1,228,319 降至 588,748 字节。96 个 WebP 文件改用带内容哈希的资源地址，按当前页面需要加载。React 运行时单独缓存，Best 50 分析延后加载。 |
| 登录和注册 | 独立入口原先会拉取示例档案、别名、曲库和配置。现在进入查分界面时再初始化。PWA 安装时仍会预缓存公共数据以支持离线使用。 |
| 列表和搜索 | 分离 Best 50 与查分筛选，缓存匹配结果和已玩谱面集合，避免翻页和移动搜索高亮时重复扫描。结果缩减时修正页码。 |
| 键盘 | 表单补充焦点轮廓。搜索框在输入法组合期间保留 Escape，关闭菜单时移除全局事件监听。实验室和训练页支持快速搜索。 |
| 颜色和移动布局 | 修正浅色 DX、难度标签、辅助文字和训练页数字。360 和 1280 像素宽、深浅两色各抽测九个页面。成绩行从 320 到 1280 像素选取十档宽度，覆盖图标加载失败。 |

## 复测

运行 `npm run build` 和 `npm start`，在另一终端执行以下命令。使用系统 Chromium 或通过 CHROME_PATH 指定可执行文件。

```sh
node tests/startup.mjs
for theme in light dark; do
  for width in 360 1280; do
    THEME=$theme WIDTH=$width node tests/dark.mjs || exit 1
  done
done
for check in mobile-scores filters export pwa studio goal; do
  APP=http://localhost:3000 node tests/$check.mjs || exit 1
done
```

对比度测试从隐藏文字后的截图取样，比较可见文字中心背景和计算前景色，普通文字阈值为 4.5，大字为 3。它无法覆盖图片内文字、透明渐变字、所有弹窗及每个背景像素。真实设备的输入法、触摸手感及外部谱面加载仍需单独验证。
