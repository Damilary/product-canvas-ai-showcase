import React, { FC } from 'react';
import { Link } from 'react-router-dom';
import './FeaturesPage.css';

const FeaturesPage: FC = () => {
  return (
    <div className="features-page-container">
      <section className="features-page-header">
        <h1>Unleash Your Product&apos;s Potential</h1>
        <p className="subtitle">
          Our AI-powered tools are designed to make your products shine and
          streamline your workflow.
        </p>
      </section>

      <section className="features-page-grid">
        <Link to="/features/mannequin-removal" className="feature-card-link">
          <div className="feature-card">
            <div className="feature-icon">✨</div>
            <h3>AI Mannequin Removal</h3>
            <p>
              Automatically detects and removes ghost mannequins, then
              intelligently reconstructs the product for a complete,
              professional look.
            </p>
          </div>
        </Link>

        <Link to="/features/smart-backgrounds" className="feature-card-link">
          <div className="feature-card">
            <div className="feature-icon">🎨</div>
            <h3>Smart Backgrounds</h3>
            <p>
              Generate clean, context-aware backgrounds that complement your
              product, or get a perfect transparent PNG for ultimate
              flexibility.
            </p>
          </div>
        </Link>

        <Link to="/features/instant-resizing" className="feature-card-link">
          <div className="feature-card">
            <div className="feature-icon">📐</div>
            <h3>Instant Resizing & Outpainting</h3>
            <p>
              Resize your product images to any aspect ratio. Our AI outpainting
              fills the new space seamlessly, creating a perfect shot every
              time.
            </p>
          </div>
        </Link>

        <Link to="/features/batch-processing" className="feature-card-link">
          <div className="feature-card">
            <div className="feature-icon">⚡</div>
            <h3>Batch Processing Pipeline</h3>
            <p>
              Process multiple images concurrently. Apply smart cropping and background replacements in bulk, and download everything as a single zip archive.
            </p>
          </div>
        </Link>

        <Link to="/features/interactive-masking" className="feature-card-link">
          <div className="feature-card">
            <div className="feature-icon">🖌️</div>
            <h3>Interactive Masking</h3>
            <p>
              Gain precise control over what parts of your image to edit and what parts to preserve using our intuitive drawing capabilities.
            </p>
          </div>
        </Link>

        <Link to="/features/custom-watermarks" className="feature-card-link">
          <div className="feature-card">
            <div className="feature-icon">©️</div>
            <h3>Custom Watermarks</h3>
            <p>
              Protect and brand your intellectual property with customizable text or image watermarks overlayed dynamically onto your content.
            </p>
          </div>
        </Link>

        <Link to="/features/one-click-presets" className="feature-card-link">
          <div className="feature-card">
            <div className="feature-icon">🧵</div>
            <h3>One-Click Professional Presets</h3>
            <p>
              Choose from our library of 30+ highly-refined e-commerce presets, ranging from Warm Luxury Jewelry stone settings to traditional Nigerian Aso-Oke clothing weaves.
            </p>
          </div>
        </Link>

        <Link to="/features/pixel-perfect-precision" className="feature-card-link">
          <div className="feature-card">
            <div className="feature-icon">🎨</div>
            <h3>Pixel-Perfect Canvas Mathematics</h3>
            <p>
              Experience absolute positioning and exact geometric coordinate scaling mapping DOM Stage viewport pixels directly to raw image natural source pixels.
            </p>
          </div>
        </Link>

        <Link to="/features/crash-free-memory" className="feature-card-link">
          <div className="feature-card">
            <div className="feature-icon">🔄</div>
            <h3>Crash-Free, Instant Undo Memory</h3>
            <p>
              Enjoy a crash-free edit canvas with local state history management and memory-safe IndexedDB background caching.
            </p>
          </div>
        </Link>


        {/* Requested Feature / Coming Soon */}
        <Link to="/features/ai-naming-engine" className="feature-card-link">
          <div className="feature-card upcoming-feature">
            <div className="feature-badge">Coming Soon</div>
            <div className="feature-icon">🏷️</div>
            <h3>AI Product Naming Engine</h3>
            <p>
              Auto-generate SEO-optimized filenames analyzing your product images. Apply custom brand templates, custom text spacing, and batch rename your entire gallery!
            </p>
          </div>
        </Link>

        <Link to="/features/ai-color-swap" className="feature-card-link">
          <div className="feature-card upcoming-feature">
             <div className="feature-badge">Coming Soon</div>
             <div className="feature-icon">🌈</div>
             <h3>AI Color Swap</h3>
             <p>
               Instantly generate new colorways for your products without a new photoshoot. Perfect for expanding your catalogs.
             </p>
          </div>
        </Link>

        <Link to="/features/developer-api" className="feature-card-link">
          <div className="feature-card upcoming-feature">
             <div className="feature-badge">Coming Soon</div>
             <div className="feature-icon">💻</div>
             <h3>Developer API & Webhooks</h3>
             <p>
               Integrate our core AI capabilities directly into your own CMS, PIM, or e-commerce platform. Fully automated workflows.
             </p>
          </div>
        </Link>

        <Link to="/features/blog-updates" className="feature-card-link">
          <div className="feature-card upcoming-feature">
             <div className="feature-badge">Coming Soon</div>
             <div className="feature-icon">📰</div>
             <h3>Changelog & Blog</h3>
             <p>
               Stay updated with our latest AI model upgrades, new features, and prompts of the week pulled right from our docs.
             </p>
          </div>
        </Link>
      </section>
    </div>
  );
};

export default FeaturesPage;
