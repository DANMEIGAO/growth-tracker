# 成长记录 PWA

这是一个手机优先的 PWA 原型，包含日记录、周复盘、月度统计、账号登录和 Supabase 云端同步接口。

## 文件
- `index.html`：手机端界面
- `app.js`：记录、统计、认证和同步逻辑
- `config.js`：Supabase 项目配置
- `schema.sql`：云端数据库表与行级安全策略
- `manifest.webmanifest`、`sw.js`、`icon.svg`：PWA 安装与缓存

## 启用云端同步
1. 在 https://supabase.com 创建一个项目。
2. 打开项目的 SQL Editor，执行 `schema.sql` 全部内容。
3. 在 Project Settings / API 中复制 Project URL 和 anon/public key。
4. 将这两项填入 `config.js` 的 `SUPABASE_URL` 和 `SUPABASE_ANON_KEY`。
   - 只能使用 anon/public key。
   - 绝不能把 `service_role` key 放入前端。
5. 将整个文件夹部署到支持 HTTPS 的静态网站托管服务。
6. 在 Supabase Authentication 的 URL Configuration 中，将正式网站地址加入 Site URL / Redirect URLs。
7. 用邮箱注册账号，登录后即可跨设备同步。

## 本地预览
PWA 的 Service Worker 需要 HTTPS 或 localhost。可在本地静态服务器运行，例如：
`python -m http.server 8000`
然后打开 `http://localhost:8000`。

## 使用
- 手机浏览器访问 HTTPS 部署地址。
- Android：浏览器菜单中选择“安装应用”或“添加到主屏幕”。
- iPhone：用 Safari 打开，点击分享按钮，再选“添加到主屏幕”。
- 周、月统计由每日记录自动汇总；周/月复盘文本单独保存。
- 导出按钮可导出当前设备缓存的 JSON 备份。

## 重要说明
当前代码是可部署的前端原型。云端同步只有在配置 Supabase 项目、执行 SQL 并部署到 HTTPS 后才会真正启用。当前版本尚未经过真实设备上的完整验收；建议先用测试账号验证注册、登录、保存、换设备登录和数据恢复流程。
