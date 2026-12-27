import React, { FC, useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { FEATURE_DETAILS } from '../../constants/featureDetails';
import BatchNamingStudio from '../../components/BatchNamingStudio/BatchNamingStudio';
import { ExportBatchItemInput } from '../../types/export';
import './FeatureDetailPage.css';

const SAMPLE_DEMO_ITEMS: ExportBatchItemInput[] = [
  {
    id: 'demo-1',
    sourceUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect width="200" height="200" fill="%232563eb"/><text x="100" y="105" fill="%23ffffff" font-size="20" font-family="sans-serif" text-anchor="middle">Leather Sneakers</text></svg>',
    originalName: 'IMG_4901.PNG',
    aiSuggestedName: 'Leather Sneakers',
    variables: { Category: 'Footwear', Color: 'Blue' }
  },
  {
    id: 'demo-2',
    sourceUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect width="200" height="200" fill="%2310b981"/><text x="100" y="105" fill="%23ffffff" font-size="20" font-family="sans-serif" text-anchor="middle">Ceramic Mug</text></svg>',
    originalName: 'DSC_0042.JPG',
    aiSuggestedName: 'Ceramic Coffee Mug',
    variables: { Category: 'Drinkware', Color: 'Green' }
  },
  {
    id: 'demo-3',
    sourceUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect width="200" height="200" fill="%238b5cf6"/><text x="100" y="105" fill="%23ffffff" font-size="20" font-family="sans-serif" text-anchor="middle">Smart Watch</text></svg>',
    originalName: 'P1090221.WEBP',
    aiSuggestedName: 'Minimalist Smart Watch',
    variables: { Category: 'Electronics', Color: 'Purple' }
  }
];

const FeatureDetailPage: FC = () => {
  const { featureId } = useParams<{ featureId: string }>();
  const navigate = useNavigate();
  type FeatureKey = keyof typeof FEATURE_DETAILS;

  const [demoItems, setDemoItems] = useState<ExportBatchItemInput[]>(SAMPLE_DEMO_ITEMS);

  // Scroll to top on route change (in case they click from recommendations)
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [featureId]);

  const featureKeys = Object.keys(FEATURE_DETAILS) as FeatureKey[];
  const currentFeatureId = featureId as FeatureKey | undefined;
  const currentIndex = currentFeatureId ? featureKeys.indexOf(currentFeatureId) : -1;
  const feature = currentIndex !== -1 && currentFeatureId ? FEATURE_DETAILS[currentFeatureId] : null;

  if (!feature || currentIndex === -1) {
    return (
      <div className="feature-detail-container not-found">
        <h2>Feature not found</h2>
        <p>Sorry, we could not find the feature you are looking for.</p>
        <Link to="/features" className="btn btn-primary-outline">Back to Features</Link>
      </div>
    );
  }

  // Calculate Next Feature
  const nextIndex = (currentIndex + 1) % featureKeys.length;
  const nextFeatureId = featureKeys[nextIndex]!;
  const nextFeature = FEATURE_DETAILS[nextFeatureId];

  // Calculate Previous Feature
  const prevIndex = (currentIndex - 1 + featureKeys.length) % featureKeys.length;
  const prevFeatureId = featureKeys[prevIndex]!;
  const prevFeature = FEATURE_DETAILS[prevFeatureId];

  // Calculate Recommendations (pick 3 other features)
  const recommendations: { id: FeatureKey; details: (typeof FEATURE_DETAILS)[FeatureKey] }[] = [];
  for (let i = 1; i <= 3; i++) {
    const recIndex = (currentIndex + i + 1) % featureKeys.length;
    const recId = featureKeys[recIndex]!;
    recommendations.push({ id: recId, details: FEATURE_DETAILS[recId] });
  }

  return (
    <div className="feature-detail-container">
      <button className="back-link" onClick={() => navigate('/features')}>
        &larr; Back to Features
      </button>

      <div className="feature-detail-header">
        <div className="feature-icon-large">{feature.icon}</div>
        <h1>{feature.title}</h1>
        {feature.comingSoon && <span className="badge-coming-soon">Coming Soon</span>}
      </div>

      <div className="feature-detail-content">
        <section className="detail-section">
          <h2>Overview</h2>
          <p className="lead-text">{feature.shortDescription}</p>
        </section>

        {/* Interactive Studio for AI Naming Engine feature */}
        {currentFeatureId === 'ai-naming-engine' && (
          <section className="detail-section interactive-studio-section">
            <h2>Interactive Batch Naming Workstation</h2>
            <p>Try out the Naming Engine with brand templates, casing rules, variable interpolation, and batch ZIP export:</p>
            <BatchNamingStudio
              items={demoItems}
              onUpdateItems={setDemoItems}
            />
          </section>
        )}

        <section className="detail-section">
          <h2>Perfect Use Case</h2>
          <p>{feature.useCase}</p>
        </section>

        <section className="detail-section">
          <h2>How to Use</h2>
          <div className="how-to-steps">
            {feature.howToUse.split('\n').map((step, index) => (
              <p key={index} className="step-item">{step}</p>
            ))}
          </div>
        </section>

        <section className="detail-section">
          <h2>Key Benefits</h2>
          <ul className="benefits-list">
            {feature.benefits.map((benefit, index) => (
              <li key={index}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M20 6L9 17L4 12" stroke="var(--success-color)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                {benefit}
              </li>
            ))}
          </ul>
        </section>

        <section className="detail-action">
          {!feature.comingSoon ? (
            <Link to={featureId === 'ai-naming-engine' ? '/batch' : '/main-editor'} className="btn btn-hero">
              {featureId === 'ai-naming-engine' ? 'Launch Batch Naming Studio' : `Try ${feature.title} Now`}
            </Link>
          ) : (
             <button className="btn btn-disabled" disabled>In Development</button>
          )}
        </section>

        {/* Previous and Next Feature Navigation */}
        <div className="feature-navigation-container">
          <Link to={`/features/${prevFeatureId}`} className="nav-feature-btn prev-feature-btn">
            <div className="nav-arrow">&larr;</div>
            <div className="nav-labels text-left">
              <span className="nav-subtitle">Previous</span>
              <span className="nav-title">{prevFeature.title}</span>
            </div>
          </Link>
          <Link to={`/features/${nextFeatureId}`} className="nav-feature-btn next-feature-btn">
            <div className="nav-labels text-right">
              <span className="nav-subtitle">Up Next</span>
              <span className="nav-title">{nextFeature.title}</span>
            </div>
            <div className="nav-arrow">&rarr;</div>
          </Link>
        </div>
      </div>

      {/* Recommendations Section */}
      <div className="recommendations-container">
        <h3>Explore More Features</h3>
        <div className="recommendations-grid">
          {recommendations.map((rec) => (
            <Link key={rec.id} to={`/features/${rec.id}`} className="rec-card">
              <div className="rec-icon">{rec.details.icon}</div>
              <h4>{rec.details.title}</h4>
              <p>{rec.details.shortDescription.substring(0, 80)}...</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
};

export default FeatureDetailPage;
