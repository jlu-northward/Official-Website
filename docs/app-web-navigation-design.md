# 官网与客户端统一导航设计

## 1. 设计图

```mermaid
flowchart TD
    A["调用方明确指定 target，传入页面参数或链接"] --> B["官网 navigate()"]
    B --> C["按 target 和运行环境选择打开方式"]
    C --> D["网页：生成网页地址"]
    C --> E["内嵌 WebView：生成客户端页面参数"]
    C --> F["浏览器：展示打开 App 和获取 App"]
    D --> G["在当前 WebView 或浏览器打开网页"]
    E --> H["openAppPage"]
    H --> I["客户端 AppNavigator"]
    F -->|用户选择打开 App| I
    F -->|用户选择获取 App| J["获取 App 页面"]
```

## 2. 导航目标与运行环境

调用方必须明确传入 `target`，包括 `auto`。**先确定在哪里打开，再把链接转换为对应的地址或页面参数。** 手机浏览器和电脑浏览器都属于官网 Web。

| target | 客户端内嵌 WebView      | 官网 Web（浏览器）                     |
| ------ | ----------------------- | -------------------------------------- |
| `app`  | 打开客户端页面          | 展示“打开 App”和“获取 App”，由用户选择 |
| `web`  | 在当前 WebView 打开网页 | 在浏览器打开网页                       |
| `auto` | 打开客户端页面          | 在浏览器打开对应网页                   |

## 3. 特殊情况的处理

### 短链接与地址转换

`p123`、`northward://app/?postId=123` 和 `https://northward.zone/?postId=123` 都指向帖子 123。链接格式不决定 `target`。

- 指定 `web` 时，短链接和客户端链接都转换为已登记的官网帖子详情地址。
- 指定 `app` 时，官网帖子链接也转换为客户端的 `postDetail` 和 `postId: 123`。
- 指定 `auto` 时，按上表选择打开方式，再做相同的转换。

短链接 `p` 表示帖子，`u` 表示用户，后接不带前导零的正整数。解析时使用原始地址，避免把 `p123` 拼成相对路径。Markdown 中的 `[123](p123)` 只提供地址，不自带 `target`。接入统一导航时须由调用方明确指定。广场评分分区统一使用 `rating`。

### 旧客户端加载新版官网

官网通过客户端环境标记识别内嵌 WebView。即使客户端没有声明 `appNavigation`，也不能因此把它当成普通浏览器。

例如，用户在旧客户端里点击新版官网的帖子链接 `p123`。如果客户端没有 `openAppPage`、协议版本不兼容，或支持的页面中没有 `postDetail`，点击结果如下。

| target | 点击后的行为                                    |
| ------ | ----------------------------------------------- |
| `app`  | 留在原页，不显示“打开 App”或“获取 App”          |
| `auto` | 留在原页，即使官网有帖子详情页也不改开网页      |
| `web`  | 有对应网页时在当前 WebView 打开，没有则留在原页 |

官网只对客户端明确支持的页面发起调用。旧客户端已支持的页面仍可正常打开。

### 无法跳转时

| 场景                                                       | 点击后的行为                                 |
| ---------------------------------------------------------- | -------------------------------------------- |
| 缺少 `target`、值无效、链接或参数有误                      | 留在原页，不根据 URL 补选打开方式            |
| 内嵌 WebView 选择 `app` 或 `auto`，客户端拒绝请求          | 留在原页，不提示，不改开网页                 |
| 需要打开客户端页面，但普通外链没有对应页面                 | 留在原页。需要访问外链时明确指定 `web`       |
| `web` 或浏览器中的 `auto` 需要转换地址，但官网没有对应页面 | 留在原页，不提示打开客户端                   |
| 浏览器中的 `app` 无法确认客户端是否打开                    | 保留“打开 App”和“获取 App”，不自动进入下载页 |
| 客户端调用异常、超时或返回结果无效                         | 跳转可能已经发生，不重试、不另开网页         |

页面已经打开后，登录、权限、内容不存在和网络错误由目标页面处理。

## 4. 官网和客户端的适配

**官网 Web**

- 业务入口统一调用 `navigate()`。由它接管的链接先阻止浏览器默认跳转，避免一次点击打开两次。
- 维护短链接、客户端链接、官网路径与页面参数的对应关系。普通相对路径和 HTTP(S) 地址可直接用于网页跳转。
- 在 `src/lib/host-bridge/` 集中读取客户端环境标记和支持的页面，统一调用 `openAppPage` 并校验返回结果。

**客户端**

- WebView 校验官网顶层页面来源、协议版本和请求结构，将 `openAppPage` 请求交给 `AppNavigator.openPage()`。
- `AppNavigator` 统一登记官网可打开的页面和参数规则，生成支持列表。官网请求由 `openPage()` 转成客户端路由并交给 `openRoute()`。系统打开链接继续使用现有 `resolveUrl()` 规则，保持原行为。切换广场分区时复用现有首页。
- 用户主页和广场 Tab 统一通过 `openAppPage` 打开，移除 `openUserProfile` 和 `openSquareSection` 两个专用接口。

## 5. 官网和客户端的协议参数

### 官网接收的参数

`navigate()` 接收以下两种格式之一。`target` 必填，取值为 `app`、`web` 或 `auto`。以下两次调用含义相同。

```ts
navigate({ target: "auto", href: "p123" });
navigate({ target: "auto", page: "postDetail", params: { postId: 123 } });
```

### 客户端接收的参数

在内嵌 WebView 中，上例由官网转换为一次桥接调用。客户端只接收协议版本、页面名称和参数，无需再判断 `target` 或解析原始链接。

```ts
callHandler("openAppPage", {
	version: 1,
	page: "postDetail",
	params: { postId: 123 },
});
```

两端共用以下 `page` 和 `params` 定义。所有 ID 均为正整数。

| page              | params 示例                                      | 说明                                                                                     |
| ----------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `postDetail`      | `{ postId: 123, commentId: 456 }`                | `commentId` 可选，用于定位评论                                                           |
| `userProfile`     | `{ uid: 1001 }`                                  | 打开用户主页                                                                             |
| `home`            | `{ tab: "home", contentTab: "latest" }`         | `tab` 可取 `home`、`square`、`schedule`、`messages` 或 `profile`。`contentTab` 仅用于首页 |
| `schedule`        | `{}`                                              | 打开课表 Tab                                                                             |
| `messages`        | `{}`                                              | 打开消息 Tab                                                                             |
| `profile`         | `{}`                                              | 打开个人中心 Tab                                                                         |
| `squareSection`   | `{ section: "rating" }`                          | `section` 可取 `square`、`rating` 或 `clubs`                                             |
| `settings`        | `{}`                                              | 打开设置                                                                                 |
| `about`           | `{}`                                              | 打开关于页面                                                                             |
| `search`          | `{ type: 0 }`                                     | `type` 可取 `0` 或 `1`                                                                   |
| `newPost`         | `{ boardId: 1 }`                                  | `boardId` 可选                                                                           |
| `chat`            | `{ conversationId: 12 }` 或 `{ targetUid: 1001 }` | 可选传入 `targetName` 和 `targetAvatar`                                                   |

### 客户端声明和返回值

客户端通过 `window.northwardCapabilities.appNavigation` 声明协议版本和支持的页面。例如以下声明支持四个页面。

```json
{
	"version": 1,
	"pages": ["userProfile", "postDetail", "settings", "squareSection"]
}
```

`openAppPage` 发起跳转后立即返回 `{ ok: true }`，不等待页面加载或用户返回。失败时返回 `{ ok: false, code: "unsupported_page" }`。可用的错误码包括 `unsupported_version`（版本不支持）、`unsupported_page`（页面不支持）、`invalid_params`（参数错误）和 `unavailable`（无法执行）。

## 6. 特殊说明

**登录态与 `target` 无关。** 客户端通过 `WebViewPage` 打开受信任的官网顶层页面时，新建 WebView、整页跳转和刷新都会注入当前 accessToken。未登录时注入 `null`。客户端页面沿用客户端登录态，浏览器使用官网自己的登录态。

- 官网来源按协议、主机和端口精确匹配。生产环境使用 `https://northward.zone`，开发环境使用客户端配置的官网地址。子域名单独配置，第三方 iframe 不接收凭据。
- 官网读取 `window.northwardAuth.accessToken` 并订阅 `northwardAuthChanged`。登录态就绪后，需要认证的请求携带 `Authorization: Bearer <accessToken>`。URL、Markdown 和导航参数中不传 token。
