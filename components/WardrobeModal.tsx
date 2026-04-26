/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState } from 'react';
import type { WardrobeItem } from '../types';
import { UploadCloudIcon, CheckCircleIcon, ShirtIcon } from './icons';

interface WardrobePanelProps {
  onGarmentSelect: (garmentFile: File, garmentInfo: WardrobeItem) => void;
  activeGarmentIds: string[];
  isLoading: boolean;
  wardrobe: WardrobeItem[];
}

// Helper to convert image URL to a File object using a canvas to bypass potential CORS issues.
const urlToFile = (url: string, filename: string): Promise<File> => {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.setAttribute('crossOrigin', 'anonymous');

        image.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;

            const ctx = canvas.getContext('2d');
            if (!ctx) {
                return reject(new Error('Could not get canvas context.'));
            }
            ctx.drawImage(image, 0, 0);

            canvas.toBlob((blob) => {
                if (!blob) {
                    return reject(new Error('Canvas toBlob failed.'));
                }
                const mimeType = blob.type || 'image/png';
                const file = new File([blob], filename, { type: mimeType });
                resolve(file);
            }, 'image/png');
        };

        image.onerror = (error) => {
            reject(new Error(`Could not load image from URL for canvas conversion. Error: ${error}`));
        };

        image.src = url;
    });
};

const WardrobePanel: React.FC<WardrobePanelProps> = ({ onGarmentSelect, activeGarmentIds, isLoading, wardrobe }) => {
    const [error, setError] = useState<string | null>(null);

    const handleGarmentClick = async (item: WardrobeItem) => {
        if (isLoading || activeGarmentIds.includes(item.id)) return;
        setError(null);
        try {
            // If the item was from an upload, its URL is a blob URL. We need to fetch it to create a file.
            // If it was a default item, it's a regular URL. This handles both.
            const file = await urlToFile(item.url, item.name);
            onGarmentSelect(file, item);
        } catch (err) {
            const detailedError = `Failed to load wardrobe item. This is often a CORS issue. Check the developer console for details.`;
            setError(detailedError);
            console.error(`[CORS Check] Failed to load and convert wardrobe item from URL: ${item.url}. The browser's console should have a specific CORS error message if that's the issue.`, err);
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            if (!file.type.startsWith('image/')) {
                setError('Please select an image file.');
                return;
            }
            const customGarmentInfo: WardrobeItem = {
                id: `custom-${Date.now()}`,
                name: file.name,
                url: URL.createObjectURL(file),
            };
            onGarmentSelect(file, customGarmentInfo);
        }
    };

  return (
    <div className="pt-6 border-t border-indigo-100">
        <h2 className="text-xl font-serif font-bold text-indigo-900 mb-4 flex items-center gap-2">
          <ShirtIcon className="w-5 h-5 text-indigo-500" />
          The KidFit Closet
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <label htmlFor="custom-garment-upload" className={`relative aspect-square border-4 border-dashed border-indigo-400 rounded-2xl flex flex-col items-center justify-center text-indigo-700 bg-white transition-all duration-300 hover:scale-105 ${isLoading ? 'cursor-not-allowed opacity-50' : 'hover:border-indigo-600 hover:bg-indigo-50 cursor-pointer shadow-xl'}`}>
                <div className="bg-indigo-600 p-2 rounded-full mb-2">
                  <UploadCloudIcon className="w-6 h-6 text-white"/>
                </div>
                <span className="text-xs font-black uppercase tracking-tighter text-center">New Outfit</span>
                <input id="custom-garment-upload" type="file" className="hidden" accept="image/png, image/jpeg, image/webp, image/avif, image/heic, image/heif" onChange={handleFileChange} disabled={isLoading}/>
            </label>

            {wardrobe.map((item) => {
            const isActive = activeGarmentIds.includes(item.id);
            return (
                <button
                key={item.id}
                onClick={() => handleGarmentClick(item)}
                disabled={isLoading || isActive}
                className="relative aspect-square border-2 border-indigo-50 rounded-2xl overflow-hidden transition-all duration-300 hover:scale-105 hover:border-indigo-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-400 group disabled:opacity-60 disabled:cursor-not-allowed shadow-sm md:shadow-md"
                aria-label={`Select ${item.name}`}
                >
                <img src={item.url} alt={item.name} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-indigo-900/40 flex items-end justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <p className="text-white text-[10px] font-bold text-center w-full bg-indigo-900/60 py-1">{item.name}</p>
                </div>
                {isActive && (
                    <div className="absolute inset-0 bg-indigo-600/60 flex items-center justify-center backdrop-blur-[1px]">
                        <CheckCircleIcon className="w-10 h-10 text-white drop-shadow-lg" />
                    </div>
                )}
                </button>
            );
            })}
        </div>
        {wardrobe.length === 0 && (
             <p className="text-center text-sm text-gray-400 mt-4">Add your own clothes to the closet!</p>
        )}
        {error && <p className="text-red-500 text-xs mt-4 bg-red-50 p-2 rounded-lg border border-red-100">{error}</p>}
    </div>
  );
};

export default WardrobePanel;