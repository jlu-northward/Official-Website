import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { buildCommentBody } from "../src/features/rating/comment-form.ts";
import {
	legacyComment,
	legacyRank,
	legacySubject,
} from "../src/features/rating/preview-legacy.ts";

// 用项目现有的 Vite 编译 TSX，验证真实组件接收旧 DTO 后的输出。
const server = await createServer({
	configFile: false,
	cacheDir: "node_modules/.vite-rating-tests",
	server: { middlewareMode: true, watch: null },
	esbuild: { jsx: "automatic" },
});
after(() => server.close());
const { SubjectRow } = await server.ssrLoadModule(
	"/src/features/rating/ui.tsx",
);
const { CommentCard, Composer } = await server.ssrLoadModule(
	"/src/features/rating/Comments.tsx",
);
const { RankView } = await server.ssrLoadModule(
	"/src/features/rating/RankViews.tsx",
);
const render = (component, props) =>
	renderToStaticMarkup(createElement(component, props));
const callbacks = { onReply() {}, onEdit() {}, onChanged() {} };

const editFields = (comment = legacyComment) => ({
	content: comment.content,
	score: comment.score,
	anonymous: comment.is_anonymous === 1,
	images: (comment.image_url || []).map((url) => ({ objectKey: url, url })),
	editing: comment,
	isReply: false,
});

test("仅改分保留未编辑的历史正文和图片，不重新提交旧外链", () => {
	const original = { ...legacyComment, content: "  旧正文\n保留空白  " };
	const before = structuredClone(original);
	assert.deepEqual(buildCommentBody({ ...editFields(original), score: 9 }), {
		is_anonymous: 1,
		score: 9,
	});
	assert.deepEqual(original, before);
});

test("增删图片才提交附件字段，清空用空数组，保留原图引用", () => {
	const fields = editFields();
	assert.deepEqual(buildCommentBody({ ...fields, images: [] }).image_url, []);
	const newImage = {
		objectKey: "rate/42/new.jpg",
		url: "https://example.com/new.jpg",
	};
	assert.deepEqual(
		buildCommentBody({ ...fields, images: [...fields.images, newImage] })
			.image_url,
		[...legacyComment.image_url, newImage.objectKey],
	);
	assert.equal(
		buildCommentBody({ ...fields, content: " 更新正文 " }).content,
		"更新正文",
	);
});

test("新评价完整提交，编辑回复不混入根评分", () => {
	assert.deepEqual(buildCommentBody({ ...editFields(), editing: undefined }), {
		content: legacyComment.content,
		is_anonymous: 1,
		image_url: legacyComment.image_url,
		score: 7,
	});
	assert.deepEqual(buildCommentBody({ ...editFields(), isReply: true }), {
		is_anonymous: 1,
	});
});

test("旧榜单缺少类型和封面仍可打开，不强制补齐校园信息", () => {
	const html = render(RankView, { rank: legacyRank, campuses: [], query: "" });
	assert.match(html, /校园生活榜/);
	assert.match(html, /添加评分对象/);
	assert.doesNotMatch(html, /校区筛选|拍摄月份|类型筛选/);
});

test("旧对象保留 ID、评分、人数、描述，nullable 元数据不影响渲染", () => {
	for (const metadata of [
		{},
		{ campusCode: null, tags: null, products: null, recommendedMonths: null },
	]) {
		const subject = { ...legacySubject, ...metadata };
		const before = structuredClone(subject);
		const html = render(SubjectRow, { subject, campuses: [], index: 0 });
		assert.match(html, /href="#\/subjects\/60"/);
		assert.match(html, /老食堂/);
		assert.match(html, /以前留下的校园记忆/);
		assert.match(html, /7\.5/);
		assert.match(html, /2人评分/);
		assert.doesNotMatch(html, /NaN|undefined/);
		assert.deepEqual(subject, before);
	}
});

test("旧空分数和空人数按未评分显示，不伪造评分", () => {
	const html = render(SubjectRow, {
		subject: {
			...legacySubject,
			avgScore: null,
			totalCount: null,
			description: null,
		},
		campuses: [],
	});
	assert.match(html, /暂无评分/);
	assert.doesNotMatch(html, /NaN|undefined|null/);
});

test("历史匿名评价保留日期、正文、图片、点赞和编辑入口", () => {
	const before = structuredClone(legacyComment);
	const html = render(CommentCard, { comment: legacyComment, ...callbacks });
	assert.match(html, /匿名同学/);
	assert.match(html, /旧评价第一行\n第二行也要保留/);
	assert.match(html, /<time dateTime="2025-06-01T/);
	assert.ok(html.indexOf("<time") < html.indexOf('class="rate-comment-stars"'));
	assert.match(html, /legacy-photo\.jpg/);
	assert.match(html, /aria-label="7分"/);
	assert.match(html, /取消点赞/);
	assert.match(html, />8<\/button>/);
	assert.match(html, /aria-label="编辑评价"/);
	assert.deepEqual(legacyComment, before);
});

test("编辑历史评价初始化保留奇数分、换行、匿名和原图片", () => {
	const html = render(Composer, {
		subjectId: 60,
		target: { editing: legacyComment },
		onClose() {},
		onSaved() {},
	});
	assert.doesNotMatch(html, /rate-score-feedback/);
	assert.equal(buildCommentBody(editFields()).score, legacyComment.score);
	assert.match(html, /旧评价第一行\n第二行也要保留/);
	assert.match(html, /legacy-photo\.jpg/);
	assert.match(html, /role="switch"[^>]*aria-checked="true"/);
	assert.match(html, /class="rate-anon-glyph[^"]*"[^>]*data-active="true"/);
	assert.match(html, /已匿名/);
	assert.doesNotMatch(html, /type="checkbox"/);
	assert.match(html, /保存修改/);
});

test("评分输入弹层的匿名开关采用 App 风格无边框按钮与斜线图标", () => {
	const html = render(Composer, {
		subjectId: 60,
		target: { score: 8 },
		onClose() {},
		onSaved() {},
	});
	assert.match(html, /role="switch"[^>]*aria-checked="false"/);
	assert.match(html, /class="rate-anon-glyph[^"]*"[^>]*data-active="false"/);
	assert.match(html, /rate-anon-slash/);
	assert.match(html, /未匿名/);
	assert.doesNotMatch(html, /type="checkbox"/);
});

test("尊重评分隐私开关，匿名头像不泄露，实名回复不关联匿名评分", () => {
	const hidden = render(CommentCard, {
		comment: {
			...legacyComment,
			show_rate_badge: false,
			authorAvatar: "https://example.com/private-avatar.jpg",
		},
		...callbacks,
	});
	assert.doesNotMatch(hidden, /aria-label="7分"|private-avatar/);
	const reply = render(CommentCard, {
		comment: {
			...legacyComment,
			parentId: 59,
			is_anonymous: 0,
			score: 0,
			user_score: null,
			show_rate_badge: false,
		},
		...callbacks,
	});
	assert.doesNotMatch(reply, /rate-comment-stars/);
});

test("评分标记以 user_score 为准，旧响应缺该字段时保留原 score", () => {
	const renderScore = (fields) =>
		render(CommentCard, {
			comment: { ...legacyComment, ...fields },
			...callbacks,
		});
	assert.match(renderScore({ score: 0, user_score: 9 }), /aria-label="9分"/);
	assert.match(
		renderScore({
			score: 7,
			user_score: undefined,
			show_rate_badge: undefined,
		}),
		/aria-label="7分"/,
	);
	assert.doesNotMatch(
		renderScore({ score: 7, user_score: 0 }),
		/rate-comment-stars/,
	);
});

// 回复标题同样遵守匿名契约，不能使用 DTO 中残留的实名。
test("匿名评价的回复弹层不暴露作者名，且不显示根评分选择器", () => {
	const html = render(Composer, {
		subjectId: 60,
		target: { reply: { ...legacyComment, authorName: "不应展示的实名" } },
		onClose() {},
		onSaved() {},
	});
	assert.match(html, /回复 匿名同学/);
	assert.match(html, /placeholder="回复 匿名同学："/);
	assert.doesNotMatch(
		html,
		/不应展示的实名|选择评分|rate-composer-quote|旧评价第一行/,
	);
});

test("评论头部将身份时间和点赞分列，全部回复使用按钮而非页面链接", () => {
	const html = render(CommentCard, {
		comment: { ...legacyComment, replyCount: 2 },
		...callbacks,
		onViewReplies() {},
	});
	assert.match(html, /rate-comment-heading/);
	assert.match(html, /rate-comment-identity/);
	assert.match(html, /<button[^>]*class="[^"]*\brate-reply-preview\b/);
	assert.match(html, /查看全部 2 条回复/);
	assert.doesNotMatch(html, /href="[^"]*replies/);
	assert.ok(
		html.indexOf("rate-comment-rating") < html.indexOf("rate-comment-like"),
	);
});

test("评分评论和回复预览复用 App 表情，未知代码与 HTML 保持纯文本", () => {
	const html = render(CommentCard, {
		comment: {
			...legacyComment,
			content: "你好[送花]\n[未知]<script>bad()</script>",
			replyCount: 1,
			replies: [{ ...legacyComment, rateId: 12345, content: "[狗头]" }],
		},
		...callbacks,
	});
	assert.match(html, /src="\/emojis\/emoji_rose.png"/);
	assert.match(html, /src="\/emojis\/emoji_doge.png"/);
	assert.match(html, /\[未知\]&lt;script&gt;/);
	assert.doesNotMatch(html, /<script>/);
	const quote = render(Composer, {
		subjectId: 1,
		target: { reply: { ...legacyComment, content: "[加油]" } },
		onClose() {},
		onSaved() {},
	});
	assert.doesNotMatch(quote, /rate-composer-quote|emoji_fighting.png/);
	assert.match(quote, /rate-composer-toolbar/);
	assert.match(quote, /placeholder="回复 匿名同学："/);
});

test("新增对象预填当前榜单并使用自定义下拉，字段集中且顺序正确", async () => {
	const { CreateSubject } = await server.ssrLoadModule(
		"/src/features/rating/CreateSubject.tsx",
	);
	const html = render(CreateSubject, {
		ranks: [{ ...legacyRank, status: 1 }],
		campuses: [],
		initialRankId: legacyRank.id,
	});
	assert.match(html, /role="combobox"/);
	assert.ok(html.includes(legacyRank.title));
	assert.doesNotMatch(html, /请选择榜单/);
	assert.equal((html.match(/class="rate-form-card"/g) || []).length, 1);
	const labels = [
		"选择榜单",
		"对象封面图",
		"对象名称",
		"简介",
		"类型标签（选填）",
	];
	let previous = -1;
	for (const label of labels) {
		const index = html.indexOf(label, previous + 1);
		assert.ok(index > previous);
		previous = index;
	}
	assert.ok(html.indexOf("提交审核") > html.indexOf("</fieldset>"));
});

test("App 内嵌态检测识别 data-embedded 且卡片链接默认禁用拖拽", async () => {
	const { isEmbeddedApp } = await server.ssrLoadModule(
		"/src/components/ui/AppLink.tsx",
	);
	const prevDocument = globalThis.document;
	globalThis.document = {
		documentElement: {
			hasAttribute: (name) => name === "data-embedded",
		},
	};
	try {
		assert.equal(isEmbeddedApp(), true);
		const html = render(SubjectRow, {
			subject: legacySubject,
			campuses: [],
			index: 0,
		});
		assert.match(html, /draggable="false"/);
	} finally {
		globalThis.document = prevDocument;
	}
});
