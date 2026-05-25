import { useStore } from '@nanostores/react';
import { memo, useCallback, useRef, useState, useEffect } from 'react';
import { IconButton } from '~/components/ui/IconButton';
import { workbenchStore } from '~/lib/stores/workbench-factory';
import { PortDropdown } from './PortDropdown';
import { DeployButton } from './DeployButton.client';

export const PreviewControls = memo(() => {
  const [isPortDropdownOpen, setIsPortDropdownOpen] = useState(false);
  const inspectMode = useStore(workbenchStore.inspectMode);
  const designMode = useStore(workbenchStore.designMode);
  const inputRef = useRef<HTMLInputElement>(null);
  const previews = useStore(workbenchStore.previews);
  const [activePreviewIndex, setActivePreviewIndex] = useState(0);
  const activePreview = previews[activePreviewIndex];
  const [url, setUrl] = useState(activePreview?.baseUrl || '');
  const [iframeUrl, setIframeUrl] = useState<string | undefined>(activePreview?.baseUrl);

  // Update URL when active preview changes
  useEffect(() => {
    if (activePreview?.baseUrl) {
      setUrl(activePreview.baseUrl);
      setIframeUrl(activePreview.baseUrl);
    }
  }, [activePreview?.baseUrl]);

  const validateUrl = useCallback(
    (value: string) => {
      if (!activePreview) {
        return false;
      }

      const { baseUrl } = activePreview;

      if (value === baseUrl) {
        return true;
      } else if (value.startsWith(baseUrl)) {
        return ['/', '?', '#'].includes(value.charAt(baseUrl.length));
      }

      return false;
    },
    [activePreview],
  );

  const reloadPreview = () => {
    // Find the iframe and reload it
    const iframe = document.querySelector('iframe') as HTMLIFrameElement;
    if (iframe) {
      iframe.src = iframe.src;
    }
  };

  const toggleInspectMode = useCallback(() => {
    const newMode = !inspectMode;
    workbenchStore.setInspectMode(newMode);
    
    // Disable design mode if enabling inspect mode
    if (newMode && designMode) {
      workbenchStore.setDesignMode(false);
      workbenchStore.setSelectedElement(null);
      workbenchStore.setShowDesignPanel(false);
      
      // Send message to iframe to turn OFF design mode
      const iframe = document.querySelector('iframe') as HTMLIFrameElement;
      if (iframe?.contentWindow) {
        try {
          iframe.contentWindow.postMessage({
            type: 'TOGGLE_DESIGN_MODE',
            enabled: false
          }, '*');
        } catch (error) {
          console.error('[PreviewControls] Failed to turn off design mode:', error);
        }
      }
    }
    
    // Send message to iframe to toggle inspect mode
    const iframe = document.querySelector('iframe') as HTMLIFrameElement;
    if (iframe?.contentWindow) {
      try {
        iframe.contentWindow.postMessage({
          type: 'TOGGLE_INSPECT_MODE',
          enabled: newMode
        }, '*');
      } catch (error) {
        console.error('[PreviewControls] Failed to send inspect mode message:', error);
      }
    }
  }, [inspectMode, designMode]);

  const toggleDesignMode = useCallback(() => {
    const newMode = !designMode;
    workbenchStore.setDesignMode(newMode);
    
    // Clear selected element when turning off design mode
    if (!newMode) {
      workbenchStore.setSelectedElement(null);
      workbenchStore.setShowDesignPanel(false);
    }
    
    // Disable inspect mode if enabling design mode
    if (newMode && inspectMode) {
      workbenchStore.setInspectMode(false);
      
      // Send message to iframe to turn OFF inspect mode
      const iframe = document.querySelector('iframe') as HTMLIFrameElement;
      if (iframe?.contentWindow) {
        try {
          iframe.contentWindow.postMessage({
            type: 'TOGGLE_INSPECT_MODE',
            enabled: false
          }, '*');
        } catch (error) {
          console.error('[PreviewControls] Failed to turn off inspect mode:', error);
        }
      }
    }
    
    // Send message to iframe to toggle design mode
    const iframe = document.querySelector('iframe') as HTMLIFrameElement;
    if (iframe?.contentWindow) {
      try {
        iframe.contentWindow.postMessage({
          type: 'TOGGLE_DESIGN_MODE',
          enabled: newMode
        }, '*');
      } catch (error) {
        console.error('[PreviewControls] Failed to toggle design mode:', error);
      }
    }
  }, [designMode, inspectMode]);

  return (
    <div className="flex items-center gap-1 overflow-x-auto flex-wrap justify-center md:justify-center w-full">
      {/* Spacer on desktop to push controls right */}
      <div className="hidden md:flex flex-1" />

      {/* Reload */}
      <button
        onClick={reloadPreview}
        title="Reload preview"
        className="flex items-center justify-center w-7 h-7 rounded-md transition-all"
        style={{ background: 'transparent', color: 'rgba(255,255,255,0.5)', border: '1px solid transparent' }}
        onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.07)'; e.currentTarget.style.color = 'rgba(255,255,255,0.9)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; e.currentTarget.style.borderColor = 'transparent'; }}
      >
        <div className="i-ph:arrow-clockwise text-base" />
      </button>

      {/* Inspect mode - COMMENTED OUT - Will be needed later */}
      {/* <button
        onClick={toggleInspectMode}
        title={inspectMode ? 'Disable inspect mode' : 'Enable inspect mode'}
        className="flex items-center justify-center w-7 h-7 rounded-md transition-all"
        style={{
          background: inspectMode ? 'rgba(59,111,212,0.2)' : 'transparent',
          color: inspectMode ? '#3b6fd4' : 'rgba(255,255,255,0.5)',
          border: inspectMode ? '1px solid rgba(59,111,212,0.4)' : '1px solid transparent',
        }}
        onMouseEnter={(e) => { if (!inspectMode) { e.currentTarget.style.background = 'rgba(255,255,255,0.07)'; e.currentTarget.style.color = 'rgba(255,255,255,0.9)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'; } }}
        onMouseLeave={(e) => { if (!inspectMode) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; e.currentTarget.style.borderColor = 'transparent'; } }}
      >
        <div className={`${inspectMode ? 'i-ph:cursor-fill' : 'i-ph:cursor'} text-base`} />
      </button> */}

      {/* Design mode */}
      <button
        onClick={toggleDesignMode}
        title={designMode ? 'Exit design mode' : 'Enter design mode'}
        className="flex items-center justify-center w-7 h-7 rounded-md transition-all"
        style={{
          background: designMode ? 'rgba(168,85,247,0.2)' : 'transparent',
          color: designMode ? '#a855f7' : 'rgba(255,255,255,0.5)',
          border: designMode ? '1px solid rgba(168,85,247,0.4)' : '1px solid transparent',
        }}
        onMouseEnter={(e) => { if (!designMode) { e.currentTarget.style.background = 'rgba(255,255,255,0.07)'; e.currentTarget.style.color = 'rgba(255,255,255,0.9)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'; } }}
        onMouseLeave={(e) => { if (!designMode) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; e.currentTarget.style.borderColor = 'transparent'; } }}
      >
        <div className={`${designMode ? 'i-ph:paint-brush-fill' : 'i-ph:paint-brush'} text-base`} />
      </button>

      {/* URL bar - COMMENTED OUT - Will be needed later */}
      {/* <div className="flex items-center gap-0 flex-1 md:flex-none min-w-0">
        <div
          className="flex items-center gap-1 text-sm w-32 md:w-80 px-3 py-1 rounded-l-full"
          style={{
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.08)',
            color: 'rgba(255,255,255,0.7)',
          }}
        >
          <input
            ref={inputRef}
            className="w-full bg-transparent outline-none"
            style={{ color: 'inherit' }}
            type="text"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && validateUrl(url)) {
                setIframeUrl(url);
                if (inputRef.current) inputRef.current.blur();
              }
            }}
          />
        </div>
        {previews.length > 1 && (
          <div className="-ml-px">
            <PortDropdown
              activePreviewIndex={activePreviewIndex}
              setActivePreviewIndex={setActivePreviewIndex}
              isDropdownOpen={isPortDropdownOpen}
              setHasSelectedPreview={() => {}}
              setIsDropdownOpen={setIsPortDropdownOpen}
              previews={previews}
            />
          </div>
        )}
      </div> */}

      {/* Spacer */}
      <div className="hidden md:flex flex-1" />

      <DeployButton />

      {/* Close */}
      <button
        onClick={() => workbenchStore.showWorkbench.set(false)}
        title="Close workbench"
        className="flex items-center justify-center w-7 h-7 rounded-md transition-all"
        style={{ background: 'transparent', color: 'rgba(255,255,255,0.4)', border: '1px solid transparent' }}
        onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,80,80,0.12)'; e.currentTarget.style.color = '#f87171'; e.currentTarget.style.borderColor = 'rgba(248,113,113,0.2)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.4)'; e.currentTarget.style.borderColor = 'transparent'; }}
      >
        <div className="i-ph:x-circle text-xl" />
      </button>
    </div>
  );
});

PreviewControls.displayName = 'PreviewControls';
