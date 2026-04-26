/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import StartScreen from './components/StartScreen';
import Canvas from './components/Canvas';
import WardrobePanel from './components/WardrobeModal';
import OutfitStack from './components/OutfitStack';
import AppSettings from './components/AppSettings';
import { generateModelImage, generateVirtualTryOnImage, generatePoseVariation, evaluateGarmentMatch, tweakImage } from './services/geminiService';
import { OutfitLayer, WardrobeItem } from './types';
import { ChevronDownIcon, ChevronUpIcon } from './components/icons';
import { defaultWardrobe } from './wardrobe';
import Footer from './components/Footer';
import { getFriendlyErrorMessage } from './lib/utils';
import Spinner from './components/Spinner';

const POSE_INSTRUCTIONS = [
  "Smiling at camera, hands on hips",
  "Ready for school, standing tall",
  "Doing a happy dance",
  "Jumping for joy!",
  "Walking like a superhero",
  "Leaning back, super cool",
];

const useMediaQuery = (query: string): boolean => {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);

  useEffect(() => {
    const mediaQueryList = window.matchMedia(query);
    const listener = (event: MediaQueryListEvent) => setMatches(event.matches);

    // DEPRECATED: mediaQueryList.addListener(listener);
    mediaQueryList.addEventListener('change', listener);
    
    // Check again on mount in case it changed between initial state and effect runs
    if (mediaQueryList.matches !== matches) {
      setMatches(mediaQueryList.matches);
    }

    return () => {
      // DEPRECATED: mediaQueryList.removeListener(listener);
      mediaQueryList.removeEventListener('change', listener);
    };
  }, [query, matches]);

  return matches;
};


const App: React.FC = () => {
  const [modelImageUrl, setModelImageUrl] = useState<string | null>(null);
  const [outfitHistory, setOutfitHistory] = useState<OutfitLayer[]>([]);
  const [currentOutfitIndex, setCurrentOutfitIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [currentPoseIndex, setCurrentPoseIndex] = useState(0);
  const [isSheetCollapsed, setIsSheetCollapsed] = useState(false);
  const [wardrobe, setWardrobe] = useState<WardrobeItem[]>(defaultWardrobe);
  const isMobile = useMediaQuery('(max-width: 767px)');

  const activeOutfitLayers = useMemo(() => 
    outfitHistory.slice(0, currentOutfitIndex + 1), 
    [outfitHistory, currentOutfitIndex]
  );
  
  const activeGarmentIds = useMemo(() => 
    activeOutfitLayers.map(layer => layer.garment?.id).filter(Boolean) as string[], 
    [activeOutfitLayers]
  );
  
  const displayImageUrl = useMemo(() => {
    if (outfitHistory.length === 0) return modelImageUrl;
    const currentLayer = outfitHistory[currentOutfitIndex];
    if (!currentLayer) return modelImageUrl;

    const poseInstruction = POSE_INSTRUCTIONS[currentPoseIndex];
    // Return the image for the current pose, or fallback to the first available image for the current layer.
    // This ensures an image is shown even while a new pose is generating.
    return currentLayer.poseImages[poseInstruction] ?? Object.values(currentLayer.poseImages)[0];
  }, [outfitHistory, currentOutfitIndex, currentPoseIndex, modelImageUrl]);

  const availablePoseKeys = useMemo(() => {
    if (outfitHistory.length === 0) return [];
    const currentLayer = outfitHistory[currentOutfitIndex];
    return currentLayer ? Object.keys(currentLayer.poseImages) : [];
  }, [outfitHistory, currentOutfitIndex]);

  const handleInitialGenerate = useCallback(async (kidFile: File, garmentFile: File, description?: string, promptOverride?: string) => {
    setError(null);
    setIsLoading(true);

    try {
      setLoadingMessage("Prepping your model...");
      // Step 1: Create the kid's model image
      const modelUrl = await generateModelImage(kidFile);
      
      // Step 2: Apply the first garment
      setLoadingMessage("Fitting the outfit...");
      const tryOnUrl = await generateVirtualTryOnImage(modelUrl, garmentFile, description, promptOverride);
      
      // Step 3: Evaluate Match Quality
      const matchScore = await evaluateGarmentMatch(tryOnUrl, garmentFile);
      
      const garmentInfo: WardrobeItem = {
        id: `custom-${Date.now()}`,
        name: garmentFile.name,
        url: URL.createObjectURL(garmentFile),
        description: description // Store description in wardrobe item
      };

      setModelImageUrl(modelUrl);
      
      const baseLayer: OutfitLayer = {
        garment: null,
        poseImages: { [POSE_INSTRUCTIONS[0]]: modelUrl },
        matchScores: { [POSE_INSTRUCTIONS[0]]: 100 }
      };

      const tryOnLayer: OutfitLayer = {
        garment: garmentInfo,
        poseImages: { [POSE_INSTRUCTIONS[0]]: tryOnUrl },
        matchScores: { [POSE_INSTRUCTIONS[0]]: matchScore }
      };

      setOutfitHistory([baseLayer, tryOnLayer]);
      setCurrentOutfitIndex(1);
      
      setWardrobe(prev => [...prev, garmentInfo]);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, 'Failed to generate initial try-on'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleStartOver = () => {
    setModelImageUrl(null);
    setOutfitHistory([]);
    setCurrentOutfitIndex(0);
    setIsLoading(false);
    setLoadingMessage('');
    setError(null);
    setCurrentPoseIndex(0);
    setIsSheetCollapsed(false);
    setWardrobe(defaultWardrobe);
  };

  const handleGarmentSelect = useCallback(async (garmentFile: File, garmentInfo: WardrobeItem, promptOverride?: string) => {
    if (!displayImageUrl || isLoading) return;

    // Caching: Check if we are re-applying a previously generated layer
    const nextLayer = outfitHistory[currentOutfitIndex + 1];
    if (nextLayer && nextLayer.garment?.id === garmentInfo.id && !promptOverride) {
        setCurrentOutfitIndex(prev => prev + 1);
        setCurrentPoseIndex(0); // Reset pose when changing layer
        return;
    }

    setError(null);
    setIsLoading(true);
    setLoadingMessage(`Adding ${garmentInfo.name}...`);

    try {
      const newImageUrl = await generateVirtualTryOnImage(displayImageUrl, garmentFile, garmentInfo.description, promptOverride);
      const matchScore = await evaluateGarmentMatch(newImageUrl, garmentFile);
      const currentPoseInstruction = POSE_INSTRUCTIONS[currentPoseIndex];
      
      const newLayer: OutfitLayer = { 
        garment: garmentInfo, 
        poseImages: { [currentPoseInstruction]: newImageUrl },
        matchScores: { [currentPoseInstruction]: matchScore }
      };

      setOutfitHistory(prevHistory => {
        // Cut the history at the current point before adding the new layer
        const newHistory = prevHistory.slice(0, currentOutfitIndex + 1);
        return [...newHistory, newLayer];
      });
      setCurrentOutfitIndex(prev => prev + 1);
      
      // Add to personal wardrobe if it's not already there
      setWardrobe(prev => {
        if (prev.find(item => item.id === garmentInfo.id)) {
            return prev;
        }
        return [...prev, garmentInfo];
      });
    } catch (err) {
      setError(getFriendlyErrorMessage(err, 'Failed to apply garment'));
    } finally {
      setIsLoading(false);
      setLoadingMessage('');
    }
  }, [displayImageUrl, isLoading, currentPoseIndex, outfitHistory, currentOutfitIndex]);

  const handleCustomGarmentUpload = useCallback((file: File, description?: string, promptOverride?: string) => {
    const customGarmentInfo: WardrobeItem = {
      id: `custom-${Date.now()}`,
      name: file.name,
      url: URL.createObjectURL(file),
      description: description
    };
    handleGarmentSelect(file, customGarmentInfo, promptOverride);
  }, [handleGarmentSelect]);

  const handleRemoveLastGarment = () => {
    if (currentOutfitIndex > 0) {
      setCurrentOutfitIndex(prevIndex => prevIndex - 1);
      setCurrentPoseIndex(0); // Reset pose to default when removing a layer
    }
  };
  
  const handlePoseSelect = useCallback(async (newIndex: number) => {
    if (isLoading || outfitHistory.length === 0 || newIndex === currentPoseIndex) return;
    
    const poseInstruction = POSE_INSTRUCTIONS[newIndex];
    const currentLayer = outfitHistory[currentOutfitIndex];

    // If pose already exists, just update the index to show it.
    if (currentLayer.poseImages[poseInstruction]) {
      setCurrentPoseIndex(newIndex);
      return;
    }

    // Pose doesn't exist, so generate it.
    // Use an existing image from the current layer as the base.
    const baseImageForPoseChange = Object.values(currentLayer.poseImages)[0];
    if (!baseImageForPoseChange) return; // Should not happen

    setError(null);
    setIsLoading(true);
    setLoadingMessage(`Changing pose...`);
    
    const prevPoseIndex = currentPoseIndex;
    // Optimistically update the pose index so the pose name changes in the UI
    setCurrentPoseIndex(newIndex);

    try {
      const newImageUrl = await generatePoseVariation(baseImageForPoseChange, poseInstruction);
      
      // Evaluate match even in new pose
      let matchScore = 100;
      if (currentLayer.garment) {
        matchScore = await evaluateGarmentMatch(newImageUrl, currentLayer.garment.url);
      }

      setOutfitHistory(prevHistory => {
        const newHistory = [...prevHistory];
        const updatedLayer = newHistory[currentOutfitIndex];
        updatedLayer.poseImages[poseInstruction] = newImageUrl;
        updatedLayer.matchScores[poseInstruction] = matchScore;
        return newHistory;
      });
    } catch (err) {
      setError(getFriendlyErrorMessage(err, 'Failed to change pose'));
      // Revert pose index on failure
      setCurrentPoseIndex(prevPoseIndex);
    } finally {
      setIsLoading(false);
      setLoadingMessage('');
    }
  }, [currentPoseIndex, outfitHistory, isLoading, currentOutfitIndex]);
  
  const handleRegenerate = useCallback(async (promptOverride?: string) => {
    if (isLoading || outfitHistory.length === 0) return;
    
    const currentLayer = outfitHistory[currentOutfitIndex];
    const poseInstruction = POSE_INSTRUCTIONS[currentPoseIndex];
    
    // We can only regenerate if there's a garment to re-apply
    if (!currentLayer.garment) return;

    setError(null);
    setIsLoading(true);
    setLoadingMessage(`Perfecting the ${currentLayer.garment.name}...`);

    try {
        // We re-generate from the layer underneath
        const baseLayer = outfitHistory[currentOutfitIndex - 1];
        const baseImageUrl = baseLayer.poseImages[poseInstruction] ?? Object.values(baseLayer.poseImages)[0];
        
        // Use the garment URL or search for the file if we were to support it, 
        // but for now we can fetch the image from URL or assume the service handles data URLs
        const newImageUrl = await generateVirtualTryOnImage(baseImageUrl, currentLayer.garment.url, currentLayer.garment.description, promptOverride);
        const matchScore = await evaluateGarmentMatch(newImageUrl, currentLayer.garment.url);

        setOutfitHistory(prevHistory => {
            const newHistory = [...prevHistory];
            const updatedLayer = { ...newHistory[currentOutfitIndex] };
            updatedLayer.poseImages[poseInstruction] = newImageUrl;
            updatedLayer.matchScores[poseInstruction] = matchScore;
            newHistory[currentOutfitIndex] = updatedLayer;
            return newHistory;
        });
    } catch (err) {
        setError(getFriendlyErrorMessage(err, 'Failed to regenerate'));
    } finally {
        setIsLoading(false);
        setLoadingMessage('');
    }
  }, [isLoading, outfitHistory, currentOutfitIndex, currentPoseIndex]);

  const handleUndo = useCallback(() => {
    if (currentOutfitIndex > 0) { // Allow undoing back to the blank kid model
      setCurrentOutfitIndex(prev => prev - 1);
      setOutfitHistory(prev => prev.slice(0, -1));
    }
  }, [currentOutfitIndex]);

  const handleTweak = useCallback(async (prompt: string) => {
    if (isLoading || outfitHistory.length === 0) return;
    
    const currentLayer = outfitHistory[currentOutfitIndex];
    const poseInstruction = POSE_INSTRUCTIONS[currentPoseIndex];
    const currentImageUrl = currentLayer.poseImages[poseInstruction];
    
    if (!currentImageUrl) return;
    
    setIsLoading(true);
    setLoadingMessage(`Tweaking image: "${prompt}"...`);
    setError(null);
    
    try {
        const tweakedUrl = await tweakImage(currentImageUrl, prompt);
        
        // Add new history item that preserves the garment info but uses the tweaked image
        setOutfitHistory(prev => [
            ...prev,
            {
                ...currentLayer,
                poseImages: {
                    ...currentLayer.poseImages,
                    [poseInstruction]: tweakedUrl
                },
                // We keep the old match scores but we could also evaluate the new one.
                // For a minor tweak, the score is likely similar.
            }
        ]);
        setCurrentOutfitIndex(prev => prev + 1);
    } catch (err) {
        console.error("Tweak failed:", err);
        setError(getFriendlyErrorMessage(err));
    } finally {
        setIsLoading(false);
    }
  }, [isLoading, outfitHistory, currentOutfitIndex, currentPoseIndex]);

  const currentMatchScore = useMemo(() => {
    if (outfitHistory.length <= currentOutfitIndex) return 100;
    const currentLayer = outfitHistory[currentOutfitIndex];
    const poseInstruction = POSE_INSTRUCTIONS[currentPoseIndex];
    return currentLayer.matchScores[poseInstruction] ?? 100;
  }, [outfitHistory, currentOutfitIndex, currentPoseIndex]);

  const showMatchScore = currentOutfitIndex > 0;

  const viewVariants = {
    initial: { opacity: 0, y: 15 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -15 },
  };

  return (
    <div className="font-sans">
      <AppSettings />
      <AnimatePresence mode="wait">
        {!modelImageUrl ? (
          <motion.div
            key="start-screen"
            className="w-screen min-h-screen flex items-start sm:items-center justify-center bg-gray-50 p-4 pb-20"
            variants={viewVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={{ duration: 0.5, ease: 'easeInOut' }}
          >
            <StartScreen 
              onGenerate={handleInitialGenerate} 
              isGenerating={isLoading} 
              error={error} 
            />
          </motion.div>
        ) : (
          <motion.div
            key="main-app"
            className="relative flex flex-col h-screen bg-white overflow-hidden"
            variants={viewVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={{ duration: 0.5, ease: 'easeInOut' }}
          >
            <main className="flex-grow relative flex flex-col md:flex-row overflow-hidden">
              <div className="w-full h-full flex-grow flex items-center justify-center bg-white pb-16 relative">
                <Canvas 
                  displayImageUrl={displayImageUrl}
                  onStartOver={handleStartOver}
                  onGarmentUpload={handleCustomGarmentUpload}
                  isLoading={isLoading}
                  loadingMessage={loadingMessage}
                  onSelectPose={handlePoseSelect}
                  poseInstructions={POSE_INSTRUCTIONS}
                  currentPoseIndex={currentPoseIndex}
                  availablePoseKeys={availablePoseKeys}
                  matchScore={currentMatchScore}
                  showMatchScore={showMatchScore}
                  onRegenerate={handleRegenerate}
                  onUndo={handleUndo}
                  canUndo={currentOutfitIndex > 0}
                  onTweak={handleTweak}
                  outfitHistory={outfitHistory}
                  currentOutfitIndex={currentOutfitIndex}
                />
              </div>

              <aside 
                className={`absolute md:relative md:flex-shrink-0 bottom-0 right-0 h-auto md:h-full w-full md:w-1/3 md:max-w-sm bg-white/80 backdrop-blur-md flex flex-col border-t md:border-t-0 md:border-l border-gray-200/60 transition-transform duration-500 ease-in-out ${isSheetCollapsed ? 'translate-y-[calc(100%-4.5rem)]' : 'translate-y-0'} md:translate-y-0`}
                style={{ transitionProperty: 'transform' }}
              >
                  <button 
                    onClick={() => setIsSheetCollapsed(!isSheetCollapsed)} 
                    className="md:hidden w-full h-8 flex items-center justify-center bg-gray-100/50"
                    aria-label={isSheetCollapsed ? 'Expand panel' : 'Collapse panel'}
                  >
                    {isSheetCollapsed ? <ChevronUpIcon className="w-6 h-6 text-gray-500" /> : <ChevronDownIcon className="w-6 h-6 text-gray-500" />}
                  </button>
                  <div className="p-4 md:p-6 pb-20 overflow-y-auto flex-grow flex flex-col gap-8">
                    {error && (
                      <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4 mb-4 rounded-md" role="alert">
                        <p className="font-bold">Error</p>
                        <p>{error}</p>
                      </div>
                    )}
                    <OutfitStack 
                      outfitHistory={activeOutfitLayers}
                      onRemoveLastGarment={handleRemoveLastGarment}
                    />
                    <WardrobePanel
                      onGarmentSelect={handleGarmentSelect}
                      activeGarmentIds={activeGarmentIds}
                      isLoading={isLoading}
                      wardrobe={wardrobe}
                    />
                  </div>
              </aside>
            </main>
            <AnimatePresence>
              {isLoading && isMobile && (
                <motion.div
                  className="fixed inset-0 bg-white/80 backdrop-blur-md flex flex-col items-center justify-center z-50"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  <Spinner />
                  {loadingMessage && (
                    <p className="text-lg font-serif text-gray-700 mt-4 text-center px-4">{loadingMessage}</p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
      <Footer isOnDressingScreen={!!modelImageUrl} />
    </div>
  );
};

export default App;