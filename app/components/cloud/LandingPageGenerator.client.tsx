/**
 * Landing Page Generator Component
 * Generates cinematic scroll-driven landing pages from video frames
 */
import { useState } from 'react';
import { toast } from 'react-toastify';

interface LandingPageGeneratorProps {
  frameCount?: number;
  framePath?: string;
  projectId?: string;
}

export function LandingPageGenerator({ 
  frameCount = 120, 
  framePath = '/public/sequence',
  projectId 
}: LandingPageGeneratorProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [theme, setTheme] = useState('dark / minimal / futuristic');
  const [themeKeywords, setThemeKeywords] = useState('cinematic,dark,moody');
  const [description, setDescription] = useState('');
  const [generatedHtml, setGeneratedHtml] = useState('');
  const [showPreview, setShowPreview] = useState(false);

  const generateLandingPage = async () => {
    if (!projectName.trim()) {
      toast.error('Please enter a project name');
      return;
    }

    setIsGenerating(true);
    setGeneratedHtml('');

    try {
      const response = await fetch('/api/videos/generate-landing-page', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          projectName,
          theme,
          themeKeywords,
          framePath,
          frameCount,
          projectId,
          description,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to generate landing page');
      }

      // Read the streaming response
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let htmlContent = '';

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value);
          const lines = chunk.split('\n');

          for (const line of lines) {
            if (line.startsWith('0:')) {
              // Extract the content from the AI SDK stream format
              try {
                const content = JSON.parse(line.slice(2));
                htmlContent += content;
              } catch (e) {
                // Ignore parse errors
              }
            }
          }
        }
      }

      setGeneratedHtml(htmlContent);
      toast.success('Landing page generated successfully!');
    } catch (error: any) {
      console.error('[LANDING-PAGE] Error:', error);
      toast.error(error.message || 'Failed to generate landing page');
    } finally {
      setIsGenerating(false);
    }
  };

  const downloadHtml = () => {
    if (!generatedHtml) return;

    const blob = new Blob([generatedHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectName.toLowerCase().replace(/\s+/g, '-')}-landing-page.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('HTML file downloaded!');
  };

  const copyToClipboard = () => {
    if (!generatedHtml) return;

    navigator.clipboard.writeText(generatedHtml);
    toast.success('HTML copied to clipboard!');
  };

  return (
    <div className="space-y-6 p-6 bg-gray-900 rounded-lg">
      <div>
        <h2 className="text-2xl font-bold text-white mb-2">
          🎬 Cinematic Landing Page Generator
        </h2>
        <p className="text-gray-400 text-sm">
          Generate a scroll-driven landing page with frame sequence animation
        </p>
      </div>

      {/* Configuration Form */}
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-2">
            Project Name *
          </label>
          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="e.g., Cosmic Journey"
            className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-300 mb-2">
            Theme / Mood
          </label>
          <input
            type="text"
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
            placeholder="e.g., dark / minimal / futuristic"
            className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-300 mb-2">
            Theme Keywords (for Unsplash images)
          </label>
          <input
            type="text"
            value={themeKeywords}
            onChange={(e) => setThemeKeywords(e.target.value)}
            placeholder="e.g., cinematic,dark,moody"
            className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <p className="text-xs text-gray-500 mt-1">
            Comma-separated keywords for Unsplash image search
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-300 mb-2">
            Description (optional)
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief description of your project..."
            rows={3}
            className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Frame Count
            </label>
            <input
              type="number"
              value={frameCount}
              disabled
              className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-gray-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Frame Path
            </label>
            <input
              type="text"
              value={framePath}
              disabled
              className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-gray-500"
            />
          </div>
        </div>
      </div>

      {/* Generate Button */}
      <button
        onClick={generateLandingPage}
        disabled={isGenerating || !projectName.trim()}
        className="w-full px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold rounded-lg hover:from-blue-700 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
      >
        {isGenerating ? (
          <span className="flex items-center justify-center">
            <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            Generating Landing Page...
          </span>
        ) : (
          '✨ Generate Landing Page'
        )}
      </button>

      {/* Generated HTML Actions */}
      {generatedHtml && (
        <div className="space-y-4 p-4 bg-gray-800 rounded-lg border border-gray-700">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-white">
              ✅ Landing Page Generated
            </h3>
            <div className="flex gap-2">
              <button
                onClick={() => setShowPreview(!showPreview)}
                className="px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600 transition-colors text-sm"
              >
                {showPreview ? '👁️ Hide Code' : '👁️ View Code'}
              </button>
              <button
                onClick={copyToClipboard}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm"
              >
                📋 Copy
              </button>
              <button
                onClick={downloadHtml}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm"
              >
                ⬇️ Download
              </button>
            </div>
          </div>

          {showPreview && (
            <div className="mt-4">
              <pre className="bg-gray-900 p-4 rounded-lg overflow-x-auto text-xs text-gray-300 max-h-96 overflow-y-auto">
                <code>{generatedHtml}</code>
              </pre>
            </div>
          )}

          <div className="text-sm text-gray-400">
            <p>📄 File size: {(new Blob([generatedHtml]).size / 1024).toFixed(2)} KB</p>
            <p>📝 Lines: {generatedHtml.split('\n').length}</p>
          </div>
        </div>
      )}

      {/* Instructions */}
      <div className="p-4 bg-blue-900/20 border border-blue-700/50 rounded-lg">
        <h4 className="text-sm font-semibold text-blue-300 mb-2">
          📖 How it works:
        </h4>
        <ul className="text-xs text-blue-200 space-y-1 list-disc list-inside">
          <li>Hero section uses your extracted video frames for scroll animation</li>
          <li>Frames cover full viewport with smooth 3D scroll effect</li>
          <li>Other sections use Unsplash API for contextual imagery</li>
          <li>Single HTML file with inline CSS and JavaScript</li>
          <li>Fully responsive and production-ready</li>
          <li>No external dependencies (except Unsplash)</li>
        </ul>
      </div>
    </div>
  );
}
