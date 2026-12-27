import React, { FC, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import './PricingPage.css';

const PricingPage: FC = () => {
    const { user, userData, signInWithGoogle, isAuthenticating } = useAuth();
    const [statusNotice, setStatusNotice] = useState<string | null>(null);

    const handleUpgrade = (tier: string) => {
        if (!user) {
            void signInWithGoogle();
            return;
        }

        const notice = tier === 'free'
            ? 'You are signed in and can continue using the Free plan. Billing is not required.'
            : tier === 'enterprise'
                ? 'Enterprise sales contact is not connected in this build yet. No request was sent.'
                : 'Pro billing is not connected in this build yet. No charge has been made.';

        setStatusNotice(notice);
        setTimeout(() => setStatusNotice(null), 6000);
    };

    return (
        <div className="pricing-page">
            <header className="pricing-header">
                <h1>Simple, Transparent Pricing</h1>
                <p>Choose the right plan to power your product imagery with AI.</p>
            </header>

            {statusNotice && (
                <div className="pricing-notice-banner" role="status">
                    <span>{statusNotice}</span>
                    <button type="button" onClick={() => setStatusNotice(null)} className="notice-dismiss-btn" aria-label="Dismiss">×</button>
                </div>
            )}

            <div className="pricing-cards-container">
                {/* Free Plan */}
                <div className={`pricing-card ${userData?.subscriptionTier === 'free' ? 'active-plan' : ''}`}>
                    <div className="card-header">
                        <h2>Free</h2>
                        <p className="price">$0<span>/month</span></p>
                    </div>
                    <div className="card-body">
                        <ul>
                            <li>10 AI Generation Tokens</li>
                            <li>Standard Resolution</li>
                            <li>Basic Background Removal</li>
                            <li>Community Support</li>
                        </ul>
                        <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={userData?.subscriptionTier === 'free' || isAuthenticating}
                            onClick={() => handleUpgrade('free')}
                        >
                            {userData?.subscriptionTier === 'free' ? 'Current Plan' : (isAuthenticating && !user ? 'Signing In...' : 'Get Started')}
                        </button>
                    </div>
                </div>

                {/* Pro Plan */}
                <div className={`pricing-card popular ${userData?.subscriptionTier === 'pro' ? 'active-plan' : ''}`}>
                    <div className="popular-badge">Recommended</div>
                    <div className="card-header">
                        <h2>Pro</h2>
                        <p className="price">$29<span>/month</span></p>
                    </div>
                    <div className="card-body">
                        <ul>
                            <li>500 AI Generation Tokens</li>
                            <li>4K High Resolution</li>
                            <li>Advanced Object Eraser</li>
                            <li>Batch Processing Tools</li>
                            <li>Priority Support</li>
                        </ul>
                        <button
                            type="button"
                            className="btn btn-primary"
                            disabled={userData?.subscriptionTier === 'pro' || isAuthenticating}
                            onClick={() => handleUpgrade('pro')}
                        >
                            {userData?.subscriptionTier === 'pro' ? 'Current Plan' : (isAuthenticating && !user ? 'Signing In...' : 'Upgrade to Pro')}
                        </button>
                    </div>
                </div>

                {/* Enterprise Plan */}
                <div className={`pricing-card ${userData?.subscriptionTier === 'enterprise' ? 'active-plan' : ''}`}>
                    <div className="card-header">
                        <h2>Enterprise</h2>
                        <p className="price">Custom</p>
                    </div>
                    <div className="card-body">
                        <ul>
                            <li>Unlimited Tokens</li>
                            <li>Developer API Access</li>
                            <li>Custom Models</li>
                            <li>Dedicated Account Manager</li>
                            <li>SLA Guarantee</li>
                        </ul>
                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => handleUpgrade('enterprise')}
                        >
                            Contact Sales
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default PricingPage;
