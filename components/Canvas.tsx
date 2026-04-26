/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState } from 'react';
import { RotateCcwIcon, ChevronLeftIcon, ChevronRightIcon, UploadCloudIcon, DownloadIcon, Undo2Icon, SparklesIcon, SendIcon, XIcon } from './icons';
import { getTryOnPrompt } from '../services/geminiService';
import { OutfitLayer } from '../types';
import Spinner from './Spinner';
import { AnimatePresence, motion } from 'framer-motion';

interface CanvasProps {
  displayImageUrl: string | null;
  onStartOver: () => void;
  onGarmentUpload: (file: File, description?: string, promptOverride?: string) => void;
  isLoading: boolean;
  loadingMessage: string;
  onSelectPose: (index: number) => void;
  poseInstructions: string[];
  currentPoseIndex: number;
  availablePoseKeys: string[];
  matchScore: number;
  showMatchScore: boolean;
  onRegenerate: (promptOverride?: string) => void;
  onUndo: () => void;
  canUndo: boolean;
  onTweak: (prompt: string) => void;
  outfitHistory: OutfitLayer[];
  currentOutfitIndex: number;
}

const Canvas: React.FC<CanvasProps> = ({ 
  displayImageUrl, 
  onStartOver, 
  onGarmentUpload, 
  isLoading, 
  loadingMessage, 
  onSelectPose, 
  poseInstructions, 
  currentPoseIndex, 
  availablePoseKeys,
  matchScore,
  showMatchScore,
  onRegenerate,
  onUndo,
  canUndo,
  onTweak,
  outfitHistory,
  currentOutfitIndex
}) => {
  const [isPoseMenuOpen, setIsPoseMenuOpen] = useState(false);
  const [isTweakOpen, setIsTweakOpen] = useState(false);
  const [tweakValue, setTweakValue] = useState("");
  const [outfitDescription, setOutfitDescription] = useState("");
  const [isDescriptionOpen, setIsDescriptionOpen] = useState(false);
  const [advanceMode, setAdvanceMode] = useState(false);
  const [showPromptReview, setShowPromptReview] = useState(false);
  const [editedPrompt, setEditedPrompt] = useState("");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [isEditingCurrentRequest, setIsEditingCurrentRequest] = useState(false);
  
  const handleDownload = () => {
    if (!displayImageUrl) return;
    const link = document.createElement('a');
    link.href = displayImageUrl;
    link.download = `kid-tryon-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  
  const handleTweakSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tweakValue.trim() || isLoading) return;
    onTweak(tweakValue);
    setTweakValue("");
    setIsTweakOpen(false);
  };

  const handleReviewCurrentPrompt = () => {
    // Get description of current garment
    const currentLayer = outfitHistory[currentOutfitIndex];
    const desc = currentLayer?.garment?.description || "";
    setEditedPrompt(getTryOnPrompt(desc));
    setIsEditingCurrentRequest(true);
    setShowPromptReview(true);
  };
  
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (advanceMode) {
          setPendingFile(file);
          setEditedPrompt(getTryOnPrompt(outfitDescription.trim()));
          setIsEditingCurrentRequest(false);
          setShowPromptReview(true);
      } else {
          onGarmentUpload(file, outfitDescription.trim());
          setOutfitDescription("");
          setIsDescriptionOpen(false);
      }
    }
  };

  const handleApplyAdvancePrompt = () => {
      if (isEditingCurrentRequest) {
          onRegenerate(editedPrompt);
          setShowPromptReview(false);
      } else if (pendingFile) {
          onGarmentUpload(pendingFile, outfitDescription.trim(), editedPrompt);
          setPendingFile(null);
          setOutfitDescription("");
          setIsDescriptionOpen(false);
          setShowPromptReview(false);
      }
  };
  
  const handlePreviousPose = () => {
    if (isLoading || availablePoseKeys.length <= 1) return;

    const currentPoseInstruction = poseInstructions[currentPoseIndex];
    const currentIndexInAvailable = availablePoseKeys.indexOf(currentPoseInstruction);
    
    // Fallback if current pose not in available list (shouldn't happen)
    if (currentIndexInAvailable === -1) {
        onSelectPose((currentPoseIndex - 1 + poseInstructions.length) % poseInstructions.length);
        return;
    }

    const prevIndexInAvailable = (currentIndexInAvailable - 1 + availablePoseKeys.length) % availablePoseKeys.length;
    const prevPoseInstruction = availablePoseKeys[prevIndexInAvailable];
    const newGlobalPoseIndex = poseInstructions.indexOf(prevPoseInstruction);
    
    if (newGlobalPoseIndex !== -1) {
        onSelectPose(newGlobalPoseIndex);
    }
  };

  const handleNextPose = () => {
    if (isLoading) return;

    const currentPoseInstruction = poseInstructions[currentPoseIndex];
    const currentIndexInAvailable = availablePoseKeys.indexOf(currentPoseInstruction);

    // Fallback or if there are no generated poses yet
    if (currentIndexInAvailable === -1 || availablePoseKeys.length === 0) {
        onSelectPose((currentPoseIndex + 1) % poseInstructions.length);
        return;
    }
    
    const nextIndexInAvailable = currentIndexInAvailable + 1;
    if (nextIndexInAvailable < availablePoseKeys.length) {
        // There is another generated pose, navigate to it
        const nextPoseInstruction = availablePoseKeys[nextIndexInAvailable];
        const newGlobalPoseIndex = poseInstructions.indexOf(nextPoseInstruction);
        if (newGlobalPoseIndex !== -1) {
            onSelectPose(newGlobalPoseIndex);
        }
    } else {
        // At the end of generated poses, generate the next one from the master list
        const newGlobalPoseIndex = (currentPoseIndex + 1) % poseInstructions.length;
        onSelectPose(newGlobalPoseIndex);
    }
  };
  
  return (
    <div className="w-full h-full flex items-center justify-center p-4 relative animate-zoom-in group">
      {/* Start Over Button */}
      <div className="absolute top-4 left-4 z-30 flex items-center gap-2">
        <button 
            onClick={onStartOver}
            className="flex items-center justify-center text-center bg-white/70 border border-indigo-100 text-indigo-700 font-bold py-2 px-5 rounded-full transition-all duration-200 ease-in-out hover:bg-white hover:border-indigo-300 active:scale-95 text-sm backdrop-blur-sm shadow-sm"
        >
            <RotateCcwIcon className="w-4 h-4 mr-2" />
            Start Over
        </button>

        {canUndo && (
          <button 
              onClick={onUndo}
              disabled={isLoading}
              className="flex items-center justify-center text-center bg-white/70 border border-indigo-100 text-indigo-700 font-bold p-2.5 rounded-full transition-all duration-200 ease-in-out hover:bg-white hover:border-indigo-300 active:scale-95 backdrop-blur-sm shadow-sm disabled:opacity-50"
              title="Undo last outfit"
          >
              <Undo2Icon className="w-5 h-5" />
          </button>
        )}
      </div>
      
      {/* Quality Match Indicator */}
      {displayImageUrl && !isLoading && showMatchScore && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2">
            <div className={`px-4 py-2 rounded-full backdrop-blur-md border shadow-lg flex items-center gap-3 transition-colors ${
              matchScore >= 95 ? 'bg-green-50/80 border-green-200 text-green-700' :
              matchScore >= 85 ? 'bg-yellow-50/80 border-yellow-200 text-yellow-700' :
              'bg-red-50/80 border-red-200 text-red-700'
            }`}>
                <div className="flex flex-col">
                  <span className="text-[10px] items-center font-black uppercase tracking-tighter leading-none">Garment Match</span>
                  <span className="text-sm font-black leading-none">{matchScore}% Accuracy</span>
                </div>
                {matchScore < 100 && (
                  <button 
                    onClick={onRegenerate}
                    className="bg-indigo-600 text-white text-[10px] font-black uppercase px-3 py-1 rounded-lg hover:bg-indigo-700 active:scale-95 transition-all shadow-sm"
                  >
                    Regenerate
                  </button>
                )}
            </div>
            {matchScore < 95 && (
              <p className="text-[10px] text-gray-400 font-medium bg-white/50 px-2 py-0.5 rounded cursor-help" title="Gemini AI is checking if the garment details and colors match your upload.">
                AI suggested a retry for better accuracy
              </p>
            )}
        </div>
      )}

      {/* Action Buttons (Right) */}
      <div className="absolute top-4 right-4 z-30 flex items-center gap-2">
        {displayImageUrl && (
          <button 
              onClick={handleReviewCurrentPrompt}
              className="flex items-center justify-center text-center bg-white/70 border border-indigo-100 text-indigo-400 font-bold p-2.5 rounded-full transition-all duration-200 ease-in-out hover:bg-white hover:text-indigo-600 active:scale-95 backdrop-blur-sm shadow-sm"
              title="Review/Edit Prompt"
              disabled={currentOutfitIndex === 0}
          >
              <SparklesIcon className="w-5 h-5 font-bold" />
          </button>
        )}

        {displayImageUrl && (
          <button 
              onClick={handleDownload}
              className="flex items-center justify-center text-center bg-white/70 border border-indigo-100 text-indigo-700 font-bold p-2.5 rounded-full transition-all duration-200 ease-in-out hover:bg-white hover:border-indigo-300 active:scale-95 backdrop-blur-sm shadow-sm"
              title="Download Image"
          >
              <DownloadIcon className="w-5 h-5" />
          </button>
        )}

        {displayImageUrl && (
            <div className="relative">
                <button 
                    onClick={() => setIsTweakOpen(!isTweakOpen)}
                    disabled={isLoading}
                    className={`flex items-center justify-center text-center font-bold py-2 px-5 rounded-full transition-all duration-200 ease-in-out active:scale-95 text-sm shadow-lg backdrop-blur-sm ${
                        isTweakOpen 
                        ? 'bg-amber-100 text-amber-700 border border-amber-200' 
                        : 'bg-white/90 text-indigo-600 border border-indigo-100 hover:bg-white'
                    }`}
                >
                    <SparklesIcon className={`w-4 h-4 mr-2 ${isTweakOpen ? 'animate-spin-slow' : ''}`} />
                    Tweak Outfit
                </button>

                <AnimatePresence>
                    {isTweakOpen && (
                        <motion.form 
                            onSubmit={handleTweakSubmit}
                            initial={{ opacity: 0, scale: 0.9, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.9, y: 10 }}
                            className="absolute top-full right-0 mt-3 w-72 bg-white rounded-2xl shadow-2xl p-4 border border-indigo-100 z-50 overflow-hidden"
                        >
                            <div className="flex items-center justify-between mb-3">
                                <span className="text-xs font-black uppercase tracking-tighter text-indigo-400">Modify Image</span>
                                <button type="button" onClick={() => setIsTweakOpen(false)}>
                                    <XIcon className="w-4 h-4 text-gray-400 hover:text-gray-600" />
                                </button>
                            </div>
                            <div className="relative">
                                <input 
                                    autoFocus
                                    value={tweakValue}
                                    onChange={(e) => setTweakValue(e.target.value)}
                                    placeholder="e.g., Change color to blue..."
                                    className="w-full bg-indigo-50/50 border border-indigo-100 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 pr-12"
                                />
                                <button 
                                    type="submit"
                                    disabled={!tweakValue.trim() || isLoading}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
                                >
                                    <SendIcon className="w-4 h-4" />
                                </button>
                            </div>
                            <p className="mt-3 text-[10px] text-gray-400 font-medium leading-tight">
                                Describe minor changes (color, length, fit). The AI tries to keep the rest identical.
                            </p>
                        </motion.form>
                    )}
                </AnimatePresence>
            </div>
        )}

        {/* Upload Garment Button */}
        <div className="relative flex items-center gap-2">
            <AnimatePresence>
                {isDescriptionOpen && (
                    <motion.div
                        initial={{ opacity: 0, x: 10, scale: 0.95 }}
                        animate={{ opacity: 1, x: 0, scale: 1 }}
                        exit={{ opacity: 0, x: 10, scale: 0.95 }}
                        className="absolute right-full mr-3 w-64 bg-white rounded-xl shadow-xl p-3 border border-indigo-100 z-50"
                    >
                        <p className="text-[10px] font-black uppercase text-indigo-400 mb-2">Describe Outfit (Optional)</p>
                        <textarea 
                            value={outfitDescription}
                            onChange={(e) => setOutfitDescription(e.target.value)}
                            placeholder="e.g., Red cotton t-shirt with a robot print..."
                            className="w-full bg-indigo-50/30 border border-indigo-100 rounded-lg p-2 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 min-h-[60px] resize-none"
                        />
                        <p className="mt-1 text-[9px] text-gray-400 italic">Helps AI understand complex patterns or colors.</p>
                        
                        <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <SparklesIcon className={`w-3 h-3 ${advanceMode ? 'text-indigo-600' : 'text-gray-400'}`} />
                                <span className="text-[10px] font-bold text-gray-600">Advance Mode</span>
                            </div>
                            <button 
                                onClick={() => setAdvanceMode(!advanceMode)}
                                className={`w-8 h-4 rounded-full relative transition-colors ${advanceMode ? 'bg-indigo-600' : 'bg-gray-300'}`}
                            >
                                <motion.div 
                                    animate={{ x: advanceMode ? 18 : 2 }}
                                    className="absolute top-0.5 w-3 h-3 bg-white rounded-full shadow-sm"
                                />
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            <button
                onClick={() => setIsDescriptionOpen(!isDescriptionOpen)}
                className={`p-2 rounded-full transition-all duration-200 ${isDescriptionOpen ? 'bg-indigo-100 text-indigo-600' : 'bg-white/70 text-indigo-400 hover:text-indigo-600'}`}
                title="Add outfit details"
            >
                <SparklesIcon className="w-5 h-5" />
            </button>

            <label 
                htmlFor="canvas-garment-upload"
                className="flex items-center justify-center text-center bg-indigo-600 text-white font-bold py-2 px-5 rounded-full transition-all duration-200 ease-in-out hover:bg-indigo-700 active:scale-95 text-sm shadow-lg cursor-pointer max-w-[150px]"
            >
                <UploadCloudIcon className="w-4 h-4 mr-2" />
                Upload
                <input 
                    id="canvas-garment-upload" 
                    type="file" 
                    className="hidden" 
                    accept="image/*" 
                    onChange={handleFileChange} 
                    disabled={isLoading}
                />
            </label>
        </div>

        {/* Prompt Review Modal */}
        <AnimatePresence>
            {showPromptReview && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
                >
                    <motion.div
                        initial={{ scale: 0.9, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.9, opacity: 0 }}
                        className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden"
                    >
                        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-indigo-50/30">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-indigo-100 rounded-xl text-indigo-600">
                                    <SparklesIcon className="w-5 h-5" />
                                </div>
                                <h3 className="text-xl font-bold text-gray-900">Review Prompt</h3>
                            </div>
                            <button 
                                onClick={() => setShowPromptReview(false)}
                                className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                            >
                                <XIcon className="w-6 h-6" />
                            </button>
                        </div>
                        <div className="p-6">
                            <p className="text-xs text-gray-500 mb-3 uppercase font-black tracking-wider">Generated System Prompt</p>
                            <textarea 
                                value={editedPrompt}
                                onChange={(e) => setEditedPrompt(e.target.value)}
                                className="w-full h-80 bg-gray-50 border border-gray-200 rounded-2xl p-4 text-sm font-mono focus:ring-2 focus:ring-indigo-500/20 focus:outline-none resize-none"
                            />
                            <div className="mt-6 flex gap-3">
                                <button 
                                    onClick={() => setShowPromptReview(false)}
                                    className="flex-1 py-4 px-6 rounded-2xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors"
                                >
                                    Cancel
                                </button>
                                <button 
                                    onClick={handleApplyAdvancePrompt}
                                    className="flex-[2] py-4 px-6 rounded-2xl font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-lg shadow-indigo-100 transition-all flex items-center justify-center gap-2"
                                >
                                    <SparklesIcon className="w-5 h-5" />
                                    Apply & Generate
                                </button>
                            </div>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
      </div>

      {/* Image Display or Placeholder */}
      <div className="relative w-full h-full flex items-center justify-center">
        {displayImageUrl ? (
          <img
            key={displayImageUrl} // Use key to force re-render and trigger animation on image change
            src={displayImageUrl}
            alt="Virtual try-on model"
            className="max-w-full max-h-full object-contain transition-opacity duration-500 animate-fade-in rounded-[2rem] shadow-2xl border-4 border-white"
          />
        ) : (
            <div className="w-[400px] h-[600px] bg-indigo-50/50 border-2 border-dashed border-indigo-100 rounded-[2rem] flex flex-col items-center justify-center">
              <Spinner />
              <p className="text-md font-serif font-bold text-indigo-400 mt-4 tracking-tight">Preparing the Studio...</p>
            </div>
        )}
        
        <AnimatePresence>
          {isLoading && (
              <motion.div
                  className="absolute inset-0 bg-white/70 backdrop-blur-md flex flex-col items-center justify-center z-20 rounded-[2rem]"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
              >
                  <Spinner />
                  {loadingMessage && (
                      <p className="text-lg font-serif font-bold text-indigo-900 mt-4 text-center px-4 drop-shadow-sm">{loadingMessage}</p>
                  )}
              </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Pose Controls */}
      {displayImageUrl && !isLoading && (
        <div 
          className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
          onMouseEnter={() => setIsPoseMenuOpen(true)}
          onMouseLeave={() => setIsPoseMenuOpen(false)}
        >
          {/* Pose popover menu */}
          <AnimatePresence>
              {isPoseMenuOpen && (
                  <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      transition={{ duration: 0.2, ease: "easeOut" }}
                      className="absolute bottom-full mb-3 w-[18rem] bg-indigo-900/90 backdrop-blur-lg rounded-2xl p-3 border border-indigo-500/30 shadow-xl"
                  >
                      <p className="text-[10px] uppercase tracking-widest font-bold text-indigo-200 mb-2 px-2">Pick a Fun Pose</p>
                      <div className="grid grid-cols-1 gap-1">
                          {poseInstructions.map((pose, index) => (
                              <button
                                  key={pose}
                                  onClick={() => onSelectPose(index)}
                                  disabled={isLoading || index === currentPoseIndex}
                                  className="w-full text-left text-sm font-semibold text-white p-3 rounded-xl hover:bg-white/20 transition-colors disabled:opacity-50 disabled:bg-indigo-600 disabled:font-black disabled:cursor-not-allowed"
                              >
                                  {pose}
                              </button>
                          ))}
                      </div>
                  </motion.div>
              )}
          </AnimatePresence>
          
          <div className="flex items-center justify-center gap-2 bg-white/70 backdrop-blur-md rounded-full p-2 border border-indigo-100 shadow-lg">
            <button 
              onClick={handlePreviousPose}
              aria-label="Previous pose"
              className="p-2 rounded-full hover:bg-indigo-50 active:scale-90 transition-all disabled:opacity-50 text-indigo-600"
              disabled={isLoading}
            >
              <ChevronLeftIcon className="w-6 h-6" />
            </button>
            <span className="text-sm font-bold text-indigo-900 w-48 text-center truncate italic tracking-tight" title={poseInstructions[currentPoseIndex]}>
              {poseInstructions[currentPoseIndex]}
            </span>
            <button 
              onClick={handleNextPose}
              aria-label="Next pose"
              className="p-2 rounded-full hover:bg-indigo-50 active:scale-90 transition-all disabled:opacity-50 text-indigo-600"
              disabled={isLoading}
            >
              <ChevronRightIcon className="w-6 h-6" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Canvas;