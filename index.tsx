import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './src/App';
import ErrorBoundary from './src/components/ErrorBoundary/ErrorBoundary';
import { AuthProvider } from './src/contexts/AuthContext';
import { ToastProvider } from './src/components/Toast/ToastContext';
import './index.css';

/**
 * Main Entry Point for the React Application.
 * This file binds the React component tree (starting at App)
 * to the DOM element with id 'root'. It also wraps the app
 * with routing context (BrowserRouter) and global error handling.
 */
const rootElement = document.getElementById('root');
if (rootElement) {
    const root = createRoot(rootElement);
    root.render(
        <React.StrictMode>
            <ErrorBoundary>
                <AuthProvider>
                    <ToastProvider>
                        <BrowserRouter>
                            <App />
                        </BrowserRouter>
                    </ToastProvider>
                </AuthProvider>
            </ErrorBoundary>
        </React.StrictMode>
    );
}
