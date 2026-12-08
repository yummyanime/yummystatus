import { Component, type ErrorInfo, type ReactNode } from "react";
import styles from "./ErrorBoundary.module.scss";
import Button from "../Button/Button.tsx";
import { t } from "../../i18n.ts";

type State = { hasError: boolean };

class ErrorBoundary extends Component<{ children: ReactNode }, State> {
    state: State = { hasError: false };

    static getDerivedStateFromError(): State {
        return { hasError: true };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error(error, info.componentStack);
    }

    render() {
        if (!this.state.hasError) return this.props.children;

        return (
            <div className={styles.errorBoundary}>
                <h2 className={styles.title}>{t("errorBoundaryTitle")}</h2>
                <Button onClick={() => window.location.reload()}>
                    {t("errorBoundaryReload")}
                </Button>
            </div>
        );
    }
}

export default ErrorBoundary;
