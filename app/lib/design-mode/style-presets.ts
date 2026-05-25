/**
 * Style Presets for Design Mode
 * 
 * Quick-apply common style combinations for different element types
 */

export interface StylePreset {
  name: string;
  description: string;
  classes: string;
  category: 'button' | 'card' | 'text' | 'input' | 'container';
}

export const stylePresets: StylePreset[] = [
  // Button Presets
  {
    name: 'Primary Button',
    description: 'Blue button with hover effect',
    classes: 'bg-blue-500 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-600 transition-colors',
    category: 'button'
  },
  {
    name: 'Secondary Button',
    description: 'Gray button with hover effect',
    classes: 'bg-gray-200 text-gray-800 px-4 py-2 rounded-lg font-medium hover:bg-gray-300 transition-colors',
    category: 'button'
  },
  {
    name: 'Outline Button',
    description: 'Bordered button with hover effect',
    classes: 'border-2 border-blue-500 text-blue-500 px-4 py-2 rounded-lg font-medium hover:bg-blue-50 transition-colors',
    category: 'button'
  },
  {
    name: 'Danger Button',
    description: 'Red button for destructive actions',
    classes: 'bg-red-500 text-white px-4 py-2 rounded-lg font-medium hover:bg-red-600 transition-colors',
    category: 'button'
  },
  {
    name: 'Success Button',
    description: 'Green button for positive actions',
    classes: 'bg-green-500 text-white px-4 py-2 rounded-lg font-medium hover:bg-green-600 transition-colors',
    category: 'button'
  },

  // Card Presets
  {
    name: 'Simple Card',
    description: 'Basic card with shadow',
    classes: 'bg-white rounded-lg shadow-md p-6',
    category: 'card'
  },
  {
    name: 'Elevated Card',
    description: 'Card with larger shadow',
    classes: 'bg-white rounded-xl shadow-lg p-8',
    category: 'card'
  },
  {
    name: 'Bordered Card',
    description: 'Card with border instead of shadow',
    classes: 'bg-white rounded-lg border-2 border-gray-200 p-6',
    category: 'card'
  },
  {
    name: 'Hover Card',
    description: 'Card with hover effect',
    classes: 'bg-white rounded-lg shadow-md p-6 hover:shadow-xl transition-shadow cursor-pointer',
    category: 'card'
  },

  // Text Presets
  {
    name: 'Heading',
    description: 'Large bold heading',
    classes: 'text-3xl font-bold text-gray-900',
    category: 'text'
  },
  {
    name: 'Subheading',
    description: 'Medium semibold heading',
    classes: 'text-xl font-semibold text-gray-700',
    category: 'text'
  },
  {
    name: 'Body Text',
    description: 'Regular body text',
    classes: 'text-base text-gray-600',
    category: 'text'
  },
  {
    name: 'Caption',
    description: 'Small secondary text',
    classes: 'text-sm text-gray-500',
    category: 'text'
  },
  {
    name: 'Link',
    description: 'Clickable link with hover',
    classes: 'text-blue-500 hover:text-blue-700 underline cursor-pointer',
    category: 'text'
  },

  // Input Presets
  {
    name: 'Text Input',
    description: 'Standard text input field',
    classes: 'px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500',
    category: 'input'
  },
  {
    name: 'Search Input',
    description: 'Input with search styling',
    classes: 'px-4 py-2 pl-10 border border-gray-300 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500',
    category: 'input'
  },
  {
    name: 'Error Input',
    description: 'Input with error state',
    classes: 'px-4 py-2 border-2 border-red-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500',
    category: 'input'
  },

  // Container Presets
  {
    name: 'Flex Row',
    description: 'Horizontal flex container',
    classes: 'flex flex-row items-center gap-4',
    category: 'container'
  },
  {
    name: 'Flex Column',
    description: 'Vertical flex container',
    classes: 'flex flex-col gap-4',
    category: 'container'
  },
  {
    name: 'Centered Container',
    description: 'Center content horizontally and vertically',
    classes: 'flex items-center justify-center',
    category: 'container'
  },
  {
    name: 'Grid 2 Columns',
    description: 'Two column grid layout',
    classes: 'grid grid-cols-2 gap-4',
    category: 'container'
  },
  {
    name: 'Grid 3 Columns',
    description: 'Three column grid layout',
    classes: 'grid grid-cols-3 gap-4',
    category: 'container'
  }
];

/**
 * Get presets for a specific element type
 */
export function getPresetsForElement(elementType: string): StylePreset[] {
  // Map element types to categories
  const categoryMap: Record<string, StylePreset['category'][]> = {
    'button': ['button'],
    'a': ['button', 'text'],
    'div': ['card', 'container'],
    'section': ['card', 'container'],
    'article': ['card'],
    'h1': ['text'],
    'h2': ['text'],
    'h3': ['text'],
    'h4': ['text'],
    'h5': ['text'],
    'h6': ['text'],
    'p': ['text'],
    'span': ['text'],
    'input': ['input'],
    'textarea': ['input']
  };

  const categories = categoryMap[elementType.toLowerCase()] || ['container'];
  
  return stylePresets.filter(preset => 
    categories.includes(preset.category)
  );
}

/**
 * Get all preset categories
 */
export function getPresetCategories(): StylePreset['category'][] {
  return ['button', 'card', 'text', 'input', 'container'];
}

/**
 * Get presets by category
 */
export function getPresetsByCategory(category: StylePreset['category']): StylePreset[] {
  return stylePresets.filter(preset => preset.category === category);
}
