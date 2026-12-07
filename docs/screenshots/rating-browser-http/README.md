# 2026-12-07 独立浏览器验收

截图来自本地生产构建、Chrome 和合成 API/OSS 响应；没有生产访问或写入，不代表真机及真实上传联调。

| 场景 | 截图 |
| --- | --- |
| 旧版无桥阻断（历史对照） | [旧提示](../rating-header/production-no-bridge.jpg) |
| 无 App 对象，浏览器正常登录 | [390px 登录](browser-login-390.png) |
| 登录后直接 HTTP，查看对象与地图链接 | [390px 详情](browser-detail-390.png) |
| 上传后业务提交失败，保留输入与图片并可重试 | [390px 评分弹层](browser-upload-retry-390.png) |
| 320px 暗色，无文档横向溢出 | [320px 详情](browser-dark-320.png) |
| 只注入广场 accessToken，旧评分桥被设为抛错且未调用 | [390px App token](app-token-only-390.png) |

另验证：生产 `?preview=1` 不加载演示数据；App token 提前/延迟到达、null 后登录、换号；页面请求及初始化请求 HTTP 401 后回到登录；网页资料和浏览器返回。全部外部 API/上传响应均为本地模拟。
