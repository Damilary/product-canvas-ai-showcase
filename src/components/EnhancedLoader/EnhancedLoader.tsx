import React, { FC, useEffect, useState, useRef } from 'react';
import gsap from 'gsap';
import { LOADER_TIPS } from '../../constants/loaderTips';
import './EnhancedLoader.css';

interface EnhancedLoaderProps {
    processingSteps: string[];
    currentStep: number;
    onCancel: () => void;
}

const EnhancedLoader: FC<EnhancedLoaderProps> = ({ processingSteps, currentStep, onCancel }) => {
    const [currentTip, setCurrentTip] = useState(LOADER_TIPS[0]);
    const totalSteps = processingSteps?.length || 0;
    const containerRef = useRef<HTMLDivElement>(null);

    // Cycle through tips every 5 seconds
    useEffect(() => {
        const tipInterval = setInterval(() => {
            setCurrentTip(prevTip => {
                if (!prevTip) return LOADER_TIPS[0];
                const currentIndex = LOADER_TIPS.indexOf(prevTip);
                const nextIndex = (currentIndex + 1) % LOADER_TIPS.length;
                return LOADER_TIPS[nextIndex];
            });
        }, 5000);

        return () => clearInterval(tipInterval);
    }, []);

    // GSAP Orchestrated timeline on mount
    useEffect(() => {
        if (!containerRef.current) return;

        // Context scope to safely cleanup animations
        const ctx = gsap.context(() => {
            const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

            // 1. Fade and slide in the main loader content
            tl.fromTo('.enhanced-loader-content',
                { opacity: 0, scale: 0.95, y: 15 },
                { opacity: 1, scale: 1, y: 0, duration: 0.6 }
            );

            // 2. Orchestrate a chronological stagger wave on the pixel grid
            tl.fromTo('.pixel',
                { opacity: 0, scale: 0.2 },
                {
                    opacity: 0.8,
                    scale: 1,
                    duration: 0.7,
                    stagger: {
                        grid: [8, 8],
                        from: 'center',
                        amount: 0.8
                    }
                },
                '-=0.3'
            );

            // 3. Stagger reveal titles, active subtitle steps, and tips
            tl.fromTo('.loader-title',
                { opacity: 0, y: -15 },
                { opacity: 1, y: 0, duration: 0.5 },
                '-=0.5'
            );

            tl.fromTo('.loader-subtitle-wrapper',
                { opacity: 0, y: 10 },
                { opacity: 1, y: 0, duration: 0.5 },
                '-=0.3'
            );

            tl.fromTo('.loader-tip-wrapper',
                { opacity: 0, y: 15 },
                { opacity: 1, y: 0, duration: 0.5 },
                '-=0.3'
            );

            tl.fromTo('.loader-cancel-btn',
                { opacity: 0, scale: 0.9 },
                { opacity: 1, scale: 1, duration: 0.4 },
                '-=0.2'
            );

            // Constant ambient shimmer loop on background glow pixels
            gsap.to('.pixel', {
                opacity: 0.3,
                duration: 1.5,
                repeat: -1,
                yoyo: true,
                stagger: {
                    grid: [8, 8],
                    from: 'random',
                    amount: 1.5
                }
            });
        }, containerRef);

        return () => ctx.revert();
    }, []);

    // Animate active steps and pulse on currentStep change
    useEffect(() => {
        if (!containerRef.current) return;

        // Transition the active step cleanly with a subtle border highlight animation
        const activeStep = containerRef.current.querySelector('.loader-subtitle-step.active');
        if (activeStep) {
            gsap.fromTo(activeStep,
                { x: -20, opacity: 0.4 },
                { x: 0, opacity: 1, duration: 0.4, ease: 'power2.out' }
            );
        }

        // Ripple glow effect on pixel grid to indicate a step change
        gsap.fromTo('.pixel',
            { filter: 'brightness(1.8) contrast(1.2)' },
            { filter: 'brightness(1) contrast(1)', duration: 0.8, stagger: { grid: [8, 8], from: 'center', amount: 0.4 } }
        );
    }, [currentStep]);

    // Animate tip change
    useEffect(() => {
        if (!containerRef.current) return;
        const tipEl = containerRef.current.querySelector('.loader-tip');
        if (tipEl) {
            gsap.fromTo(tipEl,
                { opacity: 0, y: 10 },
                { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }
            );
        }
    }, [currentTip]);

    // Generate 64 pixels for the grid animation
    const pixels = Array.from({ length: 64 }, (_, i) => <div key={i} className="pixel"></div>);

    // Determine the encouraging title based on progress
    let title = "Generating Your Image...";
    if (totalSteps > 0) {
        const isLastStep = currentStep === totalSteps - 1;
        if (isLastStep) {
            title = "Almost there!";
        } else if (currentStep >= Math.floor(totalSteps * 0.7)) {
            title = "Your image is nearly ready!";
        }
    }

    return (
        <div ref={containerRef} className="enhanced-loader-content">
            <div className="pixel-grid">
                {pixels}
            </div>

            <div className="loader-text-container">
                <h2 className="loader-title">
                    {title}
                </h2>

                <div className="loader-subtitle-wrapper">
                    {processingSteps.map((step, index) => (
                        <div key={index} className={`loader-subtitle-step ${index === currentStep ? 'active' : ''}`}>
                            {`Step ${index + 1} of ${totalSteps}: ${step}`}
                        </div>
                    ))}
                    {processingSteps.length === 0 && (
                        <div className="loader-subtitle-step active">
                            Initializing...
                        </div>
                    )}
                </div>

                <div className="loader-tip-wrapper">
                   <p className="loader-tip">{currentTip}</p>
                </div>
            </div>

            <button className="loader-cancel-btn" onClick={onCancel}>
                Cancel
            </button>
        </div>
    );
};

export default EnhancedLoader;
