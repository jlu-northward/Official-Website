import { siteConfig } from "config";
import { memo } from "react";
import { FiCompass, FiFileText, FiGrid, FiShield } from "react-icons/fi";
import ImagePreview from "../ui/ImagePreview";
import ThemeToggle from "../ui/ThemeToggle";

const QR_SRC = "/qrcode/wechat-official.jpg";

const Footer = () => {
	return (
		<footer className="liquid-glass liquid-glass--thin rounded-t-[2.5rem] border-x-0 border-b-0 border-t border-black/[0.06] px-5 py-10 sm:rounded-t-[3.5rem] dark:border-white/[0.08]">
			<div className="mx-auto max-w-6xl">
				<div className="grid gap-10 md:grid-cols-[1fr_auto] md:items-center">
					<div>
						<a
							href="/"
							data-easter-egg-logo
							className="inline-flex items-center gap-3.5 rounded-xl outline-none focus-visible:ring-4 focus-visible:ring-sky-500/25"
						>
							<img
								src="/brand/favicon-512.svg"
								alt=""
								className="h-14 w-14 rounded-3xl shadow-sm"
							/>
							<span className="text-3xl font-semibold tracking-[-0.03em] text-neutral-950 dark:text-white">
								{siteConfig.title}
							</span>
						</a>
						<p className="mt-3 max-w-lg text-sm leading-6 text-neutral-500 dark:text-neutral-400">
							吉大人自己的校园社区。
						</p>
					</div>

					<ImagePreview
						images={[{ src: QR_SRC, alt: "向北 App 微信公众号二维码" }]}
					>
						<button
							type="button"
							className="liquid-glass liquid-glass--interactive card-lift flex cursor-pointer items-center gap-6 rounded-[2rem] border border-black/[0.06] p-5 pr-9 text-left transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-500/25 dark:border-white/[0.09]"
							aria-label="放大公众号二维码"
						>
							<img
								src={QR_SRC}
								alt="向北 App 微信公众号二维码"
								width={128}
								height={128}
								className="h-28 w-28 rounded-2xl bg-white p-1.5 sm:h-32 sm:w-32"
							/>
							<span>
								<span className="block text-xl font-semibold tracking-[-0.02em] text-neutral-900 sm:text-2xl dark:text-white">
									关注「大鹅」
								</span>
								<span className="mt-1.5 block text-base text-neutral-500 dark:text-neutral-400">
									获取向北最新动态
								</span>
							</span>
						</button>
					</ImagePreview>
				</div>

				<div className="mt-10 flex flex-col gap-5 border-t border-black/[0.06] pt-6 text-xs text-neutral-500 sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.07] dark:text-neutral-400">
					<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
						<span>
							向北App © {new Date().getFullYear()} All rights reserved.
						</span>
						<a
							href={siteConfig.icp.url}
							target="_blank"
							rel="noopener noreferrer"
							className="rounded-md outline-none transition-colors duration-300 hover:text-neutral-800 focus-visible:ring-2 focus-visible:ring-sky-500/30 dark:hover:text-neutral-200"
						>
							{siteConfig.icp.number}
						</a>
					</div>
					<div className="flex flex-wrap items-center gap-5">
						<a
							href="/tools/"
							className="inline-flex items-center gap-1.5 rounded-md outline-none transition-colors duration-300 hover:text-neutral-800 focus-visible:ring-2 focus-visible:ring-sky-500/30 dark:hover:text-neutral-200"
						>
							<FiGrid className="h-3.5 w-3.5" />
							校园工具箱
						</a>
						<a
							href="/square/"
							className="inline-flex items-center gap-1.5 rounded-md outline-none transition-colors duration-300 hover:text-neutral-800 focus-visible:ring-2 focus-visible:ring-sky-500/30 dark:hover:text-neutral-200"
						>
							<FiCompass className="h-3.5 w-3.5" />
							广场
						</a>
						<a
							href="/privacy/"
							className="inline-flex items-center gap-1.5 rounded-md outline-none transition-colors duration-300 hover:text-neutral-800 focus-visible:ring-2 focus-visible:ring-sky-500/30 dark:hover:text-neutral-200"
						>
							<FiShield className="h-3.5 w-3.5" />
							隐私政策
						</a>
						<a
							href="/terms/"
							className="inline-flex items-center gap-1.5 rounded-md outline-none transition-colors duration-300 hover:text-neutral-800 focus-visible:ring-2 focus-visible:ring-sky-500/30 dark:hover:text-neutral-200"
						>
							<FiFileText className="h-3.5 w-3.5" />
							使用条款
						</a>
						<ThemeToggle />
					</div>
				</div>
			</div>
		</footer>
	);
};

export default memo(Footer);
