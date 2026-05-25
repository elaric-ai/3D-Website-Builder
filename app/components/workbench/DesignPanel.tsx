import { memo, useState, useCallback, useRef, useEffect } from 'react';
import { workbenchStore } from '~/lib/stores/workbench-factory';
import { tailwindGenerator, type StyleChanges } from '~/lib/design-mode/tailwind-generator';
import { inlineStyleGenerator } from '~/lib/design-mode/inline-style-generator';
import { TailwindDetector } from '~/lib/design-mode/tailwind-detector';
import { CodeUpdater } from '~/lib/design-mode/code-updater';
import { filesStore } from '~/lib/stores/files';
import { getPresetsForElement, type StylePreset } from '~/lib/design-mode/style-presets';

interface ElementStyles {
  className: string;
  inlineStyle: Record<string, any>;
  spacing: {
    marginTop: string;
    marginRight: string;
    marginBottom: string;
    marginLeft: string;
    paddingTop: string;
    paddingRight: string;
    paddingBottom: string;
    paddingLeft: string;
  };
  typography: {
    fontSize: string;
    fontWeight: string;
    fontFamily: string;
    lineHeight: string;
    textAlign: string;
    color: string;
    letterSpacing: string;
    textTransform: string;
  };
  layout: {
    display: string;
    width: string;
    height: string;
    flexDirection: string;
    justifyContent: string;
    alignItems: string;
    gap: string;
    position: string;
  };
  appearance: {
    backgroundColor: string;
    borderWidth: string;
    borderStyle: string;
    borderColor: string;
    borderRadius: string;
    opacity: string;
    boxShadow: string;
  };
}

interface SelectedElement {
  componentName: string;
  elementType: string;
  file?: string;
  line?: number;
  styles: ElementStyles;
}

interface DesignPanelProps {
  selectedElement: SelectedElement | null;
  onClose: () => void;
}

export const DesignPanel = memo(({ selectedElement, onClose }: DesignPanelProps) => {
  const [pendingChanges, setPendingChanges] = useState<Record<string, string>>({});
  const [isModified, setIsModified] = useState(false);
  const [generatedClasses, setGeneratedClasses] = useState<string[]>([]);
  const [generatedStyles, setGeneratedStyles] = useState<Record<string, string>>({});
  const [showClasses, setShowClasses] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [applyStatus, setApplyStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [useTailwind, setUseTailwind] = useState(false);
  const [availablePresets, setAvailablePresets] = useState<StylePreset[]>([]);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const codeUpdater = useRef(new CodeUpdater(webcontainer));
  const tailwindDetector = useRef(new TailwindDetector(webcontainer));

  // Detect Tailwind on mount
  useEffect(() => {
    tailwindDetector.current.isTailwindAvailable().then(available => {
      setUseTailwind(available);
      console.log('[DesignPanel] Tailwind mode:', available ? 'ON' : 'OFF (using inline styles)');
    });
  }, []);

  // Load presets for selected element type
  useEffect(() => {
    if (selectedElement) {
      const presets = getPresetsForElement(selectedElement.elementType);
      setAvailablePresets(presets);
      console.log('[DesignPanel] Loaded', presets.length, 'presets for', selectedElement.elementType);
    }
  }, [selectedElement]);

  // Get iframe reference from workbench
  const getIframe = useCallback(() => {
    const iframes = document.querySelectorAll('iframe');
    return Array.from(iframes).find(iframe => 
      iframe.src.includes('localhost') || iframe.src.includes('webcontainer')
    );
  }, []);

  const handleStyleChange = useCallback((property: string, value: string) => {
    setPendingChanges(prev => ({
      ...prev,
      [property]: value
    }));
    setIsModified(true);

    // Send real-time update to preview
    const iframe = getIframe();
    if (iframe?.contentWindow) {
      iframe.contentWindow.postMessage({
        type: 'UPDATE_ELEMENT_STYLE',
        payload: { property, value }
      }, '*');
      console.log('[DesignPanel] Style update sent:', property, value);
    }
  }, [getIframe]);

  const handleApply = useCallback(() => {
    console.log('[DesignPanel] Apply changes:', pendingChanges);
    
    if (useTailwind) {
      // Generate Tailwind classes
      const classes = tailwindGenerator.generateClasses(pendingChanges as StyleChanges);
      setGeneratedClasses(classes);
      setGeneratedStyles({});
      console.log('[DesignPanel] Generated Tailwind classes:', classes);
    } else {
      // Generate inline styles
      const styles = inlineStyleGenerator.generateStyles(pendingChanges as StyleChanges);
      setGeneratedStyles(styles);
      setGeneratedClasses([]);
      console.log('[DesignPanel] Generated inline styles:', styles);
    }
    
    setShowClasses(true);
  }, [pendingChanges, useTailwind]);

  const handleCopyClasses = useCallback(() => {
    const copyText = useTailwind 
      ? generatedClasses.join(' ')
      : `style={{${inlineStyleGenerator.stylesToString(generatedStyles)}}}`;
      
    navigator.clipboard.writeText(copyText);
    console.log('[DesignPanel] Copied to clipboard:', copyText);
    
    alert(useTailwind ? 'Tailwind classes copied to clipboard!' : 'Inline styles copied to clipboard!');
  }, [generatedClasses, generatedStyles, useTailwind]);

  const handleApplyToCode = useCallback(async () => {
    // Validation
    if (!selectedElement?.file || !selectedElement?.line) {
      setApplyStatus('error');
      alert('Cannot apply: missing file or line information. Please select an element again.');
      return;
    }

    if (useTailwind && generatedClasses.length === 0) {
      setApplyStatus('error');
      alert('No Tailwind classes generated. Please modify some styles first.');
      return;
    }

    if (!useTailwind && Object.keys(generatedStyles).length === 0) {
      setApplyStatus('error');
      alert('No inline styles generated. Please modify some styles first.');
      return;
    }

    setIsApplying(true);
    setApplyStatus('idle');

    try {
      console.log('[DesignPanel] Applying to code:', {
        file: selectedElement.file,
        line: selectedElement.line,
        useTailwind,
        classes: generatedClasses,
        styles: generatedStyles
      });

      const result = await codeUpdater.current.updateElementClasses({
        file: selectedElement.file,
        line: selectedElement.line,
        newClasses: useTailwind ? generatedClasses : undefined,
        newStyles: useTailwind ? undefined : generatedStyles,
        mergeWithExisting: true, // MERGE with existing classes/styles
        existingClassName: selectedElement.styles.className, // Pass existing className as hint
        elementType: selectedElement.elementType, // Pass element type (button, div, etc.)
        useTailwind
      });

      if (result.success) {
        console.log('[DesignPanel] Code updated successfully');
        setApplyStatus('success');
        
        // Clear pending changes after successful apply
        setTimeout(() => {
          setPendingChanges({});
          setIsModified(false);
          setGeneratedClasses([]);
          setGeneratedStyles({});
          setShowClasses(false);
          setApplyStatus('idle');
        }, 2000);
      } else {
        console.error('[DesignPanel] Code update failed:', result.error);
        setApplyStatus('error');
        
        // Provide helpful error message
        const errorMsg = result.error || result.message || 'Unknown error';
        alert(`Failed to update code: ${errorMsg}\n\nTip: Try copying the classes manually and pasting them into your code.`);
      }
    } catch (error: any) {
      console.error('[DesignPanel] Error applying to code:', error);
      setApplyStatus('error');
      
      // Provide helpful error message based on error type
      let errorMsg = 'An unexpected error occurred while updating the code.';
      if (error.message) {
        errorMsg += `\n\nDetails: ${error.message}`;
      }
      errorMsg += '\n\nTip: Try copying the classes manually and pasting them into your code.';
      
      alert(errorMsg);
    } finally {
      setIsApplying(false);
    }
  }, [selectedElement, generatedClasses, generatedStyles, useTailwind]);

  const handleCloseClassesPreview = useCallback(() => {
    setShowClasses(false);
    setPendingChanges({});
    setIsModified(false);
    setGeneratedClasses([]);
    setGeneratedStyles({});
  }, []);

  const handleCancel = useCallback(() => {
    // Revert preview styles
    const iframe = getIframe();
    if (iframe?.contentWindow) {
      iframe.contentWindow.postMessage({
        type: 'REVERT_ELEMENT_STYLES'
      }, '*');
      console.log('[DesignPanel] Styles reverted');
    }

    setPendingChanges({});
    setIsModified(false);
  }, [getIframe]);

  const handleApplyPreset = useCallback(async (preset: StylePreset) => {
    if (!selectedElement?.file || !selectedElement?.line) {
      alert('Cannot apply preset: missing file or line information');
      return;
    }

    if (!useTailwind) {
      alert('Presets require Tailwind CSS. Please install Tailwind in your project.');
      return;
    }

    setIsApplying(true);
    setApplyStatus('idle');

    try {
      console.log('[DesignPanel] Applying preset:', preset.name);

      const classes = preset.classes.split(' ');
      
      const result = await codeUpdater.current.updateElementClasses({
        file: selectedElement.file,
        line: selectedElement.line,
        newClasses: classes,
        mergeWithExisting: false, // Replace all classes with preset
        existingClassName: selectedElement.styles.className,
        elementType: selectedElement.elementType,
        useTailwind: true
      });

      if (result.success) {
        console.log('[DesignPanel] Preset applied successfully');
        alert(`✓ Applied "${preset.name}" preset!`);
        
        // Clear any pending changes
        setPendingChanges({});
        setIsModified(false);
      } else {
        console.error('[DesignPanel] Preset application failed:', result.error);
        alert(`Failed to apply preset: ${result.error || result.message}`);
      }
    } catch (error: any) {
      console.error('[DesignPanel] Error applying preset:', error);
      alert(`Error applying preset: ${error.message || 'Unknown error'}`);
    } finally {
      setIsApplying(false);
      setApplyStatus('idle');
    }
  }, [selectedElement, useTailwind]);

  // Keyboard shortcuts - MUST be after all handler definitions
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Escape - Close panel or cancel changes
      if (e.key === 'Escape') {
        if (showClasses) {
          handleCloseClassesPreview();
        } else if (isModified) {
          handleCancel();
        } else {
          onClose();
        }
        e.preventDefault();
      }
      
      // Enter - Apply changes (when modified and not already showing classes)
      if (e.key === 'Enter' && isModified && !showClasses && !isApplying) {
        handleApply();
        e.preventDefault();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showClasses, isModified, isApplying, handleApply, handleCancel, handleCloseClassesPreview, onClose]);

  if (!selectedElement) {
    return (
      <div className="w-80 bg-bolt-elements-background-depth-2 border-l border-bolt-elements-borderColor p-4">
        <div className="text-bolt-elements-textSecondary text-sm">
          Click an element in design mode to edit its styles
        </div>
      </div>
    );
  }

  const { componentName, elementType, file, line, styles } = selectedElement;

  // Get current value (pending change or original)
  const getValue = (key: string, original: string) => {
    return pendingChanges[key] ?? original;
  };

  return (
    <div className="w-80 bg-bolt-elements-background-depth-2 border-l border-bolt-elements-borderColor flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-bolt-elements-borderColor">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-lg font-semibold text-bolt-elements-textPrimary">
            Design Panel
          </h3>
          <button
            onClick={onClose}
            className="bg-transparent text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary hover:bg-bolt-elements-background-depth-3 transition-colors rounded p-1"
            title="Close"
          >
            ✕
          </button>
        </div>
        <div className="text-sm">
          <div className="text-bolt-elements-textPrimary font-medium">
            {componentName}
          </div>
          <div className="text-bolt-elements-textSecondary">
            &lt;{elementType}&gt;
          </div>
          {file && (
            <div className="text-xs text-bolt-elements-textTertiary mt-1">
              {file.split('/').pop()}:{line}
            </div>
          )}
        </div>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Style Presets */}
        {availablePresets.length > 0 && useTailwind && (
          <StyleSection title="Quick Presets">
            <div className="space-y-2">
              {availablePresets.map((preset) => (
                <button
                  key={preset.name}
                  onClick={() => handleApplyPreset(preset)}
                  disabled={isApplying}
                  className="w-full text-left px-3 py-2 bg-bolt-elements-background-depth-3 hover:bg-bolt-elements-background-depth-1 rounded text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  title={preset.description}
                >
                  <div className="font-medium text-bolt-elements-textPrimary">{preset.name}</div>
                  <div className="text-bolt-elements-textTertiary text-[10px] mt-0.5">{preset.description}</div>
                </button>
              ))}
            </div>
          </StyleSection>
        )}

        {/* Classes */}
        {styles.className && (
          <StyleSection title="Classes">
            <div className="text-xs font-mono bg-bolt-elements-background-depth-3 text-bolt-elements-textSecondary p-2 rounded">
              {styles.className}
            </div>
          </StyleSection>
        )}

        {/* Spacing */}
        <StyleSection title="Spacing">
          <div className="space-y-2">
            <EditableProperty 
              label="Margin Top" 
              value={getValue('marginTop', styles.spacing.marginTop)}
              onChange={(v) => handleStyleChange('marginTop', v)}
            />
            <EditableProperty 
              label="Margin Right" 
              value={getValue('marginRight', styles.spacing.marginRight)}
              onChange={(v) => handleStyleChange('marginRight', v)}
            />
            <EditableProperty 
              label="Margin Bottom" 
              value={getValue('marginBottom', styles.spacing.marginBottom)}
              onChange={(v) => handleStyleChange('marginBottom', v)}
            />
            <EditableProperty 
              label="Margin Left" 
              value={getValue('marginLeft', styles.spacing.marginLeft)}
              onChange={(v) => handleStyleChange('marginLeft', v)}
            />
            <EditableProperty 
              label="Padding Top" 
              value={getValue('paddingTop', styles.spacing.paddingTop)}
              onChange={(v) => handleStyleChange('paddingTop', v)}
            />
            <EditableProperty 
              label="Padding Right" 
              value={getValue('paddingRight', styles.spacing.paddingRight)}
              onChange={(v) => handleStyleChange('paddingRight', v)}
            />
            <EditableProperty 
              label="Padding Bottom" 
              value={getValue('paddingBottom', styles.spacing.paddingBottom)}
              onChange={(v) => handleStyleChange('paddingBottom', v)}
            />
            <EditableProperty 
              label="Padding Left" 
              value={getValue('paddingLeft', styles.spacing.paddingLeft)}
              onChange={(v) => handleStyleChange('paddingLeft', v)}
            />
          </div>
        </StyleSection>

        {/* Typography */}
        <StyleSection title="Typography">
          <div className="space-y-2">
            <EditableProperty 
              label="Font Size" 
              value={getValue('fontSize', styles.typography.fontSize)}
              onChange={(v) => handleStyleChange('fontSize', v)}
            />
            <EditableProperty 
              label="Font Weight" 
              value={getValue('fontWeight', styles.typography.fontWeight)}
              onChange={(v) => handleStyleChange('fontWeight', v)}
              type="select"
              options={['100', '200', '300', '400', '500', '600', '700', '800', '900', 'normal', 'bold']}
            />
            <EditableProperty 
              label="Line Height" 
              value={getValue('lineHeight', styles.typography.lineHeight)}
              onChange={(v) => handleStyleChange('lineHeight', v)}
            />
            <EditableProperty 
              label="Text Align" 
              value={getValue('textAlign', styles.typography.textAlign)}
              onChange={(v) => handleStyleChange('textAlign', v)}
              type="select"
              options={['left', 'center', 'right', 'justify']}
            />
            <ColorProperty 
              label="Color" 
              value={getValue('color', styles.typography.color)}
              onChange={(v) => handleStyleChange('color', v)}
            />
            <EditableProperty 
              label="Letter Spacing" 
              value={getValue('letterSpacing', styles.typography.letterSpacing)}
              onChange={(v) => handleStyleChange('letterSpacing', v)}
            />
          </div>
        </StyleSection>

        {/* Layout */}
        <StyleSection title="Layout">
          <div className="space-y-2">
            <EditableProperty 
              label="Display" 
              value={getValue('display', styles.layout.display)}
              onChange={(v) => handleStyleChange('display', v)}
              type="select"
              options={['block', 'inline', 'inline-block', 'flex', 'grid', 'none']}
            />
            <EditableProperty 
              label="Width" 
              value={getValue('width', styles.layout.width)}
              onChange={(v) => handleStyleChange('width', v)}
            />
            <EditableProperty 
              label="Height" 
              value={getValue('height', styles.layout.height)}
              onChange={(v) => handleStyleChange('height', v)}
            />
            {styles.layout.display === 'flex' && (
              <>
                <EditableProperty 
                  label="Flex Direction" 
                  value={getValue('flexDirection', styles.layout.flexDirection)}
                  onChange={(v) => handleStyleChange('flexDirection', v)}
                  type="select"
                  options={['row', 'row-reverse', 'column', 'column-reverse']}
                />
                <EditableProperty 
                  label="Justify Content" 
                  value={getValue('justifyContent', styles.layout.justifyContent)}
                  onChange={(v) => handleStyleChange('justifyContent', v)}
                  type="select"
                  options={['flex-start', 'flex-end', 'center', 'space-between', 'space-around', 'space-evenly']}
                />
                <EditableProperty 
                  label="Align Items" 
                  value={getValue('alignItems', styles.layout.alignItems)}
                  onChange={(v) => handleStyleChange('alignItems', v)}
                  type="select"
                  options={['flex-start', 'flex-end', 'center', 'baseline', 'stretch']}
                />
                <EditableProperty 
                  label="Gap" 
                  value={getValue('gap', styles.layout.gap)}
                  onChange={(v) => handleStyleChange('gap', v)}
                />
              </>
            )}
          </div>
        </StyleSection>

        {/* Appearance */}
        <StyleSection title="Appearance">
          <div className="space-y-2">
            <ColorProperty 
              label="Background" 
              value={getValue('backgroundColor', styles.appearance.backgroundColor)}
              onChange={(v) => handleStyleChange('backgroundColor', v)}
            />
            <EditableProperty 
              label="Border Width" 
              value={getValue('borderWidth', styles.appearance.borderWidth)}
              onChange={(v) => handleStyleChange('borderWidth', v)}
            />
            <EditableProperty 
              label="Border Radius" 
              value={getValue('borderRadius', styles.appearance.borderRadius)}
              onChange={(v) => handleStyleChange('borderRadius', v)}
            />
            <ColorProperty 
              label="Border Color" 
              value={getValue('borderColor', styles.appearance.borderColor)}
              onChange={(v) => handleStyleChange('borderColor', v)}
            />
            <EditableProperty 
              label="Opacity" 
              value={getValue('opacity', styles.appearance.opacity)}
              onChange={(v) => handleStyleChange('opacity', v)}
              type="number"
              min="0"
              max="1"
              step="0.1"
            />
          </div>
        </StyleSection>
      </div>

      {/* Action buttons */}
      {isModified && !showClasses && (
        <div className="p-4 border-t border-bolt-elements-borderColor space-y-2">
          <div className="flex gap-2">
            <button
              onClick={handleCancel}
              className="flex-1 px-4 py-2 text-sm bg-bolt-elements-background-depth-3 text-bolt-elements-textSecondary rounded hover:bg-bolt-elements-background-depth-1"
            >
              Cancel
            </button>
            <button
              onClick={handleApply}
              className="flex-1 px-4 py-2 text-sm bg-blue-500 text-white rounded hover:bg-blue-600"
            >
              Generate Classes
            </button>
          </div>
          <div className="text-xs text-bolt-elements-textTertiary text-center">
            Press <kbd className="px-1 py-0.5 bg-bolt-elements-background-depth-3 rounded">Enter</kbd> to generate or <kbd className="px-1 py-0.5 bg-bolt-elements-background-depth-3 rounded">Esc</kbd> to cancel
          </div>
        </div>
      )}

      {/* Generated Classes Preview */}
      {showClasses && (generatedClasses.length > 0 || Object.keys(generatedStyles).length > 0) && (
        <div className="p-4 border-t border-bolt-elements-borderColor space-y-3">
          <div>
            <h4 className="text-sm font-semibold text-bolt-elements-textPrimary mb-2">
              {useTailwind ? 'Generated Tailwind Classes' : 'Generated Inline Styles'}
            </h4>
            <div className="bg-bolt-elements-background-depth-3 p-3 rounded text-xs font-mono text-bolt-elements-textSecondary break-all">
              {useTailwind 
                ? generatedClasses.join(' ')
                : `style={{${inlineStyleGenerator.stylesToString(generatedStyles)}}}`
              }
            </div>
          </div>
          
          {applyStatus === 'success' && (
            <div className="bg-green-500/10 border border-green-500/30 rounded p-2 text-xs text-green-400">
              ✓ Code updated successfully! Changes will appear after hot reload.
            </div>
          )}
          
          {applyStatus === 'error' && (
            <div className="bg-red-500/10 border border-red-500/30 rounded p-2 text-xs text-red-400">
              ✗ Failed to update code. Please try copying classes manually.
            </div>
          )}
          
          <div className="flex gap-2">
            <button
              onClick={handleApplyToCode}
              disabled={isApplying || applyStatus === 'success'}
              className="flex-1 px-4 py-2 text-sm bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isApplying ? (
                <>
                  <span className="animate-spin">⏳</span>
                  Applying...
                </>
              ) : applyStatus === 'success' ? (
                <>
                  <span>✓</span>
                  Applied
                </>
              ) : (
                <>
                  <span>🔧</span>
                  Apply to Code
                </>
              )}
            </button>
            <button
              onClick={handleCopyClasses}
              className="flex-1 px-4 py-2 text-sm bg-green-500 text-white rounded hover:bg-green-600 flex items-center justify-center gap-2"
            >
              <span>📋</span>
              {useTailwind ? 'Copy Classes' : 'Copy Styles'}
            </button>
          </div>
          
          <button
            onClick={handleCloseClassesPreview}
            className="w-full px-4 py-2 text-sm bg-bolt-elements-background-depth-3 text-bolt-elements-textSecondary rounded hover:bg-bolt-elements-background-depth-1"
          >
            Done
          </button>
          
          <div className="text-xs text-bolt-elements-textTertiary">
            💡 Tip: "Apply to Code" updates the file automatically, or copy and paste manually.
            {!useTailwind && ' (Using inline styles - Tailwind not detected)'}
          </div>
        </div>
      )}
    </div>
  );
});

// Helper components
const StyleSection = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div>
    <h4 className="text-sm font-semibold text-bolt-elements-textPrimary mb-2">{title}</h4>
    {children}
  </div>
);

interface EditablePropertyProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: 'text' | 'number' | 'select';
  options?: string[];
  min?: string;
  max?: string;
  step?: string;
}

const EditableProperty = ({ 
  label, 
  value, 
  onChange,
  type = 'text',
  options,
  min,
  max,
  step
}: EditablePropertyProps) => (
  <div className="text-xs">
    <div className="text-bolt-elements-textSecondary mb-1">{label}</div>
    {type === 'select' && options ? (
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-2 py-1 text-xs bg-bolt-elements-background-depth-3 text-bolt-elements-textPrimary border border-bolt-elements-borderColor rounded focus:outline-none focus:border-blue-500"
      >
        {options.map(opt => (
          <option key={opt} value={opt}>{opt}</option>
        ))}
      </select>
    ) : (
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        min={min}
        max={max}
        step={step}
        className="w-full px-2 py-1 text-xs font-mono bg-bolt-elements-background-depth-3 text-bolt-elements-textPrimary border border-bolt-elements-borderColor rounded focus:outline-none focus:border-blue-500"
      />
    )}
  </div>
);

interface ColorPropertyProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

const ColorProperty = ({ label, value, onChange }: ColorPropertyProps) => {
  // Convert rgb/rgba to hex for color input
  const rgbToHex = (rgb: string): string => {
    if (rgb.startsWith('#')) return rgb;
    
    const match = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (!match) return '#000000';
    
    const r = parseInt(match[1]);
    const g = parseInt(match[2]);
    const b = parseInt(match[3]);
    
    return '#' + [r, g, b].map(x => {
      const hex = x.toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    }).join('');
  };

  const hexValue = rgbToHex(value);

  return (
    <div className="text-xs">
      <div className="text-bolt-elements-textSecondary mb-1">{label}</div>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={hexValue}
          onChange={(e) => onChange(e.target.value)}
          className="w-10 h-8 rounded border border-bolt-elements-borderColor cursor-pointer"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="flex-1 px-2 py-1 text-xs font-mono bg-bolt-elements-background-depth-3 text-bolt-elements-textPrimary border border-bolt-elements-borderColor rounded focus:outline-none focus:border-blue-500"
        />
      </div>
    </div>
  );
};
