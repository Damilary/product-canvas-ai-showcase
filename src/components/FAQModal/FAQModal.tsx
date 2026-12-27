import React, { FC, useEffect, useState, useMemo } from 'react';
import * as FramerMotion from 'framer-motion';
const motion = (FramerMotion as any).motion;
import './FAQModal.css';

// SVG Icons for visual cues
const TimeIcon = () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>;
const FailIcon = () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>;
const CompareIcon = () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="12" y1="3" x2="12" y2="21"></line></svg>;
const IdeaIcon = () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2.69l.34 3.03a1 1 0 00.94.81h3.03L12 12.69l-4.31 6.18a1 1 0 001.38 1.38L12 18.31l.34-3.03a1 1 0 00-.94-.81H8.37l3.63-5.18z"></path><path d="M12 2a10 10 0 10.02 20.02A10 10 0 0012 2z"></path></svg>;

const FAQ_DATA = [
    {
        question: "Why is image generation taking a long time?",
        answer: "AI image generation is a complex process that can take anywhere from a few seconds to a minute. Activating <strong>'Upscale to 4K'</strong> significantly increases this time as it involves a more intensive process to enhance details. We appreciate your patience!",
        icon: <TimeIcon />
    },
    {
        question: "Why did my image generation fail or get refused?",
        answer: "This can happen for a few reasons: 1) The service might be experiencing <strong>high traffic</strong>. 2) Your text prompt may <strong>conflict with your selected aspect ratio</strong> (e.g., asking for a 'vertical photo' with a 'Widescreen' ratio). 3) The request may have been refused by the AI's safety policy. Try adjusting your prompt or using a different image.",
        icon: <FailIcon />
    },
    {
        question: "What's the difference between 'Aspect Ratio' and 'Resize or Reframe'?",
        answer: "The initial 'Aspect Ratio' setting uses <strong>AI Outpainting</strong> to generate new, original content to fill a differently shaped canvas. The 'Resize or Reframe' tool in the result panel applies a simple, standard <strong>crop</strong> to the finished image, which does not generate any new content.",
        icon: <CompareIcon />
    },
    {
        question: "How can I get the best results from my prompts?",
        answer: "Be descriptive! Combine keywords from different categories. For example, instead of just 'on a table,' try 'on a rustic wooden table with soft, natural lighting from a window.' Use our <strong>AI Suggestions</strong> for ideas, and make sure your prompt's intent matches your selected aspect ratio.",
        icon: <IdeaIcon />
    }
];

interface FAQModalProps {
    onClose: () => void;
}

const FAQModal: FC<FAQModalProps> = ({ onClose }) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [feedback, setFeedback] = useState<Record<number, 'up' | 'down' | null>>({});

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        document.body.style.overflow = 'hidden';
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            document.body.style.overflow = '';
        };
    }, [onClose]);

    const filteredFaqs = useMemo(() => {
        const cleanSearchTerm = searchTerm.trim().toLowerCase();
        if (!cleanSearchTerm) return FAQ_DATA;
        return FAQ_DATA.filter(
            item =>
                item.question.toLowerCase().includes(cleanSearchTerm) ||
                // Strip HTML tags from answer for searching
                item.answer.toLowerCase().replace(/<[^>]*>/g, '').includes(cleanSearchTerm)
        );
    }, [searchTerm]);

    const handleFeedback = (question: string, vote: 'up' | 'down') => {
        const originalIndex = FAQ_DATA.findIndex(item => item.question === question);
        if (originalIndex === -1) return;

        setFeedback(prev => ({
            ...prev,
            [originalIndex]: prev[originalIndex] === vote ? null : vote
        }));
    };

    return (
        <motion.div
            className="modal-backdrop"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-labelledby="faq-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
        >
            <motion.div
                className="modal-content faq-modal"
                onClick={(e: React.MouseEvent) => e.stopPropagation()}
                initial={{ scale: 0.92, y: 15, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                exit={{ scale: 0.92, y: 15, opacity: 0 }}
                transition={{ type: 'spring', damping: 26, stiffness: 360 }}
            >
                <div className="faq-header">
                    <h2 id="faq-title">Frequently Asked Questions</h2>
                    <div className="faq-search-wrapper">
                        <input
                            type="search"
                            placeholder="Search questions..."
                            className="faq-search-input"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            aria-label="Search questions"
                        />
                    </div>
                </div>
                <div className="faq-body">
                    {filteredFaqs.length > 0 ? (
                        filteredFaqs.map((item) => {
                            const originalIndex = FAQ_DATA.findIndex(faq => faq.question === item.question);
                            return (
                                <details key={item.question} className="faq-item">
                                    <summary>
                                        <span className="faq-icon" aria-hidden="true">{item.icon}</span>
                                        <span className="faq-question-text">{item.question}</span>
                                    </summary>
                                    <div className="faq-answer-content">
                                        <p dangerouslySetInnerHTML={{ __html: item.answer }} />
                                        <div className="faq-feedback">
                                            <span>Was this helpful?</span>
                                            <div className="feedback-buttons">
                                                <button
                                                    className={`feedback-btn ${feedback[originalIndex] === 'up' ? 'active' : ''}`}
                                                    onClick={() => handleFeedback(item.question, 'up')}
                                                    aria-pressed={feedback[originalIndex] === 'up'}
                                                    title="Yes, this was helpful"
                                                >
                                                    👍
                                                </button>
                                                <button
                                                    className={`feedback-btn ${feedback[originalIndex] === 'down' ? 'active' : ''}`}
                                                    onClick={() => handleFeedback(item.question, 'down')}
                                                    aria-pressed={feedback[originalIndex] === 'down'}
                                                    title="No, this was not helpful"
                                                >
                                                    👎
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </details>
                            )
                        })
                    ) : (
                        <div className="faq-no-results">
                            <p>No results found for "{searchTerm}"</p>
                            <p>Try searching for a different term.</p>
                        </div>
                    )}
                </div>
                <div className="faq-footer">
                    <span>Still need help?</span>
                    <a href="#" onClick={(e) => e.preventDefault()}>Contact Support</a>
                </div>
                 <button className="modal-close-btn" onClick={onClose} aria-label="Close FAQ">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="18" y1="6" x2="6" y2="18"></line>
                        <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                </button>
            </motion.div>
        </motion.div>
    );
};

export default FAQModal;
