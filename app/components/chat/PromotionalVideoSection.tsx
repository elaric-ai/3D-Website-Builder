import React, { useRef } from 'react';

interface PromotionalVideoSectionProps {
  videoUrl?: string;
  thumbnailUrl?: string;
}

export function PromotionalVideoSection({
  videoUrl = 'https://res.cloudinary.com/dtefq2tcg/video/upload/v1778004998/elaric-assets/c3dcb532-b605-4e6c-96dc-aad4202fa706/n1r1bom45wllgqt8ztwi.mp4',
  thumbnailUrl = 'https://res.cloudinary.com/dtefq2tcg/image/upload/v1778006745/elaric-assets/c3dcb532-b605-4e6c-96dc-aad4202fa706/kswd1dsmqd3wejtnusyh.png',
}: PromotionalVideoSectionProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  return (
    <div className="w-full mb-16" style={{ marginTop: 'calc(50vh - 0.1rem)' }}>
      <div className="px-6">
        <h2 className="text-3xl text-center font-bold text-bolt-elements-textPrimary mb-8">
          Watch Your Store Come to Life
        </h2>
        <div className="relative w-full max-w-6xl mx-auto rounded-2xl overflow-hidden border-2 border-bolt-elements-borderColor bg-bolt-elements-background-depth-2">
          {/* Aspect ratio 2940:1912 (65.03%) */}
          <div className="relative w-full" style={{ paddingBottom: '65.03%' }}>
            <video
              ref={videoRef}
              className="absolute top-0 left-0 w-full h-full"
              controls
              crossOrigin="anonymous"
              poster={thumbnailUrl}
              style={{ backgroundColor: '#000' }}
            >
              <source src={videoUrl} type="video/mp4" />
              Your browser does not support the video tag.
            </video>
          </div>
        </div>
      </div>
    </div>
  );
}
