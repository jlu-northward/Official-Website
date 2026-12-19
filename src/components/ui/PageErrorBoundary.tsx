import { Component, type ReactNode } from "react";
import FailurePage from "./FailurePage";

// 脚本已挂载但渲染失败时，仍保留返回和重新加载入口。
export default class PageErrorBoundary extends Component<
	{ title: string; children: ReactNode },
	{ failed: boolean }
> {
	state = { failed: false };
	static getDerivedStateFromError() {
		return { failed: true };
	}

	render() {
		return this.state.failed ? (
			<FailurePage
				title={this.props.title}
				error="页面显示出错，请重新加载"
				retry={() => window.location.reload()}
			/>
		) : (
			this.props.children
		);
	}
}
