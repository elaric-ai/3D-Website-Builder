import type { LoaderFunctionArgs } from '@remix-run/cloudflare';
import { useLoaderData, useNavigate } from '@remix-run/react';
import { useEffect } from 'react';

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const videoId = url.searchParams.get('v') || '9WARp1lDWLY';
  
  return { videoId };
}

export default function WatchPage() {
  const { videoId } = useLoaderData<typeof loader>();
  const navigate = useNavigate();

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        navigate('/', { replace: true });
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('keydown', handleEscape);
    };
  }, [navigate]);

  const handleClose = () => {
    navigate('/', { replace: true });
  };

  return (
    <div className="fixed inset-0 bg-black z-50 flex flex-col">
      {/* Header with close button */}
      <div className="flex justify-between items-center p-4 bg-gray-900">
        <h1 className="text-white text-lg font-semibold">Elaric AI Demo</h1>
        <button
          onClick={handleClose}
          className="bg-transparent text-white hover:text-gray-300 text-2xl font-bold w-8 h-8 flex items-center justify-center hover:bg-gray-700 hover:bg-opacity-50 transition-colors border-0 outline-none"
        >
          ×
        </button>
      </div>
      
      {/* Video container */}
      <div className="flex-1 relative">
        <iframe
          key={videoId} // Add key to force re-render if videoId changes
          src={`https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`}
          title="Video Player"
          className="w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      </div>
    </div>
  );
}