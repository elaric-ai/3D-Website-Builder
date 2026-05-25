import type { Message } from 'ai';
import React, { type RefCallback } from 'react';
import { useStore } from '@nanostores/react';
import { ClientOnly } from 'remix-utils/client-only';
import { Menu } from '~/components/sidebar/Menu.client';
import { IconButton } from '~/components/ui/IconButton';
import { Workbench } from '~/components/workbench/Workbench.client';
import { themeStore } from '~/lib/stores/theme';
import { classNames } from '~/utils/classNames';
import { Messages } from './Messages.client';
import { SendButton } from './SendButton.client';
import { BugDetectorButton } from './BugDetectorButton';
import { ErrorPanel } from './ErrorPanel';
import { AttachmentInput } from './AttachmentInput';
import { AttachmentPreview } from './AttachmentPreview';
import { ChatTabs } from './ChatTabs';
import { EnvConfigForm } from './EnvConfigForm';
import { PromotionalVideoSection } from './PromotionalVideoSection';
import { AuthRequiredModal } from './AuthRequiredModal';
import { MobileTabBar } from './MobileTabBar';
import { UnicornBackground } from '~/components/ui/UnicornBackground';
import type { Attachment } from '~/types/attachments';
import type { ProjectType } from '~/types/project';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, EffectCoverflow } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/effect-coverflow';
import { setScrolled } from '~/lib/stores/scroll';
import { errorCount } from '~/lib/stores/errors';
import { ecommercePhase, ecommerceEnvVars } from '~/lib/persistence/useChatHistory';
import { workbenchStore } from '~/lib/stores/workbench-factory';
import { clearAssetSelection } from '~/lib/stores/asset-selection';
import { toast } from 'react-toastify';
import { skillsStore, loadSkills, seedDefaultSkills } from '~/lib/stores/skills';
import { SkillMentionPopup } from './SkillMentionPopup';

import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';

import styles from './BaseChat.module.scss';
import { ThreeDWorkflowPanel } from './ThreeDWorkflowPanel';
import { workflow3dStore } from '~/lib/stores/workflow3d';
import { MobileWorkbenchPanel, type MobilePanel } from './MobileWorkbenchPanel';
import { PreviewContainer } from '~/components/workbench/IframePreview';
import { DeployButton } from '~/components/workbench/DeployButton.client';

// Animated Placeholder Component
const AnimatedPlaceholder = () => {
  const [displayText, setDisplayText] = React.useState('');
  const [currentIndex, setCurrentIndex] = React.useState(0);
  const [isDeleting, setIsDeleting] = React.useState(false);
  
  const phrases = [
    "Build me a ecommerce site for my shoes shop",
    "Build me a clothing store website",
    "How can elaric help you today?",
    "What would you like to build?",
    "Let's create something amazing!"
  ];
  
  const currentPhrase = phrases[currentIndex];
  // Only the first phrase has special behavior (keeps "Build me a ")
  const isFirstPhrase = currentIndex === 0;
  const keepPrefix = "Build me a ";
  
  React.useEffect(() => {
    const timeout = setTimeout(() => {
      if (!isDeleting) {
        // Typing forward
        if (displayText.length < currentPhrase.length) {
          setDisplayText(currentPhrase.slice(0, displayText.length + 1));
        } else {
          // Pause at end for 2 seconds, then start deleting
          setTimeout(() => setIsDeleting(true), 2000);
        }
      } else {
        // Deleting backward
        const minLength = isFirstPhrase ? keepPrefix.length : 0;
        if (displayText.length > minLength) {
          setDisplayText(displayText.slice(0, -1));
        } else {
          // Move to next phrase
          setIsDeleting(false);
          setCurrentIndex((prev) => (prev + 1) % phrases.length);
        }
      }
    }, isDeleting ? 30 : 60); // Faster typing and deleting speeds
    
    return () => clearTimeout(timeout);
  }, [displayText, currentPhrase, isDeleting, isFirstPhrase]);
  
  return (
    <div className="absolute left-4 top-4 pointer-events-none text-bolt-elements-textTertiary text-md">
      {displayText}
      <span className="animate-pulse">|</span>
    </div>
  );
};

interface BaseChatProps {
  textareaRef?: React.RefObject<HTMLTextAreaElement> | undefined;
  messageRef?: RefCallback<HTMLDivElement> | undefined;
  scrollRef?: RefCallback<HTMLDivElement> | undefined;
  showChat?: boolean;
  chatStarted?: boolean;
  showWorkbench?: boolean;
  isStreaming?: boolean;
  messages?: Message[];
  enhancingPrompt?: boolean;
  promptEnhanced?: boolean;
  input?: string;
  handleStop?: () => void;
  sendMessage?: (event: React.UIEvent, messageInput?: string) => void;
  handleInputChange?: (event: React.ChangeEvent<HTMLTextAreaElement>) => void;
  enhancePrompt?: () => void;
  selectedElement?: any; // Design mode selected element
  isVoiceModeActive?: boolean;
  onVoiceModeToggle?: () => void;
  voiceMode?: React.ReactNode; // Voice mode UI component
  autonomousModeEnabled?: boolean;
  onAutonomousModeToggle?: (enabled: boolean) => void;
  is3DWebsiteMode?: boolean;
  on3DWebsiteModeToggle?: (enabled: boolean) => void;
  on3DWorkflowSendMessage?: (message: string) => void;
  attachments?: Attachment[];
  onAttachmentsChange?: (attachments: Attachment[]) => void;
  uploadProgress?: Record<string, any>;
  onUploadProgressChange?: (progress: Record<string, any>) => void;
  userId?: string;
  chatId?: string;
  projectId?: string;
  projectType?: ProjectType;
  onProjectTypeChange?: (projectType: ProjectType) => void;
  showAuthModal?: boolean;
  onCloseAuthModal?: () => void;
}

const EXAMPLE_PROMPTS = [
  { text: 'Build a todo app in React using Tailwind' },
  { text: 'Build a simple blog using Astro' },
  { text: 'Create a cookie consent form using Material UI' },
  { text: 'Make a space invaders game' },
  { text: 'How do I center a div?' },
];

const TEXTAREA_MIN_HEIGHT = 76;

const FAQ_DATA = [
  {
    question: "What is Elaric AI?",
    answer: "Elaric AI is an AI coding assistant that lives inside a Visual Studio Code extension and helps you build full-fledged applications from simple prompts. It generates real, production-ready code instead of just snippets."
  },
  {
    question: "How does Elaric AI work?",
    answer: "You describe what you want to build, and Elaric AI generates structured, scalable app code directly inside VS Code. It understands screens, navigation, logic, and app architecture—so you can focus on ideas, not boilerplate."
  },
  {
    question: "Which technology does Elaric AI support?",
    answer: "Elaric AI builds high-performance, cross-platform Apps using modern technologies, enabling seamless deployment across web, mobile, and desktop from a single codebase."
  },
  {
    question: "Can beginners use Elaric AI?",
    answer: "Yes. Elaric AI is designed for both beginners and experienced developers. Beginners can generate complete apps without deep setup knowledge, while advanced developers can customize and extend the generated code freely."
  },
  {
    question: "Does Elaric AI generate full apps or just components?",
    answer: "Elaric AI generates complete applications, including screens, navigation flow, state handling, and project structure—not just isolated UI components or examples."
  },
  {
    question: "Is the generated code editable and production-ready?",
    answer: "Absolutely. All code generated by Elaric AI is fully editable, developer-friendly, and follows best practices, so you can ship, scale, and maintain your app with confidence. We chose to be open-source to give developers transparency over the tool, and make it as flexible as possible for the unique ways teams set up their code."
  }
];

const FAQAccordion = () => {
  const [openIndex, setOpenIndex] = React.useState<number | null>(null);

  const toggleQuestion = (index: number) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <div className="space-y-3">
      {FAQ_DATA.map((faq, index) => (
        <div 
          key={index}
          className="border-b border-bolt-elements-borderColor pb-3"
        >
          <button
            onClick={() => toggleQuestion(index)}
            className="w-full py-4 flex items-center justify-between text-left group bg-transparent"
          >
            <span className="text-xl font-bold text-bolt-elements-textPrimary pr-4">
              {faq.question}
            </span>
            <svg
              className={`w-5 h-5 text-bolt-elements-textPrimary transition-transform duration-300 flex-shrink-0 ${
                openIndex === index ? 'rotate-180' : ''
              }`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>
          <div
            className={`overflow-hidden transition-all duration-300 ease-in-out ${
              openIndex === index ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'
            }`}
          >
            <div className="pb-4 text-base text-bolt-elements-textPrimary leading-relaxed">
              {faq.answer}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

export const BaseChat = React.forwardRef<HTMLDivElement, BaseChatProps>(
  (
    {
      textareaRef,
      messageRef,
      scrollRef,
      showChat = true,
      chatStarted = false,
      showWorkbench = false,
      isStreaming = false,
      enhancingPrompt = false,
      promptEnhanced = false,
      messages,
      input = '',
      sendMessage,
      handleInputChange,
      enhancePrompt,
      handleStop,
      selectedElement,
      isVoiceModeActive = false,
      onVoiceModeToggle,
      voiceMode,
      autonomousModeEnabled = false,
      onAutonomousModeToggle,
      is3DWebsiteMode = false,
      on3DWebsiteModeToggle,
      on3DWorkflowSendMessage,
      attachments = [],
      onAttachmentsChange,
      uploadProgress = {},
      onUploadProgressChange,
      userId = '',
      chatId = '',
      projectId = '',
      projectType = null,
      onProjectTypeChange,
      showAuthModal = false,
      onCloseAuthModal,
    },
    ref,
  ) => {
    const TEXTAREA_MAX_HEIGHT = chatStarted ? 400 : 200;
    
    const [isLoadingProjectType, setIsLoadingProjectType] = React.useState(false);
    const [textareaResetKey, setTextareaResetKey] = React.useState(0);
    const [isPromptFocused, setIsPromptFocused] = React.useState(false);
    const prevInputRef = React.useRef(input);
    
    // Skill mention state
    const { skills } = useStore(skillsStore);
    const [skillMentionActiveIndex, setSkillMentionActiveIndex] = React.useState(0);
    const [showSkillMention, setShowSkillMention] = React.useState(false);
    const [skillMentionQuery, setSkillMentionQuery] = React.useState('');
    const [skillMentionStart, setSkillMentionStart] = React.useState(0);

    // Detect @mention from input value — scan backwards from end for @
    const detectSkillMention = React.useCallback((value: string, selStart: number) => {
      const textBefore = value.slice(0, selStart);
      // Match @ followed by word chars (no space) at end of text before cursor
      const match = textBefore.match(/@([\w-]*)$/);
      if (match) {
        setShowSkillMention(true);
        setSkillMentionQuery(match[1]);
        setSkillMentionStart(textBefore.length - match[0].length);
        setSkillMentionActiveIndex(0);
      } else {
        setShowSkillMention(false);
        setSkillMentionQuery('');
      }
    }, []);

    // Shared handlers for popup
    const handleSelectSkill = React.useCallback((skill: any) => {
      const currentInput = input || '';
      const before = currentInput.slice(0, skillMentionStart);
      const after = currentInput.slice(skillMentionStart + 1 + skillMentionQuery.length);
      const newValue = `${before}@skill:${skill.slug} ${after}`;
      handleInputChange?.({ target: { value: newValue } } as any);
      setShowSkillMention(false);
      setSkillMentionQuery('');
    }, [input, skillMentionStart, skillMentionQuery, handleInputChange]);

    const handleSelectAsset = React.useCallback((asset: any) => {
      // Show @assetname in the input box, store URL in memory
      const currentInput = input || '';
      const before = currentInput.slice(0, skillMentionStart);
      const after = currentInput.slice(skillMentionStart + 1 + skillMentionQuery.length);
      const newValue = `${before}@${asset.name} ${after}`;
      handleInputChange?.({ target: { value: newValue } } as any);
      
      // Store the asset URL in sessionStorage for retrieval on send
      const existingAssets = JSON.parse(sessionStorage.getItem('assetUrls') || '{}');
      existingAssets[asset.name] = asset.url;
      sessionStorage.setItem('assetUrls', JSON.stringify(existingAssets));
      
      setShowSkillMention(false);
      setSkillMentionQuery('');
    }, [input, skillMentionStart, skillMentionQuery, handleInputChange]);

    const handleSelectAssets = React.useCallback((assets: any[]) => {
      // Insert all selected assets at the @ position, showing @assetname references
      const currentInput = input || '';
      const before = currentInput.slice(0, skillMentionStart);
      const after = currentInput.slice(skillMentionStart + 1 + skillMentionQuery.length);
      const assetText = assets.map(a => `@${a.name}`).join(' ');
      const newValue = `${before}${assetText} ${after}`;
      handleInputChange?.({ target: { value: newValue } } as any);
      
      // Store all asset URLs in sessionStorage for retrieval on send
      const existingAssets = JSON.parse(sessionStorage.getItem('assetUrls') || '{}');
      assets.forEach(a => {
        existingAssets[a.name] = a.url;
      });
      sessionStorage.setItem('assetUrls', JSON.stringify(existingAssets));
      
      setShowSkillMention(false);
      setSkillMentionQuery('');
    }, [input, skillMentionStart, skillMentionQuery, handleInputChange]);

    const handleSelectCommunityAsset = React.useCallback((asset: any) => {
      // Store community asset prompt in memory for later use on send
      // Show @assettitle in the input box
      const currentInput = input || '';
      const before = currentInput.slice(0, skillMentionStart);
      const after = currentInput.slice(skillMentionStart + 1 + skillMentionQuery.length);
      const newValue = `${before}@${asset.title} ${after}`;
      handleInputChange?.({ target: { value: newValue } } as any);
      
      // Store the community asset prompt in sessionStorage for retrieval on send
      const existingAssets = JSON.parse(sessionStorage.getItem('communityAssetPrompts') || '{}');
      existingAssets[asset.title] = asset.prompt;
      sessionStorage.setItem('communityAssetPrompts', JSON.stringify(existingAssets));
      
      setShowSkillMention(false);
      setSkillMentionQuery('');
    }, [input, skillMentionStart, skillMentionQuery, handleInputChange]);

    const handleSelectTemplate = React.useCallback((template: any) => {
      // Store template prompt in memory for later use on send
      // Show @templatetitle in the input box
      const currentInput = input || '';
      const before = currentInput.slice(0, skillMentionStart);
      const after = currentInput.slice(skillMentionStart + 1 + skillMentionQuery.length);
      const newValue = `${before}@${template.title} ${after}`;
      handleInputChange?.({ target: { value: newValue } } as any);
      
      // Store the template prompt in sessionStorage for retrieval on send
      const existingTemplates = JSON.parse(sessionStorage.getItem('templatePrompts') || '{}');
      existingTemplates[template.title] = template.prompt;
      sessionStorage.setItem('templatePrompts', JSON.stringify(existingTemplates));
      
      setShowSkillMention(false);
      setSkillMentionQuery('');
    }, [input, skillMentionStart, skillMentionQuery, handleInputChange]);

    const handleCloseMention = React.useCallback(() => {
      setShowSkillMention(false);
      setSkillMentionQuery('');
    }, []);

    const handleCloseDesignMode = React.useCallback(() => {
      console.log('[BaseChat] Closing design mode');
      workbenchStore.setDesignMode(false);
      workbenchStore.setSelectedElement(null);
      workbenchStore.setShowDesignPanel(false);
    }, []);

    // Load skills on mount
    React.useEffect(() => {
      loadSkills().then(() => seedDefaultSkills());
    }, []);
    
    // Reset textarea when input is cleared after having content (message sent)
    React.useEffect(() => {
      if (prevInputRef.current && !input) {
        // Input went from having content to empty - message was sent
        setTextareaResetKey(prev => prev + 1);
      }
      prevInputRef.current = input;
    }, [input]);
    const [showScrollToBottom, setShowScrollToBottom] = React.useState(false);
    const [mobileOptionsOpen, setMobileOptionsOpen] = React.useState(false);
    const [activeMobilePanel, setActiveMobilePanel] = React.useState<MobilePanel>(null);

    // Get current phase (must be declared before useEffect that uses it)
    const currentPhase = useStore(ecommercePhase);
    
    // 3D workflow state
    const workflow3dState = useStore(workflow3dStore);

    // Watch for AI message that triggers env form
    React.useEffect(() => {
      if (!messages || messages.length === 0) return;
      
      // Get the last assistant message
      const lastMessage = messages[messages.length - 1];
      if (lastMessage?.role !== 'assistant') return;
      
      const content = lastMessage.content?.toLowerCase() || '';
      
      // CRITICAL: Only trigger env form if AI explicitly asks for credentials
      // AND the message doesn't contain "customizing" or "updating" keywords
      // This prevents premature triggering during the customization phase
      const triggerPhrases = [
        'please enter your supabase credentials',
        'enter your supabase credentials',
        'provide your supabase credentials',
        'fill in your supabase credentials',
        'supabase credentials to connect',
      ];
      
      // Keywords that indicate AI is still customizing (should NOT trigger env form)
      const customizingKeywords = [
        'customizing',
        'updating',
        'styling',
        'modifying',
        'changing',
        'now let me',
        'next i',
        'i\'ll update',
        'i\'ll customize',
      ];
      
      const hasCredentialRequest = triggerPhrases.some(phrase => content.includes(phrase));
      const isStillCustomizing = customizingKeywords.some(keyword => content.includes(keyword));
      
      // Only show env form if:
      // 1. AI explicitly asks for credentials
      // 2. AI is NOT in the middle of customizing
      // 3. Current phase is not already env-pending
      if (hasCredentialRequest && !isStillCustomizing && currentPhase !== 'env-pending') {
        console.log('[BaseChat] 🔑 AI requested credentials - showing env form');
        ecommercePhase.set('env-pending');
      }
    }, [messages, currentPhase]);
    const mobileActiveTab = useStore(workbenchStore.mobileActiveTab);
    const theme = useStore(themeStore);
    const isDarkTheme = theme === 'dark';
    const scrollContainerRef = React.useRef<HTMLDivElement>(null);
    const chatContainerRef = React.useRef<HTMLDivElement>(null);
    const [buttonPosition, setButtonPosition] = React.useState({ left: '50%' });

    React.useEffect(() => {
      // Simply show button when chat is started
      if (chatStarted) {
        setShowScrollToBottom(true);
      } else {
        setShowScrollToBottom(false);
      }
    }, [chatStarted]);

    // Don't toggle showWorkbench when switching tabs - keep workbench visible
    // The mobileActiveTab only controls which panel is shown within the workbench
    // (chat panel vs code editor panel)

    // Scroll detection for showing/hiding button
    React.useEffect(() => {
      if (!chatStarted || !scrollContainerRef.current) return;

      const container = scrollContainerRef.current;

      const handleScroll = () => {
        const { scrollTop, scrollHeight, clientHeight } = container;
        const distanceFromBottom = scrollHeight - scrollTop - clientHeight;
        const shouldShow = distanceFromBottom > 100;
        setShowScrollToBottom(shouldShow);
      };

      container.addEventListener('scroll', handleScroll, { passive: true });
      handleScroll(); // Initial check

      return () => {
        container.removeEventListener('scroll', handleScroll);
      };
    }, [chatStarted]);

    // Track chat container position for dynamic button centering
    React.useEffect(() => {
      const updateButtonPosition = () => {
        if (chatContainerRef.current) {
          const rect = chatContainerRef.current.getBoundingClientRect();
          // Calculate percentage from left edge of viewport
          const centerXPercent = ((rect.left + rect.width / 2) / window.innerWidth) * 100;
          setButtonPosition({ left: `${centerXPercent}%` });
          console.log('[BUTTON] Updated position:', { centerXPercent, width: rect.width, left: rect.left });
        }
      };

      updateButtonPosition();
      
      // Listen to window resize
      window.addEventListener('resize', updateButtonPosition);
      
      // For workbench: listen to panel resize events
      const resizeObserver = new ResizeObserver(() => {
        updateButtonPosition();
      });
      
      if (chatContainerRef.current) {
        resizeObserver.observe(chatContainerRef.current);
      }
      
      return () => {
        window.removeEventListener('resize', updateButtonPosition);
        resizeObserver.disconnect();
      };
    }, [showWorkbench]);

    const scrollToBottom = () => {
      console.log('[SCROLL] Attempting to scroll to bottom');
      console.log('[SCROLL] scrollContainerRef:', scrollContainerRef.current);
      
      // Try scrollContainerRef first (main page)
      let scrollContainer = scrollContainerRef.current;
      
      // If not found, try to find the scrollable div in workbench
      if (!scrollContainer) {
        console.log('[SCROLL] scrollContainerRef not found, searching for scrollable container');
        const allDivs = document.querySelectorAll('div[class*="overflow-y-auto"]');
        console.log('[SCROLL] Found divs with overflow-y-auto:', allDivs.length);
        
        // Find the one that's actually scrollable and contains messages
        for (let div of allDivs) {
          if (div.scrollHeight > div.clientHeight) {
            scrollContainer = div;
            console.log('[SCROLL] Found scrollable container:', scrollContainer);
            break;
          }
        }
      }
      
      if (scrollContainer) {
        console.log('[SCROLL] Scrolling to bottom, scrollHeight:', scrollContainer.scrollHeight);
        scrollContainer.scrollTo({
          top: scrollContainer.scrollHeight,
          behavior: 'smooth'
        });
        return;
      }

      console.log('[SCROLL] No suitable container found');
    };
    
    // Debug log for userId prop
    React.useEffect(() => {
      console.log('[BaseChat] 🔍 userId prop received:', userId, '(length:', userId?.length || 0, ', truthy:', !!userId, ')');
    }, [userId]);
    
    // Watch for inspector prompts from element selection
    React.useEffect(() => {
      const unsubscribe = workbenchStore.inspectorPrompt.subscribe((prompt) => {
        if (prompt) {
          console.log('[BaseChat] Inspector prompt received (stored silently):', prompt);
          // Store the prompt but don't auto-fill the input
          // User will write their own prompt and it will be combined on send
        }
      });
      
      return () => unsubscribe();
    }, []);
    
    // Dynamic textarea height adjustment based on content
    React.useEffect(() => {
      const textarea = textareaRef?.current;
      
      console.log('[BaseChat] Textarea height adjustment triggered');
      console.log('[BaseChat] - textareaRef exists:', !!textareaRef);
      console.log('[BaseChat] - textarea element exists:', !!textarea);
      console.log('[BaseChat] - input length:', input?.length || 0);
      console.log('[BaseChat] - TEXTAREA_MAX_HEIGHT:', TEXTAREA_MAX_HEIGHT);

      if (textarea) {
        // If input is empty, reset to minimum height
        if (!input || input.trim().length === 0) {
          textarea.style.setProperty('height', `${TEXTAREA_MIN_HEIGHT}px`, 'important');
          textarea.style.overflowY = 'hidden';
          console.log('[BaseChat] - Reset to minimum height:', TEXTAREA_MIN_HEIGHT);
          return;
        }

        // Reset height to auto to get accurate scrollHeight
        textarea.style.height = 'auto';

        const scrollHeight = textarea.scrollHeight;
        
        console.log('[BaseChat] - scrollHeight:', scrollHeight);
        console.log('[BaseChat] - calculated height:', Math.min(scrollHeight, TEXTAREA_MAX_HEIGHT));

        // Set height with !important to override any conflicting styles
        const newHeight = Math.min(scrollHeight, TEXTAREA_MAX_HEIGHT);
        textarea.style.setProperty('height', `${newHeight}px`, 'important');
        textarea.style.overflowY = scrollHeight > TEXTAREA_MAX_HEIGHT ? 'auto' : 'hidden';
        
        console.log('[BaseChat] - final height set:', textarea.style.height);
        console.log('[BaseChat] - overflowY:', textarea.style.overflowY);
      } else {
        console.log('[BaseChat] ⚠️ Textarea element not found!');
      }
    }, [input, textareaRef, TEXTAREA_MAX_HEIGHT]);
    
    // Apply responsive styles for 375px screens
    React.useEffect(() => {
      const applyResponsiveStyles = () => {
        const introEl = document.getElementById('intro');
        const headingEl = document.getElementById('intro-heading');
        const badgeEl = document.querySelector('.badge');
        
        if (window.innerWidth <= 375) {
          if (introEl) {
            introEl.style.marginTop = '8vh';
          }
          if (headingEl) {
            headingEl.style.fontSize = '1.25rem'; // Reduced from 1.875rem to 1.25rem (20px)
            headingEl.style.marginBottom = '0.25rem';
            headingEl.style.lineHeight = '1.2';
          }
          // Also reduce the italic span inside heading
          const italicSpan = headingEl?.querySelector('span');
          if (italicSpan) {
            italicSpan.style.fontSize = '1.125rem'; // Reduced from 2rem to 1.125rem (18px)
            italicSpan.style.lineHeight = '1.1';
          }
          if (badgeEl) {
            badgeEl.style.marginBottom = '0.5rem';
          }
        } else {
          // Reset styles for larger screens
          if (introEl) {
            introEl.style.marginTop = '';
          }
          if (headingEl) {
            headingEl.style.fontSize = '';
            headingEl.style.marginBottom = '';
            headingEl.style.lineHeight = '';
          }
          const italicSpan = headingEl?.querySelector('span');
          if (italicSpan) {
            italicSpan.style.fontSize = '';
            italicSpan.style.lineHeight = '';
          }
          if (badgeEl) {
            badgeEl.style.marginBottom = '';
          }
        }
      };
      
      applyResponsiveStyles();
      window.addEventListener('resize', applyResponsiveStyles);
      
      return () => window.removeEventListener('resize', applyResponsiveStyles);
    }, []);
    
    // Determine if ChatTabs should be visible
    // HIDDEN: Project type tabs are now hidden
    const shouldShowTabs = false; // (!messages || messages.length === 0) && !chatStarted;

    // Handle asset drop from file tree into textarea
    const handleAssetDrop = React.useCallback((e: React.DragEvent<HTMLTextAreaElement>) => {
      // Multi-asset drop (JSON array)
      const assetsJson = e.dataTransfer.getData('application/x-assets-json');
      if (assetsJson) {
        e.preventDefault();
        e.stopPropagation();
        try {
          const assets = JSON.parse(assetsJson) as Array<{ path: string; name: string; url: string }>;
          const textarea = e.currentTarget;
          const start = textarea.selectionStart;
          const end = textarea.selectionEnd;
          const current = textarea.value;
          const assetText = assets.map(a => `[asset: ${a.name}](${a.url})`).join(' ');
          const newValue = current.slice(0, start) + assetText + current.slice(end);
          handleInputChange?.({ target: { value: newValue } } as any);
          setTimeout(() => {
            textarea.selectionStart = start + assetText.length;
            textarea.selectionEnd = start + assetText.length;
            textarea.focus();
          }, 0);
          // Clear selection after drop
          clearAssetSelection();
        } catch {}
        return;
      }

      // Single asset drop
      const assetUrl = e.dataTransfer.getData('application/x-asset-url');
      const assetName = e.dataTransfer.getData('application/x-asset-name');
      if (!assetUrl) return;
      
      e.preventDefault();
      e.stopPropagation();
      
      const textarea = e.currentTarget;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const currentValue = textarea.value;
      const assetText = `[asset: ${assetName}](${assetUrl})`;
      const newValue = currentValue.slice(0, start) + assetText + currentValue.slice(end);
      handleInputChange?.({ target: { value: newValue } } as any);
      setTimeout(() => {
        textarea.selectionStart = start + assetText.length;
        textarea.selectionEnd = start + assetText.length;
        textarea.focus();
      }, 0);
    }, [handleInputChange]);

    const handleAssetDragOver = React.useCallback((e: React.DragEvent<HTMLTextAreaElement>) => {
      if (e.dataTransfer.types.includes('application/x-asset-url') || 
          e.dataTransfer.types.includes('application/x-assets-json')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }
    }, []);
    
    // Handle tab selection - just store it locally, don't save to DB yet
    const handleTabSelection = async (tabId: string) => {
      console.log('[BaseChat] Project type selected:', tabId);
      
      // Update local state immediately
      if (onProjectTypeChange) {
        onProjectTypeChange(tabId as ProjectType);
      }
      
      // No API call here - project type will be saved when first message is sent
      console.log('[BaseChat] Project type will be saved with first message');
    };

    // Handle env config form submission
    const handleEnvConfigSubmit = async (envVars: Record<string, string>) => {
      console.log('[BaseChat] Env config submitted');
      
      try {
        // Validate env vars
        const response = await fetch('/api/ecommerce/env', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ envVars }),
        });

        const data = await response.json() as any;

        if (!data.success) {
          toast.error(data.error || 'Failed to validate environment variables');
          return;
        }

        // TASK 2: Save env vars to .env.local in WebContainer
        try {
          const { saveEnvVarsToWebContainer } = await import('~/lib/ecommerce/env-manager');
          const saveResult = await saveEnvVarsToWebContainer(envVars, '.');
          
          if (!saveResult.success) {
            toast.error('Failed to save environment variables to WebContainer');
            console.error('[BaseChat] Save error:', saveResult.error);
            return;
          }
          
          console.log('[BaseChat] ✅ Env vars saved to .env.local');
        } catch (error) {
          console.error('[BaseChat] Error saving env vars:', error);
          toast.error('Failed to save environment variables');
          return;
        }

        // Save env vars to state
        ecommerceEnvVars.set(envVars);
        console.log('[BaseChat] ✅ Env vars saved to state');

        // Update phase to building
        ecommercePhase.set('building');
        console.log('[BaseChat] Phase updated to: building');

        // Show message to user
        toast.success('Environment configured! Starting build...');

        // Generate build command
        const buildCommand = `npm install && npm run dev`;
        
        // Send build command as a shell action
        if (sendMessage) {
          sendMessage(new Event('submit') as any, buildCommand);
        }
      } catch (error) {
        console.error('[BaseChat] Error submitting env config:', error);
        toast.error('Failed to process environment configuration');
      }
    };

    return (
      <>
        <div
          ref={ref}
          className={classNames(
            styles.BaseChat,
            'relative flex h-full w-full bg-bolt-elements-background-depth-1',
            {
              'overflow-hidden': chatStarted,
              'overflow-y-auto': !chatStarted
            }
          )}
          data-chat-visible={showChat}
        >
        <ClientOnly>{() => userId && <Menu showLogo={true} />}</ClientOnly>
        {showWorkbench ? (
          <>
            {/* Desktop: Side-by-side layout */}
            <div className="hidden md:flex w-full h-full">
              <PanelGroup direction="horizontal" className="flex w-full h-full">
                <Panel 
                  defaultSize={25} 
                  minSize={15} 
                  maxSize={50}
                  className="flex relative"
                  style={{ overflow: 'hidden' }}
                >
                  {/* Voice Mode - Fixed position above input */}
                  {voiceMode}
                  
                  <div ref={(node) => {
                    scrollContainerRef.current = node;
                    if (scrollRef) scrollRef(node);
                  }} className="flex overflow-y-auto w-full h-full min-w-0 relative" style={{ WebkitOverflowScrolling: 'touch', contain: 'strict', overflowX: 'hidden' }}>
                    <div className={classNames(styles.Chat, 'flex flex-col w-full min-w-0', {
                      'h-full': chatStarted,
                      '': !chatStarted
                    })} ref={chatContainerRef}>
            {!chatStarted && (
              <div className="relative">
                {/* Unicorn Animated Background */}
                <UnicornBackground />
                
                {/* Desktop hero — unchanged */}
                <div id="intro" className="relative max-w-chat mx-auto hidden md:block" style={{ zIndex: 1, marginTop: 'clamp(8vh, 20vh, 20vh)' }}>
                  <div className="flex justify-center mb-4 badge">
                    <span className="inline-flex items-center px-4 py-2 rounded-full border border-bolt-elements-borderColor text-bolt-elements-textPrimary text-sm font-medium bg-bolt-elements-background-depth-2">
                      Go Online
                      <span className="i-ph:arrow-right ml-1.5 text-sm" />
                    </span>
                  </div>
                  <h1 className="text-5xl text-center text-bolt-elements-textPrimary mb-4" id="intro-heading">
                    From idea to<br />
                    <span className="font-bold italic ml-1 text-[4.6rem] leading-[1.0]" style={{ fontFamily: 'Vujahday Script, cursive' }}>
                      Super Frontends
                    </span>
                  </h1>
                  <p className="text-center text-bolt-elements-textPrimary text-base mb-16">
                    Build world-class frontend designs with beautiful, seamless user experiences.
                  </p>
                </div>
              </div>
            )}
            
            <div
              className={classNames('pt-6', {
                'h-full flex flex-col': chatStarted,
                'px-6': !showWorkbench,
              })}
            >
              {/* Chat messages — always shown when chat has started */}
              <ClientOnly>
                {() => {
                  return chatStarted ? (
                    <div className={classNames('flex flex-col w-full min-w-0 flex-1 z-1', {
                      'max-w-chat px-4 mx-auto': !showWorkbench,
                    })}>
                      {/* 3D Workflow panel — at the top of messages, scrolls with chat */}
                      {workflow3dState.step !== 'idle' && workflow3dState.panelVisible && (
                        <div className="w-full mb-4">
                          <ThreeDWorkflowPanel
                            onSendMessage={on3DWorkflowSendMessage ?? (() => {})}
                            onCancel={() => on3DWebsiteModeToggle?.(false)}
                          />
                        </div>
                      )}
                      <Messages
                        ref={messageRef}
                        className="flex flex-col w-full flex-1 z-1"
                        messages={messages}
                        isStreaming={isStreaming}
                        onRetry={(content) => sendMessage?.({} as React.UIEvent, content)}
                        on3DWorkflowSendMessage={on3DWorkflowSendMessage}
                        on3DWorkflowCancel={() => on3DWebsiteModeToggle?.(false)}
                      />
                    </div>
                  ) : (
                    /* Before chat starts — show workflow panel if active */
                    workflow3dState.step !== 'idle' && workflow3dState.panelVisible ? (
                      <div className={classNames('w-full', {
                        'max-w-chat px-4 mx-auto': !showWorkbench,
                      })}>
                        <ThreeDWorkflowPanel
                          onSendMessage={on3DWorkflowSendMessage ?? (() => {})}
                          onCancel={() => on3DWebsiteModeToggle?.(false)}
                        />
                      </div>
                    ) : null
                  );
                }}
              </ClientOnly>
              <div
                className={classNames('relative w-full z-prompt', {
                  'sticky bottom-0': chatStarted,
                  'max-w-chat mx-auto': !showWorkbench,
                })}
              >
                {/* Chat Tabs - Above the input box */}
                {shouldShowTabs && (
                  <ChatTabs 
                    onTabChange={handleTabSelection}
                    disabled={isStreaming}
                    isLoading={isLoadingProjectType}
                  />
                )}

                {/* Ecommerce Env Config Form - Show when phase is env-pending */}
                {currentPhase === 'env-pending' && (
                  <div className="mb-4 px-4 py-4">
                    <EnvConfigForm 
                      onSubmit={handleEnvConfigSubmit}
                      isLoading={isStreaming}
                    />
                  </div>
                )}

                {/* TASK 7: Iterative Customization Loop - Show when customizing */}
                {currentPhase === 'customizing' && (
                  <div className="mb-4 px-4 py-3 bg-green-500/10 border border-green-500/30 rounded-lg">
                    <div className="flex items-center gap-2 text-sm text-green-400">
                      <span className="i-ph:paint-brush-bold" />
                      <span className="font-medium">🎨 Design Mode Active</span>
                      <span className="text-green-300">•</span>
                      <span className="text-green-300/70">Hover/click components to customize</span>
                    </div>
                  </div>
                )}
                
                {/* Skill mention popup - positioned above the input box */}
                {showSkillMention && (
                  <SkillMentionPopup
                    skills={skills}
                    onSelectSkill={handleSelectSkill}
                    onSelectAsset={handleSelectAsset}
                    onSelectAssets={handleSelectAssets}
                    onSelectCommunityAsset={handleSelectCommunityAsset}
                    onSelectTemplate={handleSelectTemplate}
                    onClose={handleCloseMention}
                  />
                )}

                <div
                  className={classNames(
                    'prompt-box-focus-wrapper shadow-sm border-4 bg-bolt-elements-prompt-background backdrop-filter backdrop-blur-[8px] rounded-3xl overflow-hidden transition-all duration-200',
                  )}
                  style={{
                    borderColor: isPromptFocused ? 'rgba(139,92,246,0.7)' : 'var(--bolt-elements-borderColor)',
                    boxShadow: isPromptFocused ? '0 0 0 3px rgba(139,92,246,0.15)' : 'none',
                    transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
                  }}
                >
                  {selectedElement && (
                    <div className="w-full px-4 pt-3 pb-2 border-b border-bolt-elements-borderColor/50 overflow-hidden">
                      <div className="flex flex-wrap items-center gap-2 px-2 py-1 bg-blue-500/10 border border-blue-500/30 rounded text-xs text-blue-400 w-full" style={{ minWidth: 0 }}>
                        <span className="i-ph:paint-brush-bold flex-shrink-0" />
                        <span className="font-medium flex-shrink-0">Design Mode</span>
                        <span className="text-blue-300 flex-shrink-0">•</span>
                        <span className="font-mono break-all" style={{ wordBreak: 'break-all', overflowWrap: 'break-word' }}>&lt;{selectedElement.elementType}&gt;</span>
                        {selectedElement.componentName && selectedElement.componentName !== selectedElement.elementType && (
                          <span className="text-blue-300/70 break-all" style={{ wordBreak: 'break-all', overflowWrap: 'break-word' }}>({selectedElement.componentName})</span>
                        )}
                        <button
                          onClick={handleCloseDesignMode}
                          className="ml-auto flex-shrink-0 px-1.5 py-0.5 bg-black/40 hover:bg-red-500/40 rounded transition-colors text-red-400 hover:text-red-300 text-xs font-bold"
                          title="Close design mode"
                          aria-label="Close design mode"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  )}
                  
                  {/* Attachment Preview */}
                  {(attachments.length > 0 || Object.keys(uploadProgress).length > 0) && onAttachmentsChange && (
                    <div className="px-4 pt-3">
                      <AttachmentPreview
                        attachments={attachments}
                        uploadProgress={uploadProgress}
                        onRemove={(id) => {
                          onAttachmentsChange(attachments.filter((a) => a.id !== id));
                        }}
                      />
                    </div>
                  )}
                  
                  <div className="relative">
                    <textarea
                      key={textareaResetKey}
                      // key={input ? 'has-content' : 'empty'}
                      ref={textareaRef}
                      className={`w-full pl-4 pt-4 pr-16 focus:outline-none resize-none text-md text-bolt-elements-textPrimary placeholder-bolt-elements-textTertiary bg-transparent overflow-wrap-break-word break-words`}
                      onFocus={() => setIsPromptFocused(true)}
                      onBlur={() => setIsPromptFocused(false)}
                      onDrop={handleAssetDrop}
                      onDragOver={handleAssetDragOver}
                      onKeyDown={(event) => {
                        // Handle skill mention popup navigation
                        if (showSkillMention) {
                          const filteredSkills = skills.filter(
                            (s) =>
                              !skillMentionQuery ||
                              s.slug.toLowerCase().includes(skillMentionQuery.toLowerCase()) ||
                              s.name.toLowerCase().includes(skillMentionQuery.toLowerCase())
                          );
                          if (filteredSkills.length > 0) {
                            if (event.key === 'ArrowDown') {
                              event.preventDefault();
                              setSkillMentionActiveIndex((i) => Math.min(i + 1, filteredSkills.length - 1));
                              return;
                            }
                            if (event.key === 'ArrowUp') {
                              event.preventDefault();
                              setSkillMentionActiveIndex((i) => Math.max(i - 1, 0));
                              return;
                            }
                            if (event.key === 'Enter' || event.key === 'Tab') {
                              event.preventDefault();
                              const selected = filteredSkills[skillMentionActiveIndex];
                              if (selected) {
                                const before = (input || '').slice(0, skillMentionStart);
                                const after = (input || '').slice(skillMentionStart + 1 + skillMentionQuery.length);
                                const newValue = `${before}@skill:${selected.slug} ${after}`;
                                handleInputChange?.({ target: { value: newValue } } as any);
                                setShowSkillMention(false);
                                setSkillMentionQuery('');
                              }
                              return;
                            }
                          }
                          if (event.key === 'Escape') {
                            event.preventDefault();
                            setShowSkillMention(false);
                            setSkillMentionQuery('');
                            return;
                          }
                        }

                        if (event.key === 'Enter') {
                          if (event.shiftKey) {
                            return;
                          }
                          event.preventDefault();
                          sendMessage?.(event);
                        }
                      }}
                      value={input}
                      onChange={(event) => {
                        handleInputChange?.(event);
                        // Use setTimeout to read cursor after React updates the value
                        const val = event.target.value;
                        const sel = event.target.selectionStart ?? val.length;
                        detectSkillMention(val, sel);
                        setSkillMentionActiveIndex(0);
                      }}
                      onClick={(event) => {
                        detectSkillMention(event.currentTarget.value, event.currentTarget.selectionStart ?? 0);
                      }}
                      onInput={(event) => {
                        const textarea = event.currentTarget;
                        detectSkillMention(textarea.value, textarea.selectionStart ?? textarea.value.length);
                        
                        // If empty, reset to minimum height
                        if (!textarea.value || textarea.value.trim().length === 0) {
                          textarea.style.height = `${TEXTAREA_MIN_HEIGHT}px`;
                          textarea.style.overflowY = 'hidden';
                          return;
                        }
                        
                        textarea.style.height = 'auto';
                        const newHeight = Math.min(textarea.scrollHeight, TEXTAREA_MAX_HEIGHT);
                        textarea.style.height = `${newHeight}px`;
                        textarea.style.overflowY = textarea.scrollHeight > TEXTAREA_MAX_HEIGHT ? 'auto' : 'hidden';
                      }}
                      style={{
                        minHeight: TEXTAREA_MIN_HEIGHT,
                        minWidth: 0,
                        overflowWrap: 'break-word',
                        wordWrap: 'break-word',
                        whiteSpace: 'pre-wrap',
                      }}
                      placeholder=""
                      translate="no"
                    />
                    {!input && (
                      <AnimatedPlaceholder />
                    )}
                  </div>
                  <ClientOnly>
                    {() => (
                      <SendButton
                        show={input.length > 0 || isStreaming}
                        isStreaming={isStreaming}
                        onClick={(event) => {
                          if (isStreaming) {
                            handleStop?.();
                            return;
                          }

                          sendMessage?.(event);
                        }}
                      />
                    )}
                  </ClientOnly>
                  <div className="flex justify-between text-sm p-4 pt-2">
                    <div className="flex gap-1 items-center">
                      {userId && (
                        <ClientOnly>
                          {() => {
                            const count = useStore(errorCount);
                            
                            return (
                              <>
                                {count > 0 && <BugDetectorButton />}
                                <AttachmentInput
                                  attachments={attachments}
                                  userId={userId}
                                  chatId={chatId}
                                  onAttachmentsChange={onAttachmentsChange}
                                  onUploadProgressChange={onUploadProgressChange}
                                  disabled={isStreaming}
                                />
                                {/* @ Skills button */}
                                <IconButton
                                  title="Insert skill"
                                  disabled={isStreaming}
                                  className={classNames('transition-colors font-bold text-base', {
                                    'text-purple-400': showSkillMention,
                                    'text-bolt-elements-textSecondary hover:text-purple-400': !showSkillMention,
                                  })}
                                  onClick={() => {
                                    setShowSkillMention(!showSkillMention);
                                    setSkillMentionQuery('');
                                    setSkillMentionActiveIndex(0);
                                  }}
                                >
                                  <span className="text-sm font-semibold">@</span>
                                </IconButton>
                                <IconButton
                                  title={isVoiceModeActive ? 'Exit voice mode' : 'Activate voice mode'}
                                  disabled={isStreaming}
                                  className={classNames('transition-colors', {
                                    'text-blue-500 animate-pulse': isVoiceModeActive,
                                    'text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary': !isVoiceModeActive,
                                  })}
                                  onClick={onVoiceModeToggle}
                                >
                                  <div className={classNames('text-xl', isVoiceModeActive ? 'i-ph:waveform-fill' : 'i-ph:waveform')} />
                                </IconButton>
                              </>
                            );
                          }}
                        </ClientOnly>
                      )}
                      {userId && onAutonomousModeToggle && (
                        <IconButton
                          title={autonomousModeEnabled ? 'Disable web research' : 'Enable web research'}
                          disabled={isStreaming}
                          className={classNames('transition-colors', {
                            'text-green-500': autonomousModeEnabled,
                            'text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary': !autonomousModeEnabled,
                          })}
                          onClick={() => onAutonomousModeToggle(!autonomousModeEnabled)}
                        >
                          <div className={classNames('text-xl', autonomousModeEnabled ? 'i-ph:globe-hemisphere-west-fill' : 'i-ph:globe-hemisphere-west')} />
                        </IconButton>
                      )}
                      {userId && on3DWebsiteModeToggle && (
                        <button
                          type="button"
                          title={
                            !is3DWebsiteMode ? 'Enable 3D Website workflow (image → video → site)' :
                            'Disable 3D Website mode'
                          }
                          disabled={isStreaming}
                          onClick={() => {
                            on3DWebsiteModeToggle(!is3DWebsiteMode);
                          }}
                          className={classNames(
                            'relative flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition-all duration-200 border',
                            {
                              'bg-violet-600 border-violet-500 text-white shadow-[0_0_8px_rgba(139,92,246,0.5)]': is3DWebsiteMode,
                              'bg-transparent border-bolt-elements-borderColor text-bolt-elements-textSecondary hover:border-violet-500 hover:text-violet-400': !is3DWebsiteMode,
                              'opacity-50 cursor-not-allowed': isStreaming,
                            }
                          )}
                        >
                          <span className="i-ph:cube-bold text-sm" />
                          3D Website
                          {/* Pulsing dot when workflow is active but panel is hidden */}
                          {is3DWebsiteMode && !workflow3dState.panelVisible && workflow3dState.step !== 'idle' && workflow3dState.step !== 'done' && (
                            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-yellow-400 rounded-full animate-pulse border border-bolt-elements-background-depth-2" />
                          )}
                        </button>
                      )}
                      {userId && (
                        <IconButton
                          title="Enhance prompt"
                          disabled={input.length === 0 || enhancingPrompt}
                          className={classNames({
                            'opacity-100!': enhancingPrompt,
                            'text-bolt-elements-item-contentAccent! pr-1.5 enabled:hover:bg-bolt-elements-item-backgroundAccent!':
                              promptEnhanced,
                          })}
                          onClick={() => enhancePrompt?.()}
                        >
                          {enhancingPrompt ? (
                            <>
                              <div className="i-svg-spinners:90-ring-with-bg text-bolt-elements-loader-progress text-xl"></div>
                              <div className="ml-1.5">Enhancing prompt...</div>
                            </>
                          ) : (
                            <>
                              <div className="i-bolt:stars text-xl"></div>
                              {promptEnhanced && <div className="ml-1.5">Prompt enhanced</div>}
                            </>
                          )}
                        </IconButton>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
            {!chatStarted && (
              <div id="examples" className="relative w-full max-w-xl mx-auto mt-8 flex justify-center" style={{ display: 'none' }}>
                <div className="flex flex-col space-y-2 [mask-image:linear-gradient(to_bottom,black_0%,transparent_180%)] hover:[mask-image:none]">
                  {EXAMPLE_PROMPTS.map((examplePrompt, index) => {
                    return (
                      <button
                        key={index}
                        onClick={(event) => {
                          sendMessage?.(event, examplePrompt.text);
                        }}
                        className="group flex items-center w-full gap-2 justify-center bg-transparent text-bolt-elements-textTertiary hover:text-bolt-elements-textPrimary transition-theme"
                      >
                        {examplePrompt.text}
                        <div className="i-ph:arrow-bend-down-left" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div> {/* Close Chat div */}
        </div> {/* Close scrollRef div */}
            </Panel>
            <PanelResizeHandle className="w-1 bg-bolt-elements-borderColor hover:bg-bolt-elements-borderColorActive transition-colors cursor-col-resize" />
            <Panel defaultSize={75} minSize={50}>
              <ClientOnly>{() => (
                <div className="flex flex-col w-full h-full">
                  <div className="w-full h-full">
                    <Workbench chatStarted={chatStarted} isStreaming={isStreaming} inPanel={true} />
                  </div>
                </div>
              )}</ClientOnly>
            </Panel>
          </PanelGroup>
            </div>

            {/* Mobile: swipe-based layout — swipe right for workbench */}
            <div className="flex md:hidden w-full h-full flex-col"
              onTouchStart={(e) => {
                const touch = e.touches[0];
                (e.currentTarget as any)._touchStartX = touch.clientX;
                (e.currentTarget as any)._touchStartY = touch.clientY;
              }}
              onTouchEnd={(e) => {
                const startX = (e.currentTarget as any)._touchStartX ?? 0;
                const startY = (e.currentTarget as any)._touchStartY ?? 0;
                const endX = e.changedTouches[0].clientX;
                const endY = e.changedTouches[0].clientY;
                const dx = endX - startX;
                const dy = Math.abs(endY - startY);
                // Horizontal swipe: >60px horizontal, <40px vertical
                if (Math.abs(dx) > 60 && dy < 40 && showWorkbench) {
                  if (dx < 0 && mobileActiveTab === 'chat') {
                    // Swipe left → show workbench
                    workbenchStore.mobileActiveTab.set('workbench');
                  } else if (dx > 0 && mobileActiveTab === 'workbench') {
                    // Swipe right → back to chat
                    workbenchStore.mobileActiveTab.set('chat');
                  }
                }
              }}
            >
              {/* Chat Tab */}
              {mobileActiveTab === 'chat' && (
                <div className="flex flex-col w-full h-full pb-12">
                  {voiceMode}

                  {/* Landing page: full-screen centered — text + prompt together */}
                  {!chatStarted && (
                    <div className="flex-1 flex flex-col items-center justify-center px-5 text-center relative">
                      {/* Stylish heading */}
                      <div className="mb-8 w-full max-w-sm">
                        <p className="text-xs font-semibold tracking-[0.25em] uppercase mb-4"
                          style={{ color: 'rgba(139,92,246,0.9)' }}>
                          ✦ Elaric AI
                        </p>
                        <h1 className="font-bold text-white leading-tight mb-3"
                          style={{ fontSize: 'clamp(1.75rem, 8vw, 2.25rem)' }}>
                          From idea to{' '}
                          <span className="italic block"
                            style={{
                              fontFamily: 'Vujahday Script, cursive',
                              fontSize: 'clamp(2.4rem, 11vw, 3rem)',
                              background: 'linear-gradient(135deg, #a78bfa, #818cf8, #c084fc)',
                              WebkitBackgroundClip: 'text',
                              WebkitTextFillColor: 'transparent',
                              backgroundClip: 'text',
                              lineHeight: 1.1,
                            }}>
                            Super Frontends
                          </span>
                        </h1>
                        <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.5)' }}>
                          Build world-class frontend designs with beautiful, seamless user experiences.
                        </p>
                      </div>

                      {/* Prompt box — directly below text */}
                      <div className="w-full max-w-sm">
                        {showSkillMention && (
                          <SkillMentionPopup
                            skills={skills}
                            onSelectSkill={handleSelectSkill}
                            onSelectAsset={handleSelectAsset}
                            onSelectAssets={handleSelectAssets}
                            onSelectCommunityAsset={handleSelectCommunityAsset}
                            onSelectTemplate={handleSelectTemplate}
                            onClose={handleCloseMention}
                          />
                        )}
                        <div className="shadow-lg border-2 border-bolt-elements-borderColor bg-bolt-elements-prompt-background backdrop-blur-xl rounded-2xl overflow-hidden"
                          style={{ borderColor: 'rgba(255,255,255,0.1)' }}>
                          <div className="relative">
                            <textarea
                              ref={textareaRef}
                              className="w-full pl-4 pt-4 pr-16 focus:outline-none resize-none text-sm text-bolt-elements-textPrimary placeholder-bolt-elements-textTertiary bg-transparent"
                              onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                  if (event.shiftKey) return;
                                  event.preventDefault();
                                  sendMessage?.(event);
                                }
                              }}
                              value={input}
                              onChange={(event) => {
                                handleInputChange?.(event);
                                detectSkillMention(event.target.value, event.target.selectionStart || 0);
                              }}
                              onInput={(event) => {
                                const textarea = event.currentTarget;
                                textarea.style.height = 'auto';
                                const newHeight = Math.min(textarea.scrollHeight, TEXTAREA_MAX_HEIGHT);
                                textarea.style.height = `${newHeight}px`;
                                textarea.style.overflowY = textarea.scrollHeight > TEXTAREA_MAX_HEIGHT ? 'auto' : 'hidden';
                              }}
                              style={{ minHeight: TEXTAREA_MIN_HEIGHT }}
                              placeholder=""
                              translate="no"
                            />
                            {!input && <AnimatedPlaceholder />}
                          </div>
                          <ClientOnly>
                            {() => (
                              <SendButton
                                show={input.length > 0 || isStreaming}
                                isStreaming={isStreaming}
                                onClick={(event) => {
                                  if (isStreaming) { handleStop?.(); return; }
                                  sendMessage?.(event);
                                }}
                              />
                            )}
                          </ClientOnly>
                          {/* Tools row */}
                          <div className="flex items-center gap-1 px-3 pb-3 pt-1">
                            {userId && (
                              <ClientOnly>
                                {() => {
                                  const count = useStore(errorCount);
                                  return (
                                    <>
                                      {count > 0 && <BugDetectorButton />}
                                      <AttachmentInput
                                        attachments={attachments}
                                        userId={userId}
                                        chatId={chatId}
                                        onAttachmentsChange={onAttachmentsChange ?? (() => {})}
                                        onUploadProgressChange={onUploadProgressChange ?? (() => {})}
                                        disabled={isStreaming}
                                      />
                                      <IconButton title="Insert skill" disabled={isStreaming}
                                        className="text-bolt-elements-textSecondary hover:text-purple-400"
                                        onClick={() => { setShowSkillMention(!showSkillMention); setSkillMentionQuery(''); setSkillMentionActiveIndex(0); }}>
                                        <span className="text-sm font-semibold">@</span>
                                      </IconButton>
                                      <IconButton title="Voice mode" disabled={isStreaming}
                                        className={classNames('transition-colors', { 'text-blue-500 animate-pulse': isVoiceModeActive, 'text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary': !isVoiceModeActive })}
                                        onClick={onVoiceModeToggle}>
                                        <div className={classNames('text-xl', isVoiceModeActive ? 'i-ph:waveform-fill' : 'i-ph:waveform')} />
                                      </IconButton>
                                    </>
                                  );
                                }}
                              </ClientOnly>
                            )}
                            {userId && on3DWebsiteModeToggle && (
                              <button type="button"
                                title={!is3DWebsiteMode ? 'Enable 3D Website workflow' : 'Disable 3D Website mode'}
                                disabled={isStreaming}
                                onClick={() => on3DWebsiteModeToggle(!is3DWebsiteMode)}
                                className={classNames('relative flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold border transition-all', {
                                  'bg-violet-600 border-violet-500 text-white': is3DWebsiteMode,
                                  'bg-transparent border-bolt-elements-borderColor text-bolt-elements-textSecondary hover:border-violet-500 hover:text-violet-400': !is3DWebsiteMode,
                                })}>
                                <span className="i-ph:cube-bold text-sm" />
                                3D Website
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Chat started: messages + input at bottom */}
                  {chatStarted && (
                    <>
                      <div ref={(node) => {
                        scrollContainerRef.current = node;
                        if (scrollRef) scrollRef(node);
                      }} className="flex overflow-y-auto w-full flex-1 relative" style={{ WebkitOverflowScrolling: 'touch', contain: 'strict', overflowX: 'hidden' }}>
                        <div className={classNames(styles.Chat, 'flex flex-col w-full min-w-0 px-2 sm:px-4')} ref={chatContainerRef}>
                          {workflow3dState.step !== 'idle' && workflow3dState.panelVisible && (
                            <ClientOnly>
                              {() => (
                                <div className="w-full mb-4">
                                  <ThreeDWorkflowPanel
                                    onSendMessage={on3DWorkflowSendMessage ?? (() => {})}
                                    onCancel={() => on3DWebsiteModeToggle?.(false)}
                                  />
                                </div>
                              )}
                            </ClientOnly>
                          )}
                          <ClientOnly>
                            {() => (
                              <Messages
                                ref={messageRef}
                                className="flex flex-col w-full flex-1 z-1"
                                messages={messages}
                                isStreaming={isStreaming}
                                onRetry={(content) => sendMessage?.({} as React.UIEvent, content)}
                                on3DWorkflowSendMessage={on3DWorkflowSendMessage}
                                on3DWorkflowCancel={() => on3DWebsiteModeToggle?.(false)}
                              />
                            )}
                          </ClientOnly>
                        </div>
                      </div>

                      {/* Input area — sticky at bottom */}
                      <div className="w-full px-4 py-2 bg-bolt-elements-background-depth-1 border-t border-bolt-elements-borderColor flex-shrink-0 relative">
                        {showSkillMention && (
                          <SkillMentionPopup
                            skills={skills}
                            onSelectSkill={handleSelectSkill}
                            onSelectAsset={handleSelectAsset}
                            onSelectAssets={handleSelectAssets}
                            onSelectCommunityAsset={handleSelectCommunityAsset}
                            onSelectTemplate={handleSelectTemplate}
                            onClose={handleCloseMention}
                          />
                        )}
                        <div className="shadow-sm border-4 border-bolt-elements-borderColor bg-bolt-elements-prompt-background backdrop-filter backdrop-blur-[8px] rounded-2xl overflow-hidden prompt-box-focus-wrapper" style={{ transition: 'border-color 0.2s ease, box-shadow 0.2s ease' }}>
                          <div className="relative">
                            <textarea
                              ref={textareaRef}
                              className="w-full pl-4 pt-4 pr-4 focus:outline-none resize-none text-md text-bolt-elements-textPrimary placeholder-bolt-elements-textTertiary bg-transparent"
                              onDrop={handleAssetDrop}
                              onDragOver={handleAssetDragOver}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                  if (event.shiftKey) return;
                                  event.preventDefault();
                                  sendMessage?.(event);
                                }
                              }}
                              value={input}
                              onChange={(event) => {
                                handleInputChange?.(event);
                              }}
                              onInput={(event) => {
                                const textarea = event.currentTarget;
                                textarea.style.height = 'auto';
                                const newHeight = Math.min(textarea.scrollHeight, TEXTAREA_MAX_HEIGHT);
                                textarea.style.height = `${newHeight}px`;
                                textarea.style.overflowY = textarea.scrollHeight > TEXTAREA_MAX_HEIGHT ? 'auto' : 'hidden';
                              }}
                              style={{ minHeight: TEXTAREA_MIN_HEIGHT }}
                              placeholder=""
                              translate="no"
                            />
                            {!input && <AnimatedPlaceholder />}
                          </div>
                          <ClientOnly>
                            {() => (
                              <div className="hidden md:block">
                                <SendButton
                                  show={input.length > 0 || isStreaming}
                                  isStreaming={isStreaming}
                                  onClick={(event) => {
                                    if (isStreaming) { handleStop?.(); return; }
                                    sendMessage?.(event);
                                  }}
                                />
                              </div>
                            )}
                          </ClientOnly>
                          <div className="flex items-center px-3 pb-3 pt-1 gap-2">
                            {/* Left: + and ... */}
                            <div className="flex gap-2 items-center flex-shrink-0">
                              {userId && (
                                <ClientOnly>
                                  {() => (
                                    <AttachmentInput
                                      attachments={attachments}
                                      userId={userId}
                                      chatId={chatId}
                                      onAttachmentsChange={onAttachmentsChange ?? (() => {})}
                                      onUploadProgressChange={onUploadProgressChange ?? (() => {})}
                                      disabled={isStreaming}
                                    />
                                  )}
                                </ClientOnly>
                              )}
                              {/* ... three dots */}
                              <button
                                type="button"
                                onClick={() => setMobileOptionsOpen(true)}
                                className="w-9 h-9 rounded-full flex items-center justify-center transition-colors bg-transparent text-bolt-elements-textSecondary"
                                style={{ border: '1px solid rgba(255,255,255,0.12)' }}
                                title="More options"
                              >
                                <div className="i-ph:dots-three-bold text-lg" />
                              </button>
                              {/* Voice — right next to ... */}
                              {userId && (
                                <ClientOnly>
                                  {() => (
                                    <IconButton
                                      title={isVoiceModeActive ? 'Exit voice mode' : 'Voice mode'}
                                      disabled={isStreaming}
                                      className={classNames('transition-colors', {
                                        'text-blue-500 animate-pulse': isVoiceModeActive,
                                        'text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary': !isVoiceModeActive,
                                      })}
                                      onClick={onVoiceModeToggle}
                                    >
                                      <div className={classNames('text-xl', isVoiceModeActive ? 'i-ph:waveform-fill' : 'i-ph:waveform')} />
                                    </IconButton>
                                  )}
                                </ClientOnly>
                              )}
                              {/* 3D icon — right next to voice */}
                              {userId && on3DWebsiteModeToggle && (
                                <button
                                  type="button"
                                  disabled={isStreaming}
                                  onClick={() => on3DWebsiteModeToggle(!is3DWebsiteMode)}
                                  className={classNames('w-9 h-9 rounded-full flex items-center justify-center transition-all border', {
                                    'bg-violet-600 border-violet-500 text-white': is3DWebsiteMode,
                                    'bg-transparent border-bolt-elements-borderColor text-bolt-elements-textSecondary': !is3DWebsiteMode,
                                  })}
                                  title={is3DWebsiteMode ? 'Disable 3D Website' : 'Enable 3D Website'}
                                >
                                  <span className="i-ph:cube-bold text-base" />
                                </button>
                              )}
                            </div>

                            {/* Spacer */}
                            <div className="flex-1" />

                            {/* Right: send button */}
                            <ClientOnly>
                              {() => (
                                <button
                                  type="button"
                                  disabled={!input && !isStreaming}
                                  onClick={(event) => {
                                    if (isStreaming) { handleStop?.(); return; }
                                    sendMessage?.(event as any);
                                  }}
                                  className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-all"
                                  style={{
                                    background: (input || isStreaming)
                                      ? 'linear-gradient(135deg, #3b6fd4 0%, #1e3a6e 100%)'
                                      : 'rgba(255,255,255,0.08)',
                                    opacity: (!input && !isStreaming) ? 0.4 : 1,
                                  }}
                                >
                                  <div className={classNames('text-lg text-white', isStreaming ? 'i-ph:stop-circle-bold' : 'i-ph:arrow-up-bold')} />
                                </button>
                              )}
                            </ClientOnly>
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
              {/* Workbench — swipe-in from right: clean full-screen preview */}
              {mobileActiveTab === 'workbench' && (
                <div className="w-full h-full flex flex-col" style={{ backgroundColor: '#000' }}>
                  {/* Full-screen preview — no tabs, no header */}
                  <div className="flex-1 overflow-hidden">
                    <ClientOnly>{() => (
                      <PreviewContainer />
                    )}</ClientOnly>
                  </div>

                  {/* Bottom bar — Lovable style */}
                  <div
                    className="flex-shrink-0 flex items-center px-4 py-3 gap-3"
                    style={{
                      backgroundColor: 'rgba(10,10,15,0.95)',
                      borderTop: '1px solid rgba(255,255,255,0.08)',
                      backdropFilter: 'blur(12px)',
                      paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
                    }}
                  >
                    {/* < Chat button */}
                    <button
                      onClick={() => workbenchStore.mobileActiveTab.set('chat')}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-full text-sm font-medium transition-colors bg-transparent"
                      style={{ border: '1px solid rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.8)' }}
                    >
                      <div className="i-ph:arrow-left text-sm" />
                      <span>Chat</span>
                    </button>

                    <div className="flex-1" />

                    {/* Reload */}
                    <ClientOnly>{() => {
                      const reloadPreview = () => {
                        const iframe = document.querySelector('iframe') as HTMLIFrameElement;
                        if (iframe) iframe.src = iframe.src;
                      };
                      return (
                        <button
                          onClick={reloadPreview}
                          className="w-10 h-10 rounded-full flex items-center justify-center transition-colors"
                          style={{ backgroundColor: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.7)' }}
                          title="Reload"
                        >
                          <div className="i-ph:arrow-clockwise text-lg" />
                        </button>
                      );
                    }}</ClientOnly>

                    {/* Deploy button */}
                    <ClientOnly>{() => <DeployButton />}</ClientOnly>
                  </div>
                </div>
              )}

              {/* Dedicated mobile panels for Code / Cloud / Preview */}
              <MobileWorkbenchPanel
                activePanel={activeMobilePanel}
                onClose={() => {
                  setActiveMobilePanel(null);
                  workbenchStore.mobileActiveTab.set('chat');
                }}
                isStreaming={isStreaming}
                projectId={projectId}
              />

              {/* NO MobileTabBar — user swipes to navigate */}

              {/* Mobile options bottom sheet — opened by ... button */}
              {mobileOptionsOpen && (
                <>
                  <div
                    className="fixed inset-0 z-50 bg-black/50"
                    style={{ backdropFilter: 'blur(4px)' }}
                    onClick={() => setMobileOptionsOpen(false)}
                  />
                  <div
                    className="fixed bottom-0 left-0 right-0 z-[51] rounded-t-2xl overflow-hidden"
                    style={{ backgroundColor: 'var(--bolt-elements-bg-depth-2, #111118)' }}
                  >
                    {/* Drag handle */}
                    <div className="flex justify-center pt-3 pb-2">
                      <div className="w-10 h-1 rounded-full bg-bolt-elements-borderColor" />
                    </div>
                    {/* Options list */}
                    <div className="pb-8">
                      {[
                        { icon: 'i-ph:code-bold', label: 'Code', action: () => { setActiveMobilePanel('code'); setMobileOptionsOpen(false); } },
                        { icon: 'i-ph:cloud-bold', label: 'Cloud', action: () => { setActiveMobilePanel('cloud'); setMobileOptionsOpen(false); } },
                        { icon: 'i-ph:eye-bold', label: 'Preview', action: () => { setActiveMobilePanel('preview'); setMobileOptionsOpen(false); } },
                        { icon: 'i-ph:cube-bold', label: is3DWebsiteMode ? 'Disable 3D Website' : 'Enable 3D Website', action: () => { on3DWebsiteModeToggle?.(!is3DWebsiteMode); setMobileOptionsOpen(false); } },
                        { icon: 'i-ph:globe-hemisphere-west-bold', label: autonomousModeEnabled ? 'Disable Web Research' : 'Enable Web Research', action: () => { onAutonomousModeToggle?.(!autonomousModeEnabled); setMobileOptionsOpen(false); } },
                        { icon: 'i-ph:at-bold', label: 'Insert Skill', action: () => { setShowSkillMention(true); setMobileOptionsOpen(false); } },
                      ].map(item => (
                        <button
                          key={item.label}
                          onClick={item.action}
                          className="w-full flex items-center gap-4 px-6 py-4 text-left transition-colors bg-transparent hover:bg-bolt-elements-background-depth-3"
                          style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}
                        >
                          <div className={`${item.icon} text-xl text-bolt-elements-textSecondary flex-shrink-0`} />
                          <span className="text-base font-medium text-bolt-elements-textPrimary">{item.label}</span>
                          <div className="i-ph:arrow-right ml-auto text-bolt-elements-textSecondary text-sm" />
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </>
        ) : (
          <div className="flex w-full h-full relative"> {/* Full width wrapper */}
            {/* Voice Mode - Fixed position above input */}
            {voiceMode}
            
            <div 
              ref={(node) => {
                scrollContainerRef.current = node;
                if (scrollRef) scrollRef(node);
              }}
              className={classNames('flex w-full h-full min-w-0 relative', {
                'overflow-y-auto': chatStarted,
                'overflow-y-auto scrollbar-hide': !chatStarted
              })}
              style={{ WebkitOverflowScrolling: 'touch', contain: 'strict', overflowX: 'hidden' }}
            >
              
              <div className={classNames(styles.Chat, 'flex flex-col h-full min-w-0', {
                'flex-grow max-w-chat mx-auto': chatStarted,
                'w-full': !chatStarted
              })} ref={chatContainerRef}>
              
              {!chatStarted && (
                <div className="relative">
                  {/* Unicorn Animated Background */}
                  <UnicornBackground />

                  {/* Desktop hero */}
                  <div id="intro" className="relative mt-[26vh] max-w-chat mx-auto px-6 hidden md:block" style={{ zIndex: 1 }}>
                    <div className="flex justify-center mb-4">
                      <span className="inline-flex items-center px-4 py-2 rounded-full border border-bolt-elements-borderColor text-bolt-elements-textPrimary text-sm font-medium bg-bolt-elements-background-depth-2">
                        Go Online
                        <span className="i-ph:arrow-right ml-1.5 text-sm" />
                      </span>
                    </div>
                    <h1 className="text-5xl text-center text-bolt-elements-textPrimary mb-4">
                      From idea to<br />
                      <span className="font-bold italic ml-1 text-[4.6rem] leading-[1.0]" style={{ fontFamily: 'Vujahday Script, cursive' }}>
                        Super Frontends
                      </span>
                    </h1>
                    <p className="text-center text-bolt-elements-textPrimary text-base mb-16">
                      Build world-class frontend designs with beautiful, seamless user experiences.
                    </p>
                  </div>

                  {/* Mobile hero — centered vertically, stylish text */}
                  <div className="md:hidden relative flex flex-col items-center justify-center px-5 text-center"
                    style={{ zIndex: 1, minHeight: 'calc(100vh - var(--header-height) - 180px)' }}>
                    <p className="text-xs font-semibold tracking-[0.25em] uppercase mb-4"
                      style={{ color: 'rgba(139,92,246,0.9)' }}>
                      ✦ Elaric AI
                    </p>
                    <h1 className="font-bold text-white leading-tight mb-3"
                      style={{ fontSize: 'clamp(1.75rem, 8vw, 2.25rem)' }}>
                      From idea to{' '}
                      <span className="italic block"
                        style={{
                          fontFamily: 'Vujahday Script, cursive',
                          fontSize: 'clamp(2.4rem, 11vw, 3rem)',
                          background: 'linear-gradient(135deg, #a78bfa, #818cf8, #c084fc)',
                          WebkitBackgroundClip: 'text',
                          WebkitTextFillColor: 'transparent',
                          backgroundClip: 'text',
                          lineHeight: 1.1,
                        }}>
                        Super Frontends
                      </span>
                    </h1>
                    <p className="text-sm leading-relaxed mt-2" style={{ color: 'rgba(255,255,255,0.5)' }}>
                      Build world-class frontend designs with<br />beautiful, seamless user experiences.
                    </p>
                  </div>
                </div>
              )}
              <div className={classNames('pt-6', { 
                'h-full flex flex-col px-6': chatStarted,
                'md:px-6 md:max-w-chat md:mx-auto md:w-full md:mb-12 px-4 w-full mb-4': !chatStarted
              })}>
                {/* Chat messages — always shown when chat has started, with workflow panel at top */}
                <ClientOnly>
                  {() => {
                    return chatStarted ? (
                      <div className="flex flex-col w-full flex-1 max-w-chat px-4 mx-auto z-1">
                        {/* 3D Workflow panel at top of messages */}
                        {workflow3dState.step !== 'idle' && workflow3dState.panelVisible && (
                          <div className="w-full mb-4">
                            <ThreeDWorkflowPanel
                              onSendMessage={on3DWorkflowSendMessage ?? (() => {})}
                              onCancel={() => on3DWebsiteModeToggle?.(false)}
                            />
                          </div>
                        )}
                        <Messages
                          ref={messageRef}
                          className="flex flex-col w-full flex-1 z-1"
                          messages={messages}
                          isStreaming={isStreaming}
                          onRetry={(content) => sendMessage?.({} as React.UIEvent, content)}
                          on3DWorkflowSendMessage={on3DWorkflowSendMessage}
                          on3DWorkflowCancel={() => on3DWebsiteModeToggle?.(false)}
                        />
                      </div>
                    ) : (
                      /* Before chat starts — show workflow panel if active */
                      workflow3dState.step !== 'idle' && workflow3dState.panelVisible ? (
                        <div className="w-full">
                          <ThreeDWorkflowPanel
                            onSendMessage={on3DWorkflowSendMessage ?? (() => {})}
                            onCancel={() => on3DWebsiteModeToggle?.(false)}
                          />
                        </div>
                      ) : null
                    );
                  }}
                </ClientOnly>
                <div className={classNames('relative w-full z-prompt', {
                  'sticky bottom-0': chatStarted,
                  'max-w-chat mx-auto': true,
                  'md:max-w-chat md:mx-auto': !chatStarted,
                })}>
                  {/* Chat Tabs - Above the input box */}
                  {shouldShowTabs && (
                    <ChatTabs 
                      onTabChange={handleTabSelection}
                      disabled={isStreaming}
                      isLoading={isLoadingProjectType}
                    />
                  )}

                  {/* Skill mention popup */}
                  {showSkillMention && (
                    <SkillMentionPopup
                      skills={skills}
                      onSelectSkill={handleSelectSkill}
                      onSelectAsset={handleSelectAsset}
                      onSelectAssets={handleSelectAssets}
                      onSelectCommunityAsset={handleSelectCommunityAsset}
                      onSelectTemplate={handleSelectTemplate}
                      onClose={handleCloseMention}
                    />
                  )}
                  
                  <div
                    className={classNames(
                      'prompt-box-focus-wrapper shadow-sm border-4 border-bolt-elements-borderColor bg-bolt-elements-prompt-background backdrop-filter backdrop-blur-[8px] rounded-3xl overflow-hidden',
                    )}
                    style={{ transition: 'border-color 0.2s ease, box-shadow 0.2s ease' }}
                  >
                    {selectedElement && (
                      <div className="flex items-center gap-2 px-4 pt-3 pb-2 border-b border-bolt-elements-borderColor/50">
                        <div className="flex items-center gap-2 px-2 py-1 bg-blue-500/10 border border-blue-500/30 rounded text-xs text-blue-400">
                          <span className="i-ph:paint-brush-bold" />
                          <span className="font-medium">Design Mode</span>
                          <span className="text-blue-300">•</span>
                          <span className="font-mono">&lt;{selectedElement.elementType}&gt;</span>
                          {selectedElement.componentName && selectedElement.componentName !== selectedElement.elementType && (
                            <span className="text-blue-300/70">({selectedElement.componentName})</span>
                          )}
                          <button
                            onClick={handleCloseDesignMode}
                            className="ml-auto px-1.5 py-0.5 bg-black/40 hover:bg-red-500/40 rounded transition-colors text-red-400 hover:text-red-300 text-xs font-bold"
                            title="Close design mode"
                            aria-label="Close design mode"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    )}
                    
                    {/* Attachment Preview */}
                    {/* Attachment Preview */}
                    {(attachments.length > 0 || Object.keys(uploadProgress).length > 0) && onAttachmentsChange && (
                      <div className="px-4 pt-3">
                        <AttachmentPreview
                          attachments={attachments}
                          uploadProgress={uploadProgress}
                          onRemove={(id) => {
                            onAttachmentsChange(attachments.filter((a) => a.id !== id));
                          }}
                        />
                      </div>
                    )}
                    
                    <div className="relative">
                      <textarea
                        ref={textareaRef}
                        className={`w-full pl-4 pt-4 pr-16 focus:outline-none resize-none text-md text-bolt-elements-textPrimary placeholder-bolt-elements-textTertiary bg-transparent`}
                        onDrop={handleAssetDrop}
                        onDragOver={handleAssetDragOver}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            if (event.shiftKey) {
                              return;
                            }

                            event.preventDefault();

                            sendMessage?.(event);
                          }
                        }}
                        value={input}
                        onChange={(event) => {
                          handleInputChange?.(event);
                        }}
                        onInput={(event) => {
                          const textarea = event.currentTarget;
                          textarea.style.height = 'auto';
                          const newHeight = Math.min(textarea.scrollHeight, TEXTAREA_MAX_HEIGHT);
                          textarea.style.height = `${newHeight}px`;
                          textarea.style.overflowY = textarea.scrollHeight > TEXTAREA_MAX_HEIGHT ? 'auto' : 'hidden';
                        }}
                        style={{
                          minHeight: TEXTAREA_MIN_HEIGHT,
                        }}
                        placeholder=""
                        translate="no"
                      />
                      {!input && (
                        <AnimatedPlaceholder />
                      )}
                    </div>
                    <ClientOnly>
                      {() => (
                        <SendButton
                          show={input.length > 0 || isStreaming}
                          isStreaming={isStreaming}
                          onClick={(event) => {
                            if (isStreaming) {
                              handleStop?.();
                              return;
                            }

                            sendMessage?.(event);
                          }}
                        />
                      )}
                    </ClientOnly>
                    <div className="flex justify-between text-sm p-4 pt-2">
                      <div className="flex gap-1 items-center">
                      {userId && (
                        <ClientOnly>
                          {() => {
                            const count = useStore(errorCount);
                            
                            return (
                              <>
                                {count > 0 && <BugDetectorButton />}
                                <AttachmentInput
                                  attachments={attachments}
                                  userId={userId}
                                  chatId={chatId}
                                  onAttachmentsChange={onAttachmentsChange}
                                  onUploadProgressChange={onUploadProgressChange}
                                  disabled={isStreaming}
                                />
                                {/* @ Skills button */}
                                <IconButton
                                  title="Insert skill"
                                  disabled={isStreaming}
                                  className={classNames('transition-colors font-bold text-base', {
                                    'text-purple-400': showSkillMention,
                                    'text-bolt-elements-textSecondary hover:text-purple-400': !showSkillMention,
                                  })}
                                  onClick={() => {
                                    setShowSkillMention(!showSkillMention);
                                    setSkillMentionQuery('');
                                    setSkillMentionActiveIndex(0);
                                  }}
                                >
                                  <span className="text-sm font-semibold">@</span>
                                </IconButton>
                                <IconButton
                                  title={isVoiceModeActive ? 'Exit voice mode' : 'Activate voice mode'}
                                  disabled={isStreaming}
                                  className={classNames('transition-colors', {
                                    'text-blue-500 animate-pulse': isVoiceModeActive,
                                    'text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary': !isVoiceModeActive,
                                  })}
                                  onClick={onVoiceModeToggle}
                                >
                                  <div className={classNames('text-xl', isVoiceModeActive ? 'i-ph:waveform-fill' : 'i-ph:waveform')} />
                                </IconButton>
                              </>
                            );
                          }}
                        </ClientOnly>
                      )}
                        {userId && onAutonomousModeToggle && (
                          <IconButton
                            title={autonomousModeEnabled ? 'Disable web research' : 'Enable web research'}
                            disabled={isStreaming}
                            className={classNames('transition-colors', {
                              'text-green-500': autonomousModeEnabled,
                              'text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary': !autonomousModeEnabled,
                            })}
                            onClick={() => onAutonomousModeToggle(!autonomousModeEnabled)}
                          >
                            <div className={classNames('text-xl', autonomousModeEnabled ? 'i-ph:globe-hemisphere-west-fill' : 'i-ph:globe-hemisphere-west')} />
                          </IconButton>
                        )}
                        {userId && on3DWebsiteModeToggle && (
                          <button
                            type="button"
                            title={
                              !is3DWebsiteMode ? 'Enable 3D Website workflow (image → video → site)' :
                              'Disable 3D Website mode'
                            }
                            disabled={isStreaming}
                            onClick={() => {
                              on3DWebsiteModeToggle(!is3DWebsiteMode);
                            }}
                            className={classNames(
                              'relative flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition-all duration-200 border',
                              {
                                'bg-violet-600 border-violet-500 text-white shadow-[0_0_8px_rgba(139,92,246,0.5)]': is3DWebsiteMode,
                                'bg-transparent border-bolt-elements-borderColor text-bolt-elements-textSecondary hover:border-violet-500 hover:text-violet-400': !is3DWebsiteMode,
                                'opacity-50 cursor-not-allowed': isStreaming,
                              }
                            )}
                          >
                            <span className="i-ph:cube-bold text-sm" />
                            3D Website
                            {is3DWebsiteMode && !workflow3dState.panelVisible && workflow3dState.step !== 'idle' && workflow3dState.step !== 'done' && (
                              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-yellow-400 rounded-full animate-pulse border border-bolt-elements-background-depth-2" />
                            )}
                          </button>
                        )}
                        {userId && (
                          <IconButton
                            title="Enhance prompt"
                            disabled={input.length === 0 || enhancingPrompt}
                            className={classNames('transition-colors', {
                              'opacity-100!': enhancingPrompt,
                              'text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary hover:bg-bolt-elements-background-depth-2': !promptEnhanced && !enhancingPrompt,
                              'text-bolt-elements-item-contentAccent! pr-1.5 enabled:hover:bg-bolt-elements-item-backgroundAccent!':
                                promptEnhanced,
                            })}
                            onClick={() => enhancePrompt?.()}
                          >
                            {enhancingPrompt ? (
                              <>
                                <div className="i-svg-spinners:90-ring-with-bg text-bolt-elements-loader-progress text-xl"></div>
                                <div className="ml-1.5">Enhancing prompt...</div>
                              </>
                            ) : (
                              <>
                                <div className="i-bolt:stars text-xl"></div>
                                {promptEnhanced && <div className="ml-1.5">Prompt enhanced</div>}
                              </>
                            )}
                          </IconButton>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              {!chatStarted && (
                <div id="examples" className="relative w-full max-w-xl mx-auto mt-8 flex justify-center" style={{ display: 'none' }}>
                  <div className="flex flex-col space-y-2 [mask-image:linear-gradient(to_bottom,black_0%,transparent_180%)] hover:[mask-image:none]">
                    {EXAMPLE_PROMPTS.map((examplePrompt, index) => {
                      return (
                        <button
                          key={index}
                          onClick={(event) => {
                            sendMessage?.(event, examplePrompt.text);
                          }}
                          className="group flex items-center w-full gap-2 justify-center bg-transparent text-bolt-elements-textTertiary hover:text-bolt-elements-textPrimary transition-theme"
                        >
                          {examplePrompt.text}
                          <div className="i-ph:arrow-bend-down-left" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              
              {/* Video Section - Only show when chat hasn't started */}
              {!chatStarted && (
                <PromotionalVideoSection />
              )}
              
              {/* Auto-scrolling Cards Section with Swiper - Only show when chat hasn't started */}
              {!chatStarted && (() => {
                // Configure your showcase websites here
                const showcaseWebsites = [
                  {
                    id: 1,
                    image: 'https://res.cloudinary.com/dtefq2tcg/image/upload/v1778005979/elaric-assets/c3dcb532-b605-4e6c-96dc-aad4202fa706/e7o3zjkoqxkdaedeagjt.png',
                    title: 'E-commerce Store',
                    demoUrl: 'https://nike-website-roan-chi.vercel.app',
                  },
                  {
                    id: 2,
                    image: 'https://res.cloudinary.com/dtefq2tcg/image/upload/v1778005968/elaric-assets/c3dcb532-b605-4e6c-96dc-aad4202fa706/kofpwusznrf4f9p17nwb.png',
                    title: 'Portfolio Website',
                    demoUrl: 'https://user-c3dc-a4d9-1dgo.app.elaric.ai/',
                  },
                  {
                    id: 3,
                    image: 'https://res.cloudinary.com/dtefq2tcg/image/upload/v1778005960/elaric-assets/c3dcb532-b605-4e6c-96dc-aad4202fa706/kvphhsrhkvg8kspqfomm.png',
                    title: 'Business Landing Page',
                    demoUrl: 'https://user-c3dc-0a1c-josk.app.elaric.ai',
                  },
                  {
                    id: 4,
                    image: 'https://res.cloudinary.com/dtefq2tcg/image/upload/v1778005952/elaric-assets/c3dcb532-b605-4e6c-96dc-aad4202fa706/olqy8mbk3i0hca9y7h2s.png',
                    title: 'Restaurant Website',
                    demoUrl: 'https://user-c3dc-230f-tbuw.app.elaric.ai',
                  },
                  {
                    id: 5,
                    image: 'https://res.cloudinary.com/dtefq2tcg/image/upload/v1778005943/elaric-assets/c3dcb532-b605-4e6c-96dc-aad4202fa706/yne3pew0aek3m1h28baa.png',
                    title: 'SaaS Dashboard',
                    demoUrl: 'https://user-c3dc-a5af-fia4.app.elaric.ai/',
                  },
                ];

                // Duplicate for seamless loop
                const allSlides = [...showcaseWebsites, ...showcaseWebsites];

                return (
                  <div className="w-full py-16">
                    <h2 className="text-3xl text-center font-bold text-bolt-elements-textPrimary mb-12 px-6">
                      Websites Created With Our AI
                    </h2>
                    <div className="w-full mx-auto px-4">
                      <Swiper
                        modules={[Autoplay, EffectCoverflow]}
                        effect="coverflow"
                        grabCursor={true}
                        centeredSlides={true}
                        slidesPerView={3}
                        loop={true}
                        speed={1000}
                        autoplay={{
                          delay: 2500,
                          disableOnInteraction: false,
                          pauseOnMouseEnter: true,
                        }}
                        coverflowEffect={{
                          rotate: 0,
                          stretch: 0,
                          depth: 200,
                          modifier: 1,
                          slideShadows: true,
                        }}
                        breakpoints={{
                          320: {
                            slidesPerView: 1,
                            coverflowEffect: {
                              depth: 150,
                              modifier: 1,
                            }
                          },
                          640: {
                            slidesPerView: 2,
                            coverflowEffect: {
                              depth: 180,
                              modifier: 1,
                            }
                          },
                          1024: {
                            slidesPerView: 3,
                            coverflowEffect: {
                              depth: 200,
                              modifier: 1,
                            }
                          }
                        }}
                        className="mySwiper"
                      >
                        {allSlides.map((website, index) => (
                          <SwiperSlide key={`slide-${website.id}-${index}`}>
                            <a
                              href={website.demoUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block relative w-full h-80 rounded-2xl overflow-hidden border-2 border-bolt-elements-borderColor shadow-2xl group cursor-pointer transition-all duration-300"
                            >
                              {/* Template Image */}
                              <img 
                                src={website.image}
                                alt={website.title}
                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-110"
                              />
                              
                              {/* Hover Overlay with Live Demo Badge */}
                              <div className="absolute inset-0 bg-black/70 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
                                <div className="bg-white text-black px-8 py-4 rounded-xl font-bold text-xl shadow-2xl transform transition-transform duration-300 group-hover:scale-110">
                                  🚀 Live Demo
                                </div>
                              </div>
                            </a>
                          </SwiperSlide>
                        ))}
                      </Swiper>
                    </div>
                  </div>
                );
              })()}
              
              {/* FAQ Section - Only show when chat hasn't started */}
              {!chatStarted && (
                <div id="faq-section" className="w-full py-16 px-6">
                  <div className="max-w-4xl mx-auto">
                    <h2 className="text-4xl text-center font-bold text-bolt-elements-textPrimary mb-12">
                      Frequently Asked Questions
                    </h2>
                    <FAQAccordion />
                  </div>
                </div>
              )}
              
              {/* CTA Section - Only show when chat hasn't started */}
              {!chatStarted && (
                <div className="w-full py-20 px-6">
                  <div className="max-w-2xl mx-auto text-center">
                    <h2 className="text-4xl font-bold text-bolt-elements-textPrimary mb-8" style={{ fontFamily: 'Vujahday Script, cursive' }}>
                      Ready to Build Your Website?
                    </h2>
                    <button
                      onClick={() => {
                        if (userId) {
                          // User is logged in, scroll to chat box
                          const introSection = document.getElementById('intro');
                          if (introSection) {
                            introSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }
                          // Focus on textarea after scroll
                          setTimeout(() => {
                            textareaRef?.current?.focus();
                          }, 500);
                        } else {
                          // User not logged in, redirect to sign up
                          window.location.href = '/auth/sign-up';
                        }
                      }}
                      className="px-6 py-3 text-base font-semibold rounded-lg transition-colors duration-200 shadow-lg hover:shadow-xl flex items-center gap-2 mx-auto"
                      style={{ backgroundColor: '#ffffff', color: '#1e3778' }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = '#f0f0f0';
                        e.currentTarget.style.color = '#1e3778';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = '#ffffff';
                        e.currentTarget.style.color = '#1e3778';
                      }}
                    >
                      Get started
                      <span className="i-ph:arrow-right text-lg" />
                    </button>
                  </div>
                </div>
              )}
              
              {/* Footer - Only show when chat hasn't started */}
              {!chatStarted && (
                <footer className="w-full bg-bolt-elements-background-depth-1 text-bolt-elements-textPrimary py-12 px-6 border-t border-bolt-elements-borderColor">
                  <div className="max-w-7xl mx-auto">
                    <div className="grid grid-cols-1 md:grid-cols-5 gap-8 mb-8">
                      {/* Logo Section */}
                      <div className="flex flex-col items-start">
                        <img 
                          src={isDarkTheme ? "/elariclogo.png?v=dark" : "/elaric-light.png?v=light"} 
                          alt="Elaric Logo" 
                          className="h-34 w-auto mb-4 transition-opacity duration-300"
                        />
                      </div>
                      
                      {/* Company Section */}
                      <div>
                        <h3 className="text-lg font-semibold mb-4 text-bolt-elements-textPrimary">Company</h3>
                        <ul className="space-y-2">
                          <li>
                            <a href="#faq-section" onClick={(e) => {
                              e.preventDefault();
                              const faqSection = document.getElementById('faq-section');
                              if (faqSection) {
                                faqSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              }
                            }} className="text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors cursor-pointer">
                              FAQ
                            </a>
                          </li>
                        </ul>
                      </div>
                      
                      {/* Product Section */}
                      <div>
                        <h3 className="text-lg font-semibold mb-4 text-bolt-elements-textPrimary">Product</h3>
                        <ul className="space-y-2">
                          <li>
                            <a href="/pricing" className="text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors">
                              Pricing
                            </a>
                          </li>
                        </ul>
                      </div>
                      
                      {/* Follow Us Section */}
                      <div>
                        <h3 className="text-lg font-semibold mb-4 text-bolt-elements-textPrimary">Follow Us</h3>
                        <div className="flex gap-4">
                          <a 
                            href="https://www.linkedin.com/company/elaric/" 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors"
                          >
                            <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                              <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/>
                            </svg>
                          </a>
                          <a 
                            href="https://www.facebook.com/profile.php?id=61577974927503" 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors"
                          >
                            <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                              <path d="M9 8h-3v4h3v12h5v-12h3.642l.358-4h-4v-1.667c0-.955.192-1.333 1.115-1.333h2.885v-5h-3.808c-3.596 0-5.192 1.583-5.192 4.615v3.385z"/>
                            </svg>
                          </a>
                          <a 
                            href="https://www.instagram.com/elaricai" 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors"
                          >
                            <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                              <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
                            </svg>
                          </a>
                        </div>
                      </div>
                      
                      {/* Contact Section */}
                      <div>
                        <h3 className="text-lg font-semibold mb-4 text-bolt-elements-textPrimary">Contact</h3>
                        <div className="flex flex-col gap-0.5">
                          <a href="mailto:alokver19@gmail.com" className="text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors text-sm">
                            contact@elaric.ai
                          </a>
                        </div>
                      </div>
                    </div>
                    
                    {/* Bottom Section */}
                    <div className="border-t border-bolt-elements-borderColor pt-6 flex flex-col md:flex-row justify-between items-center text-sm text-bolt-elements-textSecondary">
                      <div className="flex gap-6 mb-4 md:mb-0">
                        <a href="/terms" className="hover:text-bolt-elements-textPrimary transition-colors">
                          Terms of Service
                        </a>
                        <a href="/privacy" className="hover:text-bolt-elements-textPrimary transition-colors">
                          Privacy Policy
                        </a>
                      </div>
                      <div>
                        © 2026 Elaric AI LLC
                      </div>
                    </div>
                  </div>
                </footer>
              )}
              
              {/* Auth Required Modal */}
              <AuthRequiredModal isOpen={showAuthModal} onClose={onCloseAuthModal} />
            </div>
          </div>
          </div>
        )}
        {/* Scroll to Bottom Button - Desktop only */}
        {chatStarted && showScrollToBottom && (
          <div className="fixed z-50 hidden md:flex" style={{ left: buttonPosition.left, transform: 'translateX(-50%)', bottom: 'calc(76px + 85px)' }}>
            <button
              onClick={() => {
                console.log('[BUTTON] Scroll to bottom clicked');
                scrollToBottom();
              }}
              className="w-8 h-8 bg-transparent hover:bg-bolt-elements-background-depth-2 border border-bolt-elements-borderColor text-bolt-elements-textPrimary hover:text-bolt-elements-textSecondary transition-all duration-200 rounded-full shadow-sm hover:shadow-md flex items-center justify-center"
              title="Scroll to bottom"
            >
              <div className="i-ph:arrow-down text-sm" />
            </button>
          </div>
        )}
        
        {/* Error Panel */}
        <ClientOnly>
          {() => <ErrorPanel sendMessage={sendMessage} />}
        </ClientOnly>
        </div>
      </>
    );
  },
);