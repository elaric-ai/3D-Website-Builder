import { AnimatePresence, cubicBezier, motion } from 'framer-motion';
import { classNames } from '~/utils/classNames';

interface SendButtonProps {
  show: boolean;
  isStreaming?: boolean;
  onClick?: (event: React.MouseEvent<HTMLButtonElement, MouseEvent>) => void;
}

const customEasingFn = cubicBezier(0.4, 0, 0.2, 1);

export function SendButton({ show, isStreaming, onClick }: SendButtonProps) {
  return (
    <motion.button
      className={classNames(
        'absolute flex justify-center items-center bottom-[18px] right-[18px] p-2 color-white rounded-full w-[38px] h-[38px] transition-all duration-200',
        {
          'hover:brightness-110 cursor-pointer': show,
          'cursor-not-allowed opacity-40': !show,
        }
      )}
      style={{
        background: show
          ? 'linear-gradient(135deg, #3b6fd4 0%, #1e3a6e 60%, #162d5a 100%)'
          : 'linear-gradient(135deg, #2a3a52 0%, #1a2535 100%)',
      }}
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      disabled={!show}
      onClick={(event) => {
        event.preventDefault();
        if (show) {
          onClick?.(event);
        }
      }}
    >
      <div className="text-xl">
        {!isStreaming ? <div className="i-ph:arrow-up-bold"></div> : <div className="i-ph:stop-circle-bold"></div>}
      </div>
    </motion.button>
  );
}
