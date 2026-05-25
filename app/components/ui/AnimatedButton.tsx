import { motion } from 'framer-motion';
import type { HTMLMotionProps } from 'framer-motion';
import { useState } from 'react';

// Updated: Minimal gaps version
interface AnimatedButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  text: string;
  onClick?: () => void;
  className?: string;
  variant?: 'primary' | 'secondary' | 'static';
}

export function AnimatedButton({ 
  text, 
  onClick, 
  className = '',
  variant = 'primary',
  ...props 
}: AnimatedButtonProps) {
  const [isHovered, setIsHovered] = useState(false);
  
  const variantStyles = {
    primary: {
      initial: 'bg-[#94abcd] text-white border-2 border-[#7a92b3]',
      circleBg: 'bg-gradient-to-br from-gray-900 via-gray-800 to-black',
      hoverText: 'text-white',
      arrowColor: 'text-white',
      expandCircle: true,
    },
    secondary: {
      initial: 'bg-[#94abcd] text-white border-2 border-[#7a92b3]',
      circleBg: 'bg-gradient-to-br from-gray-900 via-gray-800 to-black',
      hoverText: 'text-white',
      arrowColor: 'text-white',
      expandCircle: true,
    },
    static: {
      initial: 'bg-gradient-to-br from-gray-900 via-gray-800 to-black text-white border-2 border-gray-700',
      circleBg: 'bg-white',
      hoverText: 'text-white',
      arrowColor: 'text-black',
      expandCircle: false,
    },
  };

  const styles = variantStyles[variant];

  return (
    <motion.button
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`
        relative
        inline-flex items-center justify-center
        ${styles.initial}
        rounded-full
        px-6 py-3
        font-medium text-[15px]
        overflow-hidden
        transition-all duration-300
        hover:border-transparent
        ${className}
      `}
      {...props}
    >
      {/* Expanding circle background - expands width to the left */}
      <span
        className={`
          absolute
          ${styles.circleBg}
          rounded-full
          transition-all duration-[1400ms] ease-in-out
          z-0
        `}
        style={{
          right: '1px',
          top: '1px',
          bottom: '1px',
          width: styles.expandCircle && isHovered ? 'calc(100% - 2px)' : '46px',
          height: 'calc(100% - 2px)',
        }}
      >
        {/* Glossy shine effect overlay */}
        <span 
          className="absolute inset-0 rounded-full bg-gradient-to-br from-white/20 via-white/5 to-transparent opacity-60 pointer-events-none"
        />
        
        {/* Arrow icon inside circle */}
        <span
          className={`
            absolute
            flex items-center justify-center
            ${styles.arrowColor}
            text-lg font-bold
            transition-all duration-[800ms] ease-out
          `}
          style={{
            right: '12px',
            top: '50%',
            transform: isHovered 
              ? 'translateY(-50%) translateY(-3px) rotate(-60deg)' 
              : 'translateY(-50%) rotate(0deg)',
          }}
        >
          →
        </span>
      </span>
      
      {/* Button text */}
      <span className={`relative z-10 transition-colors duration-[1000ms] ${isHovered ? styles.hoverText : ''}`}>
        {text}
      </span>
    </motion.button>
  );
}
