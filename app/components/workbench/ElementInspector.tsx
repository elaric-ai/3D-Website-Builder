/**
 * Element Inspector for Blob HTML Iframe
 * Allows hovering and selecting elements in the preview
 * Sends AI prompts when elements are clicked
 */

import { useEffect, useRef, useCallback } from 'react';
import { workbenchStore } from '~/lib/stores/workbench-factory';

interface ElementInspectorProps {
  iframeRef: React.RefObject<HTMLIFrameElement>;
  enabled: boolean;
  onElementSelected?: (elementData: any) => void;
}

export function ElementInspector({ iframeRef, enabled, onElementSelected }: ElementInspectorProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const hoveredElementRef = useRef<HTMLElement | null>(null);
  const selectedElementDataRef = useRef<any>(null);

  const createOverlay = useCallback((doc: Document) => {
    // Remove existing overlay if any
    const existing = doc.getElementById('bolt-inspector-overlay');
    if (existing) {
      existing.remove();
    }

    // Create overlay element
    const overlay = doc.createElement('div');
    overlay.id = 'bolt-inspector-overlay';
    overlay.style.cssText = `
      position: fixed;
      pointer-events: none;
      z-index: 999999;
      border: 2px solid #3b82f6;
      background: rgba(59, 130, 246, 0.1);
      transition: all 0.1s ease;
      display: none;
    `;

    // Create label for element info
    const label = doc.createElement('div');
    label.id = 'bolt-inspector-label';
    label.style.cssText = `
      position: fixed;
      pointer-events: none;
      z-index: 1000000;
      background: #3b82f6;
      color: white;
      padding: 4px 8px;
      font-size: 12px;
      font-family: monospace;
      border-radius: 3px;
      display: none;
      white-space: nowrap;
    `;

    doc.body.appendChild(overlay);
    doc.body.appendChild(label);

    return { overlay, label };
  }, []);

  const updateOverlay = useCallback((element: HTMLElement, overlay: HTMLDivElement, label: HTMLDivElement) => {
    const rect = element.getBoundingClientRect();
    
    overlay.style.display = 'block';
    overlay.style.top = `${rect.top}px`;
    overlay.style.left = `${rect.left}px`;
    overlay.style.width = `${rect.width}px`;
    overlay.style.height = `${rect.height}px`;

    // Update label
    const tagName = element.tagName.toLowerCase();
    const className = element.className ? `.${element.className.split(' ').join('.')}` : '';
    const id = element.id ? `#${element.id}` : '';
    
    label.textContent = `${tagName}${id}${className}`;
    label.style.display = 'block';
    label.style.top = `${rect.top - 24}px`;
    label.style.left = `${rect.left}px`;

    // Adjust label position if it goes off screen
    if (rect.top < 30) {
      label.style.top = `${rect.bottom + 4}px`;
    }
  }, []);

  const hideOverlay = useCallback((overlay: HTMLDivElement, label: HTMLDivElement) => {
    overlay.style.display = 'none';
    label.style.display = 'none';
  }, []);

  const getElementInfo = useCallback((element: HTMLElement, doc: Document) => {
    const computedStyle = doc.defaultView?.getComputedStyle(element);
    
    // Extract styles in the format expected by DesignContextGenerator
    const styles = {
      className: element.className || '',
      spacing: {
        marginTop: computedStyle?.marginTop || '0px',
        marginRight: computedStyle?.marginRight || '0px',
        marginBottom: computedStyle?.marginBottom || '0px',
        marginLeft: computedStyle?.marginLeft || '0px',
        paddingTop: computedStyle?.paddingTop || '0px',
        paddingRight: computedStyle?.paddingRight || '0px',
        paddingBottom: computedStyle?.paddingBottom || '0px',
        paddingLeft: computedStyle?.paddingLeft || '0px',
      },
      typography: {
        color: computedStyle?.color || '',
        fontSize: computedStyle?.fontSize || '',
        fontWeight: computedStyle?.fontWeight || '',
        fontFamily: computedStyle?.fontFamily || '',
        lineHeight: computedStyle?.lineHeight || '',
        textAlign: computedStyle?.textAlign || '',
        letterSpacing: computedStyle?.letterSpacing || '',
        textTransform: computedStyle?.textTransform || '',
      },
      layout: {
        display: computedStyle?.display || '',
        width: computedStyle?.width || '',
        height: computedStyle?.height || '',
        flexDirection: computedStyle?.flexDirection || '',
        justifyContent: computedStyle?.justifyContent || '',
        alignItems: computedStyle?.alignItems || '',
        gap: computedStyle?.gap || '',
        position: computedStyle?.position || '',
      },
      appearance: {
        backgroundColor: computedStyle?.backgroundColor || '',
        borderWidth: computedStyle?.borderWidth || '',
        borderStyle: computedStyle?.borderStyle || '',
        borderColor: computedStyle?.borderColor || '',
        borderRadius: computedStyle?.borderRadius || '',
        opacity: computedStyle?.opacity || '',
        boxShadow: computedStyle?.boxShadow || '',
      },
    };

    // Try to find source file info from React DevTools data
    const reactFiber = (element as any)._reactFiber || (element as any).__reactInternalInstance$;
    let file = '';
    let line = 0;

    if (reactFiber) {
      const source = reactFiber._debugSource || reactFiber._source;
      if (source) {
        file = source.fileName || '';
        line = source.lineNumber || 0;
      }
    }

    return {
      componentName: element.getAttribute('data-component') || element.tagName.toLowerCase(),
      elementType: element.tagName.toLowerCase(),
      file,
      line,
      styles,
    };
  }, []);

  useEffect(() => {
    if (!enabled || !iframeRef.current) {
      return;
    }

    const iframe = iframeRef.current;
    let doc: Document | null = null;
    let overlay: HTMLDivElement | null = null;
    let label: HTMLDivElement | null = null;
    let setupComplete = false;

    const setupInspector = () => {
      try {
        const contentDoc = iframe.contentDocument || iframe.contentWindow?.document || null;
        doc = contentDoc;
        
        if (!doc) {
          console.warn('[ElementInspector] Cannot access iframe document - may need same-origin');
          return;
        }

        // Check if document is ready
        if (doc.readyState !== 'complete') {
          console.log('[ElementInspector] Document not ready, waiting...');
          return;
        }

        const elements = createOverlay(doc);
        overlay = elements.overlay;
        label = elements.label;
        setupComplete = true;

        console.log('[ElementInspector] Inspector enabled for blob iframe');
        
        // Add cursor style to indicate design mode
        if (doc.body) {
          doc.body.style.cursor = 'crosshair';
        }
      } catch (error) {
        console.error('[ElementInspector] Setup error:', error);
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!doc || !overlay || !label) return;

      const element = doc.elementFromPoint(e.clientX, e.clientY) as HTMLElement;
      
      if (!element || element === doc.body || element === doc.documentElement) {
        hideOverlay(overlay, label);
        hoveredElementRef.current = null;
        return;
      }

      // Skip overlay elements themselves
      if (element.id === 'bolt-inspector-overlay' || element.id === 'bolt-inspector-label') {
        return;
      }

      hoveredElementRef.current = element;
      updateOverlay(element, overlay, label);
    };

    const handleClick = (e: MouseEvent) => {
      if (!doc || !hoveredElementRef.current) return;

      console.log('[ElementInspector] Click detected in iframe');

      e.preventDefault();
      e.stopPropagation();

      const element = hoveredElementRef.current;
      const elementInfo = getElementInfo(element, doc);

      console.log('[ElementInspector] Element selected:', elementInfo);
      selectedElementDataRef.current = elementInfo;

      // Generate AI prompt for the selected element
      const prompt = generateElementPrompt(element, elementInfo);
      
      console.log('[ElementInspector] Generated prompt:', prompt);

      // Immediately remove event listeners to allow normal interaction
      if (doc) {
        doc.removeEventListener('mousemove', handleMouseMove);
        doc.removeEventListener('click', handleClick, true); // Match capture phase
        doc.removeEventListener('mouseleave', handleMouseLeave);
        
        // Restore cursor
        if (doc.body) {
          doc.body.style.cursor = '';
        }
        
        console.log('[ElementInspector] Event listeners removed from iframe');
      }

      // Hide overlay immediately
      if (overlay && label) {
        hideOverlay(overlay, label);
        overlay.remove();
        label.remove();
        console.log('[ElementInspector] Overlay removed');
      }

      // Store the prompt in workbench store for BaseChat to pick up
      workbenchStore.setInspectorPrompt(prompt);

      // Also notify via callback for other uses
      onElementSelected?.(elementInfo);

      // Disable design mode after selection
      workbenchStore.setDesignMode(false);
      
      console.log('[ElementInspector] Design mode disabled, inspector cleaned up');
    };

    const generateElementPrompt = (element: HTMLElement, elementInfo: any): string => {
      const tagName = element.tagName.toLowerCase();
      const textContent = element.textContent?.trim().substring(0, 100) || '';
      const className = elementInfo.styles.className || '';
      
      // Get element HTML for context
      const outerHTML = element.outerHTML.substring(0, 400);
      
      // Build a clear, actionable prompt
      let prompt = `Modify this ${tagName} element`;
      
      if (textContent) {
        prompt += ` that says "${textContent}"`;
      }
      
      prompt += `:\n\n\`\`\`html\n${outerHTML}${outerHTML.length >= 400 ? '...' : ''}\n\`\`\`\n\n`;
      
      if (className) {
        prompt += `Current classes: ${className}\n\n`;
      }
      
      prompt += `What changes would you like to make? (e.g., change color, size, style, text, etc.)`;

      return prompt;
    };

    const handleMouseLeave = () => {
      if (overlay && label) {
        hideOverlay(overlay, label);
      }
      hoveredElementRef.current = null;
    };

    // Setup on iframe load
    const handleLoad = () => {
      // Wait a bit for blob content to fully render
      setTimeout(() => {
        setupInspector();
        
        // Attach event listeners after setup - check doc directly
        if (doc) {
          doc.addEventListener('mousemove', handleMouseMove);
          doc.addEventListener('click', handleClick, true); // Use capture phase
          doc.addEventListener('mouseleave', handleMouseLeave);
          console.log('[ElementInspector] Event listeners attached');
        }
      }, 300);
    };

    if (iframe.contentDocument?.readyState === 'complete') {
      handleLoad();
    } else {
      iframe.addEventListener('load', handleLoad);
    }

    return () => {
      iframe.removeEventListener('load', handleLoad);
      
      if (doc) {
        doc.removeEventListener('mousemove', handleMouseMove);
        doc.removeEventListener('click', handleClick, true); // Match capture phase
        doc.removeEventListener('mouseleave', handleMouseLeave);
        
        // Restore cursor
        if (doc.body) {
          doc.body.style.cursor = '';
        }
      }

      // Clean up overlay
      if (overlay) overlay.remove();
      if (label) label.remove();
      
      console.log('[ElementInspector] Inspector disabled and cleaned up');
    };
  }, [enabled, iframeRef, createOverlay, updateOverlay, hideOverlay, getElementInfo, onElementSelected]);

  return null; // This component doesn't render anything in the parent
}
