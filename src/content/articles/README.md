# 文章目录说明

每篇文章在 `src/content/articles/<slug>/` 下建一个独立文件夹，里面放 `index.md` 和这篇文章用到的图片，访问路径自动为 `/article/<slug>/`。

## 目录结构示例

```text
src/content/articles/
└── my-new-post/
    ├── index.md
    └── img/
        ├── cover.jpg
        └── screenshot.png
```

## `index.md` Frontmatter 模板

```yaml
---
title: "文章标题"
description: "一两句话概括文章内容，用于列表页摘要和分享卡片。"
publishedAt: 2026-12-11
# updatedAt: 2026-12-12 # 可选
author: "你的名字" # 或使用对象写法：
# author:
#   name: "你的名字"
#   role: "向北团队"
#   url: "https://github.com/..."
#   avatar: "/avatars/nohup.jpg"
# cover: "./img/cover.jpg" # 可选，放在同文章的 img/ 目录下
coverAlt: "封面图说明" # 可选
tags:
  - "产品思考"
draft: false # 设为 true 时在生产构建中隐藏，本地 dev 仍可预览
---
```

正文里直接用相对路径引用 `img/` 目录下的图片即可，Astro 会在构建时自动转为 WebP 压缩并生成响应式图片：

```markdown
![图片说明](./img/screenshot.png)
*可选的斜体图注，会自动居中显示为浅色小字*
```

同一段落连续写两张图片（中间不留空行）会自动双列并排显示：

```markdown
![左图](./img/left.jpg)
![右图](./img/right.jpg)
*并排图片图注*
```
