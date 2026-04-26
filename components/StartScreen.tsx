/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { UploadCloudIcon, SparklesIcon, CameraIcon, XIcon } from './icons';
import { Compare } from './ui/compare';
import Spinner from './Spinner';

import { getTryOnPrompt } from '../services/geminiService';

interface StartScreenProps {
  onGenerate: (kidFile: File, garmentFile: File, description?: string, promptOverride?: string) => void;
  isGenerating?: boolean;
  error?: string | null;
}

const StartScreen: React.FC<StartScreenProps> = ({ onGenerate, isGenerating, error }) => {
  const [kidFile, setKidFile] = useState<File | null>(null);
  const [garmentFile, setGarmentFile] = useState<File | null>(null);
  const [kidPreview, setKidPreview] = useState<string | null>(null);
  const [garmentPreview, setGarmentPreview] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [isDescOpen, setIsDescOpen] = useState(false);
  const [advanceMode, setAdvanceMode] = useState(false);
  const [showPromptReview, setShowPromptReview] = useState(false);
  const [editedPrompt, setEditedPrompt] = useState("");
  
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const handleKidChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setKidFile(file);
      setKidPreview(URL.createObjectURL(file));
    }
  };

  const startCamera = async () => {
    setIsCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.error("Camera access denied", err);
      setIsCameraOpen(false);
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
      tracks.forEach(track => track.stop());
    }
    setIsCameraOpen(false);
  };

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const context = canvasRef.current.getContext('2d');
      if (context) {
        canvasRef.current.width = videoRef.current.videoWidth;
        canvasRef.current.height = videoRef.current.videoHeight;
        context.drawImage(videoRef.current, 0, 0);
        
        canvasRef.current.toBlob((blob) => {
          if (blob) {
            const file = new File([blob], "captured-kid.jpg", { type: "image/jpeg" });
            setKidFile(file);
            setKidPreview(URL.createObjectURL(file));
            stopCamera();
          }
        }, 'image/jpeg', 0.95);
      }
    }
  };

  const handleGarmentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setGarmentFile(file);
      setGarmentPreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = () => {
    if (kidFile && garmentFile) {
        if (advanceMode) {
            setEditedPrompt(getTryOnPrompt(description.trim()));
            setShowPromptReview(true);
        } else {
            onGenerate(kidFile, garmentFile, description.trim());
        }
    }
  };

  const handleRegenerateWithPrompt = () => {
      if (kidFile && garmentFile) {
          onGenerate(kidFile, garmentFile, description.trim(), editedPrompt);
          setShowPromptReview(false);
      }
  };

  const screenVariants = {
    initial: { opacity: 0, scale: 0.95 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 1.05 },
  };

  if (isGenerating) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center max-w-xl">
        <Spinner />
        <h2 className="mt-8 text-3xl font-serif text-indigo-900 font-bold italic">Working the Magic...</h2>
        <div className="mt-6 space-y-3">
          <div className="flex items-center gap-3 text-indigo-600 font-medium">
             <div className="w-5 h-5 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin" />
             <span>Creating your child's digital model</span>
          </div>
          <div className="flex items-center gap-3 text-indigo-300 font-medium opacity-50">
             <div className="w-5 h-5 rounded-full border-2 border-indigo-200" />
             <span>Dressing them in the new outfit</span>
          </div>
        </div>
        <p className="mt-8 text-sm text-gray-400 italic">This usually takes 20-30 seconds. Perfect for a quick snack break!</p>
      </div>
    );
  }

  return (
    <motion.div
      key="uploader"
      className="w-full max-w-7xl mx-auto flex flex-col lg:flex-row items-center justify-center gap-8 lg:gap-12 py-12"
      variants={screenVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={{ duration: 0.6, ease: "easeOut" }}
    >
      <div className="lg:w-1/2 flex flex-col items-center lg:items-start text-center lg:text-left">
        <div className="max-w-lg">
          <h1 className="text-5xl md:text-6xl font-serif font-bold text-gray-900 leading-tight">
            KidFit AI Studio <span className="inline-block px-3 py-1 bg-indigo-100 text-indigo-600 text-2xl md:text-3xl rounded-xl align-middle -mt-2">V3</span>
          </h1>
          <h2 className="text-3xl md:text-4xl font-serif font-bold text-gray-800 mt-2 mb-4 leading-tight">
            Try on New Outfits, <span className="text-indigo-600">Kid Style!</span>
          </h2>
          <p className="mt-4 text-lg text-gray-600 mb-8">
            Planning for school, a party, or a big adventure? Upload a photo of your little one and an outfit to see the magic instantly.
          </p>
          
          <div className="flex flex-col gap-6 w-full">
            {/* Step 1: Upload Kid's Photo */}
            <div className="flex items-center gap-4">
              <div className="flex-1 flex gap-2">
                <label 
                  htmlFor="kid-upload" 
                  className={`flex-[3] relative flex items-center justify-center px-6 py-4 text-sm font-bold rounded-2xl cursor-pointer transition-all active:scale-95 shadow-md ${
                    kidFile ? 'bg-indigo-50 text-indigo-700 border-2 border-indigo-200 shadow-indigo-100' : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-indigo-200'
                  }`}
                >
                  <UploadCloudIcon className="w-5 h-5 mr-2" />
                  {kidFile ? '1. Kid Added' : '1. Upload Photo'}
                  <input id="kid-upload" type="file" className="hidden" accept="image/*" onChange={handleKidChange} />
                </label>

                <button 
                  type="button"
                  onClick={startCamera}
                  className="flex-1 bg-white border border-indigo-100 text-indigo-600 p-4 rounded-2xl shadow-md hover:bg-indigo-50 transition-colors flex items-center justify-center"
                  title="Take photo with camera"
                >
                  <CameraIcon className="w-5 h-5" />
                </button>
              </div>

              {kidPreview && (
                <div className="w-16 h-16 rounded-xl overflow-hidden border-2 border-indigo-200 bg-white grow-0 shrink-0 shadow-sm animate-fade-in">
                  <img src={kidPreview} alt="Kid preview" className="w-full h-full object-cover" />
                </div>
              )}
            </div>

            {/* Camera Modal */}
            <AnimatePresence>
              {isCameraOpen && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md"
                >
                  <div className="relative w-full max-w-lg aspect-[3/4] bg-gray-900 rounded-[2.5rem] overflow-hidden shadow-2xl border-4 border-white/10 flex flex-col">
                    <video 
                      ref={videoRef} 
                      autoPlay 
                      playsInline 
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                    
                    {/* Controls */}
                    <div className="absolute inset-x-0 bottom-0 p-8 flex items-center justify-between bg-gradient-to-t from-black/80 via-black/40 to-transparent">
                      <button 
                        onClick={stopCamera}
                        className="p-4 bg-white/10 backdrop-blur-md text-white rounded-full hover:bg-white/20 transition-colors"
                      >
                        <XIcon className="w-6 h-6" />
                      </button>

                      <button 
                        onClick={capturePhoto}
                        className="w-20 h-20 bg-white rounded-full border-8 border-white/20 flex items-center justify-center active:scale-90 transition-transform group"
                      >
                        <div className="w-full h-full rounded-full border-2 border-gray-900 bg-white" />
                      </button>

                      <div className="w-14 h-14" /> {/* Spacer */}
                    </div>

                    <canvas ref={canvasRef} className="hidden" />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Step 2: Upload Outfit */}
            <div className="flex items-center gap-4">
              <label 
                htmlFor="garment-upload" 
                className={`flex-1 relative flex items-center justify-center px-6 py-4 text-base font-bold rounded-2xl cursor-pointer transition-all active:scale-95 shadow-md ${
                  garmentFile ? 'bg-pink-50 text-pink-700 border-2 border-pink-200 shadow-pink-100' : 'bg-pink-600 text-white hover:bg-pink-700 shadow-pink-200'
                }`}
              >
                <UploadCloudIcon className="w-5 h-5 mr-2" />
                {garmentFile ? '2. Outfit Photo Added!' : '2. Upload Outfit Photo'}
                <input id="garment-upload" type="file" className="hidden" accept="image/*" onChange={handleGarmentChange} />
              </label>

              <button 
                type="button"
                onClick={() => setIsDescOpen(!isDescOpen)}
                className={`p-4 rounded-2xl transition-all shadow-md ${isDescOpen ? 'bg-pink-100 text-pink-600' : 'bg-white text-pink-400 hover:text-pink-600'}`}
                title="Add outfit details (optional)"
              >
                <SparklesIcon className="w-6 h-6" />
              </button>

              {garmentPreview && (
                <div className="w-16 h-16 rounded-xl overflow-hidden border-2 border-pink-200 bg-white shrink-0 shadow-sm animate-fade-in">
                  <img src={garmentPreview} alt="Garment preview" className="w-full h-full object-cover" />
                </div>
              )}
            </div>

            <AnimatePresence>
              {isDescOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="bg-white rounded-2xl p-4 border border-pink-100 shadow-inner">
                    <label className="text-[10px] font-black uppercase text-pink-400 mb-2 block">Tell AI about the outfit</label>
                    <textarea 
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="e.g., Short-sleeved cotton shirt with blue and white stripes..."
                      className="w-full bg-pink-50/10 border border-pink-100 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500/20 min-h-[80px]"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Step 3: Generate Magic */}
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between bg-white/50 p-3 rounded-2xl border border-indigo-100">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${advanceMode ? 'bg-indigo-100 text-indigo-600' : 'bg-gray-100 text-gray-400'}`}>
                    <SparklesIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-gray-700">Advance Mode</h4>
                    <p className="text-[10px] text-gray-500">Edit prompt before generating</p>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => setAdvanceMode(!advanceMode)}
                  className={`w-10 h-5 rounded-full transition-colors relative ${advanceMode ? 'bg-indigo-600' : 'bg-gray-300'}`}
                >
                  <motion.div 
                    animate={{ x: advanceMode ? 22 : 2 }}
                    className="absolute top-1 w-3 h-3 bg-white rounded-full shadow-sm"
                  />
                </button>
              </div>

              <button
                 onClick={handleSubmit}
                 disabled={!kidFile || !garmentFile || isGenerating}
                 className={`w-full py-5 text-xl font-black uppercase tracking-wider rounded-2xl transition-all shadow-xl active:scale-95 ${
                   kidFile && garmentFile 
                     ? 'bg-gradient-to-r from-indigo-600 via-pink-600 to-yellow-500 text-white animate-pulse-slow' 
                     : 'bg-gray-200 text-gray-400 cursor-not-allowed shadow-none'
                 }`}
              >
                {isGenerating ? (
                  <div className="flex items-center justify-center">
                    <Spinner className="mr-3" />
                    Generating...
                  </div>
                ) : (
                  '3. Generate Magic!'
                )}
              </button>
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
                        <UploadCloudIcon className="w-6 h-6 rotate-45" />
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
                          onClick={handleRegenerateWithPrompt}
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

            {/* Accuracy Tips */}
            <div className="bg-indigo-50/50 rounded-2xl p-5 border border-indigo-100/50">
              <h3 className="flex items-center text-xs font-black uppercase text-indigo-900/60 mb-3">
                <SparklesIcon className="w-4 h-4 text-indigo-500 mr-2" />
                Tips for Best Results
              </h3>
              <ul className="space-y-2">
                <li className="flex items-start text-xs text-gray-600">
                  <div className="w-1.5 h-1.5 bg-indigo-400 rounded-full mt-1 mr-3 shrink-0" />
                  <span>Use <strong>clear, well-lit photos</strong> of the child (ideally against a plain wall).</span>
                </li>
                <li className="flex items-start text-xs text-gray-600">
                  <div className="w-1.5 h-1.5 bg-indigo-400 rounded-full mt-1 mr-3 shrink-0" />
                  <span>Ensure the <strong>outfit photo is clear</strong> and shows the full garment detail.</span>
                </li>
                <li className="flex items-start text-xs text-gray-600">
                  <div className="w-1.5 h-1.5 bg-indigo-400 rounded-full mt-1 mr-3 shrink-0" />
                  <span>Use the <strong>"Sparkle" button</strong> to describe complex patterns (e.g., "small checks").</span>
                </li>
              </ul>
            </div>

            {error && <p className="text-red-500 text-sm font-semibold bg-red-50 p-3 rounded-xl border border-red-100 animate-shake">{error}</p>}
          </div>
        </div>
      </div>
      
      <div className="w-full lg:w-1/2 flex flex-col items-center justify-center">
        <Compare
          firstImage="https://images.unsplash.com/photo-1519457431-75f14e6603d4?q=80&w=600&auto=format&fit=crop"
          secondImage="https://images.unsplash.com/photo-1519457431-75f14e6603d4?q=80&w=600&auto=format&fit=crop"
          slideMode="drag"
          className="w-full max-w-sm aspect-[2/3] rounded-3xl bg-indigo-50 border-4 border-indigo-100 shadow-2xl"
        />
        <p className="mt-4 text-xs text-gray-400">Drag to see how it works!</p>
      </div>
    </motion.div>
  );
};

export default StartScreen;
