import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
	children: ReactNode;
}

interface State {
	crashed: boolean;
}

// any render crash shows this instead of a blank white page
export class ErrorBoundary extends Component<Props, State> {
	state: State = { crashed: false };

	static getDerivedStateFromError(): State {
		return { crashed: true };
	}

	componentDidCatch(error: Error, info: ErrorInfo) {
		console.error(error, info.componentStack);
	}

	render() {
		if (!this.state.crashed) return this.props.children;

		return (
			<main className="page">
				<div className="banner banner--error" role="alert">
					<p>Something broke on our side. Reload the page and try again.</p>
					<button type="button" onClick={() => window.location.reload()}>
						Reload
					</button>
				</div>
			</main>
		);
	}
}
