
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { SettingsIcon, XIcon, ActivityIcon, CpuIcon, CheckCircleIcon, ShieldCheckIcon, CameraIcon, CrownIcon, ZapIcon } from './icons';
import UsageTracker from '../services/usageTracker';
import { setActiveModel, getActiveModel, setActiveProvider, getActiveProvider } from '../services/geminiService';
import { getNextPacificResetLabel, getQuotaCooldowns, QuotaCooldown } from '../services/quotaTracker';

const MODELS = [
    { id: 'gemini-2.5-flash-image', name: 'Nano Banana', type: 'Image', description: 'Best default for virtual try-on. Supports image generation and image editing from reference photos.', tier: 'free' },
    { id: 'gemini-3-pro-image-preview', name: 'Nano Banana Pro', type: 'Pro Image', description: 'Higher quality image generation and editing when your project has access to this preview model.', tier: 'pro' },
    { id: 'gemini-3.1-flash-image-preview', name: 'Nano Banana 2', type: 'Preview', description: 'Preview image model shown in some quota pages. Keep as experimental because access may be zero-quota.', tier: 'pro' },
];

const AppSettings: React.FC = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [stats, setStats] = useState(UsageTracker.getStats());
    const [selectedProvider, setSelectedProvider] = useState(getActiveProvider());
    const [selectedModel, setSelectedModel] = useState(getActiveModel());
    const [subscriptionTier, setSubscriptionTier] = useState<'free' | 'pro'>((localStorage.getItem('subscription_tier') as 'free' | 'pro') || 'free');
    const [cameraPermission, setCameraPermission] = useState<PermissionState | 'unknown'>('unknown');
    const [quotaCooldowns, setQuotaCooldowns] = useState<QuotaCooldown[]>(getQuotaCooldowns());
    const [customQuotaMessage, setCustomQuotaMessage] = useState(localStorage.getItem('custom_quota_message') || "You've hit the Gemini API quota limit for now. Please wait a bit and try again later.");

    const filteredModels = MODELS.filter(model => {
        if (subscriptionTier === 'pro') return true;
        return model.tier === 'free';
    });

    useEffect(() => {
        localStorage.setItem('custom_quota_message', customQuotaMessage);
    }, [customQuotaMessage]);

    useEffect(() => {
        if (isOpen) {
            const interval = setInterval(() => {
                setStats(UsageTracker.getStats());
                setQuotaCooldowns(getQuotaCooldowns());
            }, 1000);
            
            if (navigator.permissions && navigator.permissions.query) {
                navigator.permissions.query({ name: 'camera' as PermissionName }).then((result) => {
                    setCameraPermission(result.state);
                    result.onchange = () => setCameraPermission(result.state);
                }).catch(() => setCameraPermission('denied'));
            }

            return () => clearInterval(interval);
        }
    }, [isOpen]);

    useEffect(() => {
        localStorage.setItem('subscription_tier', subscriptionTier);
        // Aligning with standard Google free/pro limits for display
        UsageTracker.setLimits(subscriptionTier === 'pro' ? 1000 : 15);
        setStats(UsageTracker.getStats());
    }, [subscriptionTier]);

    // Ensure selected model is allowed in current tier
    useEffect(() => {
        const isAllowed = filteredModels.some(m => m.id === selectedModel);
        if (!isAllowed) {
            const firstAllowed = filteredModels[0]?.id;
            if (firstAllowed) {
                setSelectedModel(firstAllowed);
                setActiveModel(firstAllowed);
            }
        }
    }, [subscriptionTier, filteredModels, selectedModel]);

    const requestCamera = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: true });
            stream.getTracks().forEach(track => track.stop());
            setCameraPermission('granted');
        } catch (err) {
            setCameraPermission('denied');
        }
    };

    const handleModelSelect = (id: string) => {
        const model = MODELS.find(m => m.id === id);
        if (model?.tier === 'pro' && subscriptionTier === 'free') {
            return;
        }
        setSelectedModel(id);
        setActiveModel(id);
    };

    const handleProviderSelect = (provider: 'gemini' | 'openai' | 'pollinations') => {
        setSelectedProvider(provider);
        setActiveProvider(provider);
    };

    const getQuotaPercentage = (count: number, limit: number) => Math.min(100, (count / limit) * 100);

    const formatRetryAt = (retryAt: string) => new Intl.DateTimeFormat(undefined, {
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
    }).format(new Date(retryAt));

    return (
        <>
            {/* Settings Trigger */}
            <button 
                onClick={() => setIsOpen(true)}
                className="fixed top-4 left-4 z-[60] bg-white/70 backdrop-blur-md p-2.5 rounded-full border border-gray-200 shadow-sm hover:bg-white hover:border-indigo-200 shadow-indigo-100/20 transition-all active:scale-95 group"
                title="App Settings & Quota"
            >
                <SettingsIcon className="w-5 h-5 text-gray-600 group-hover:text-indigo-600 transition-colors" />
            </button>

            {/* Settings Overlay */}
            <AnimatePresence>
                {isOpen && (
                    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
                        <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setIsOpen(false)}
                            className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
                        />

                        <motion.div 
                            initial={{ scale: 0.95, opacity: 0, y: 20 }}
                            animate={{ scale: 1, opacity: 1, y: 0 }}
                            exit={{ scale: 0.95, opacity: 0, y: 20 }}
                            className="relative w-full max-w-[440px] bg-white rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
                        >
                            {/* Header */}
                            <div className="p-6 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="p-2.5 bg-indigo-50 rounded-2xl text-indigo-600">
                                        <SettingsIcon className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-bold text-gray-900 tracking-tight">App Settings</h2>
                                        <p className="text-xs text-gray-500 font-medium">Configuration & Quota Tracking</p>
                                    </div>
                                </div>
                                <button 
                                    onClick={() => setIsOpen(false)}
                                    className="p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-400 hover:text-gray-600"
                                >
                                    <XIcon className="w-6 h-6" />
                                </button>
                            </div>

                            {/* Content */}
                            <div className="flex-grow overflow-y-auto p-6 space-y-6 pt-0 scrollbar-hide">
                                <section>
                                    <div className="flex items-center justify-between mb-4">
                                        <div className="flex items-center gap-2">
                                            <CpuIcon className="w-4 h-4 text-indigo-900/60" />
                                            <h3 className="text-sm font-bold text-indigo-900/60">Image Provider</h3>
                                        </div>
                                        <span className="text-[10px] font-black text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full uppercase tracking-wider">
                                            {selectedProvider === 'openai' ? 'OpenAI' : 'Gemini'}
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-1 gap-3">
                                        <button
                                            type="button"
                                            onClick={() => handleProviderSelect('gemini')}
                                            className={`p-4 rounded-2xl border-2 transition-all text-left ${
                                                selectedProvider === 'gemini' ? 'border-indigo-600 bg-indigo-50/20 shadow-sm' : 'border-gray-100 bg-white hover:border-gray-200'
                                            }`}
                                        >
                                            <h4 className="text-sm font-bold text-gray-900">Gemini</h4>
                                            <p className="mt-1 text-[10px] leading-snug text-gray-500">Uses GEMINI_API_KEY and the model list below.</p>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleProviderSelect('openai')}
                                            className={`p-4 rounded-2xl border-2 transition-all text-left ${
                                                selectedProvider === 'openai' ? 'border-indigo-600 bg-indigo-50/20 shadow-sm' : 'border-gray-100 bg-white hover:border-gray-200'
                                            }`}
                                        >
                                            <h4 className="text-sm font-bold text-gray-900">OpenAI</h4>
                                            <p className="mt-1 text-[10px] leading-snug text-gray-500">Uses OPENAI_API_KEY through the local API proxy.</p>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleProviderSelect('pollinations')}
                                            className={`p-4 rounded-2xl border-2 transition-all text-left ${
                                                selectedProvider === 'pollinations' ? 'border-indigo-600 bg-indigo-50/20 shadow-sm' : 'border-gray-100 bg-white hover:border-gray-200'
                                            }`}
                                        >
                                            <h4 className="text-sm font-bold text-gray-900">Free Demo</h4>
                                            <p className="mt-1 text-[10px] leading-snug text-gray-500">Uses Pollinations Flux with no key. Text-to-image only, so uploaded photos are not preserved.</p>
                                        </button>
                                    </div>
                                </section>
                                
                                {/* Subscription Tier Section */}
                                <section>
                                    <div className="flex items-center gap-2 mb-4">
                                        <CrownIcon className="w-4 h-4 text-orange-500" />
                                        <h3 className="text-sm font-bold text-indigo-900/60">Subscription Tier</h3>
                                    </div>
                                    <div className="flex gap-4">
                                        <button 
                                            onClick={() => setSubscriptionTier('free')}
                                            className={`flex-1 p-4 rounded-2xl border-2 transition-all flex flex-col items-center gap-2 ${
                                                subscriptionTier === 'free' ? 'border-blue-500 bg-white shadow-lg shadow-blue-100' : 'border-gray-100 bg-white'
                                            }`}
                                        >
                                            <ZapIcon className={`w-6 h-6 ${subscriptionTier === 'free' ? 'text-blue-500' : 'text-gray-400'}`} />
                                            <span className={`text-sm font-bold ${subscriptionTier === 'free' ? 'text-blue-900' : 'text-gray-500'}`}>Free Tier</span>
                                        </button>
                                        <button 
                                            onClick={() => setSubscriptionTier('pro')}
                                            className={`flex-1 p-4 rounded-2xl border-2 transition-all flex flex-col items-center gap-2 ${
                                                subscriptionTier === 'pro' ? 'border-orange-500 bg-white shadow-lg shadow-orange-100' : 'border-gray-100 bg-white'
                                            }`}
                                        >
                                            <CrownIcon className={`w-6 h-6 ${subscriptionTier === 'pro' ? 'text-orange-500' : 'text-gray-400'}`} />
                                            <span className={`text-sm font-bold ${subscriptionTier === 'pro' ? 'text-orange-900' : 'text-gray-500'}`}>Pro Tier</span>
                                        </button>
                                    </div>
                                </section>

                                {/* AI Model Selection */}
                                <section>
                                    <div className="flex items-center justify-between mb-4">
                                        <div className="flex items-center gap-2">
                                            <CpuIcon className="w-4 h-4 text-indigo-900/60" />
                                            <h3 className="text-sm font-bold text-indigo-900/60">Try-On Image Model</h3>
                                        </div>
                                        <span className="text-[10px] font-black text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full uppercase tracking-wider">Live API</span>
                                    </div>
                                    <p className="text-[11px] text-gray-500 leading-snug mb-3">
                                        Only models that can generate or edit images from reference photos are shown here. Imagen 4 is text-to-image only, so it is not suitable for virtual try-on.
                                    </p>

                                    <div className="space-y-3">
                                        {filteredModels.map((model) => (
                                            <button
                                                key={model.id}
                                                onClick={() => handleModelSelect(model.id)}
                                                className={`w-full flex items-start gap-4 p-4 rounded-2xl border-2 transition-all text-left relative ${
                                                    selectedModel === model.id 
                                                    ? 'border-indigo-600 bg-indigo-50/20 shadow-sm' 
                                                    : 'border-gray-100 bg-white hover:border-gray-200'
                                                }`}
                                            >
                                                <div className="flex-grow">
                                                    <div className="flex items-center gap-2 mb-1">
                                                        <h4 className={`text-sm font-bold ${selectedModel === model.id ? 'text-indigo-800' : 'text-gray-700'}`}>
                                                            {model.name}
                                                        </h4>
                                                        {model.tier === 'pro' && <CrownIcon className="w-3 h-3 text-orange-400" />}
                                                        {model.type === 'Lite' && <span className="text-[8px] bg-emerald-50 text-emerald-600 px-1 rounded-sm font-black uppercase">Nano</span>}
                                                    </div>
                                                    <p className="text-[11px] text-gray-500 leading-snug mb-3">{model.description}</p>
                                                    
                                                    {/* Official Quota Reference */}
                                                    <div className="flex flex-wrap gap-2">
                                                        <div className="flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 bg-gray-100 text-gray-500 rounded-md">
                                                            <ActivityIcon className="w-2.5 h-2.5" />
                                                            <span>{model.tier === 'pro' ? '1,000' : '15'} RPM</span>
                                                        </div>
                                                        <div className="flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 bg-gray-100 text-gray-500 rounded-md">
                                                            <CpuIcon className="w-2.5 h-2.5" />
                                                            <span>{model.tier === 'pro' ? '4M' : '1M'} TPM</span>
                                                        </div>
                                                    </div>
                                                </div>
                                                {selectedModel === model.id && (
                                                    <div className="w-2 h-2 bg-indigo-600 rounded-full mt-2" />
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                </section>

                                {/* Quota Config Section */}
                                <section>
                                    <div className="flex items-center gap-2 mb-4">
                                        <ShieldCheckIcon className="w-4 h-4 text-indigo-900/60" />
                                        <h3 className="text-sm font-bold text-indigo-900/60">Quota & Retry Window</h3>
                                    </div>
                                    <div className="bg-gray-900 rounded-[2rem] p-5 text-white overflow-hidden relative">
                                        <div className="absolute top-0 right-0 p-4 opacity-10">
                                            <CpuIcon className="w-24 h-24" />
                                        </div>
                                        <div className="relative z-10">
                                            <div className="flex justify-between items-center mb-6">
                                                <div>
                                                    <p className="text-[10px] font-black text-indigo-300 uppercase tracking-widest mb-1">Free Tier Reset</p>
                                                    <h4 className="text-lg font-bold">{getNextPacificResetLabel()}</h4>
                                                </div>
                                                <div className="p-2 bg-indigo-500/20 rounded-xl border border-indigo-500/30">
                                                    <CheckCircleIcon className="w-5 h-5 text-indigo-400" />
                                                </div>
                                            </div>
                                            
                                            <div className="space-y-4">
                                                <div>
                                                    <div className="flex justify-between text-[10px] font-bold mb-1.5 px-1">
                                                        <span className="text-gray-400">RPM (Requests Per Minute)</span>
                                                        <span className="text-indigo-300">{stats.daily.count} / {subscriptionTier === 'pro' ? '1000' : '15'}</span>
                                                    </div>
                                                    <div className="h-1 bg-white/10 rounded-full overflow-hidden">
                                                        <motion.div 
                                                            initial={{ width: 0 }}
                                                            animate={{ width: `${(stats.daily.count / (subscriptionTier === 'pro' ? 1000 : 15)) * 100}%` }}
                                                            className="h-full bg-indigo-500" 
                                                        />
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="flex justify-between text-[10px] font-bold mb-1.5 px-1">
                                                        <span className="text-gray-400">TPM (Tokens Per Minute)</span>
                                                        <span className="text-emerald-400">~{stats.daily.count * 12}K / {subscriptionTier === 'pro' ? '4M' : '1M'}</span>
                                                    </div>
                                                    <div className="h-1 bg-white/10 rounded-full overflow-hidden">
                                                        <div className="h-full bg-emerald-500 w-[12%]" />
                                                    </div>
                                                </div>
                                            </div>
                                            
                                            <p className="mt-6 text-[9px] text-gray-500 font-medium leading-relaxed">
                                                Gemini requests-per-day free quotas reset at midnight Pacific Time. If the API gives a shorter retry window for RPM/TPM limits, it appears below after a failed generation.
                                            </p>
                                        </div>
                                    </div>
                                    <div className="mt-3 space-y-2">
                                        {quotaCooldowns.length === 0 ? (
                                            <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-4">
                                                <p className="text-xs font-bold text-emerald-700">No active API cooldown detected</p>
                                                <p className="mt-1 text-[11px] text-emerald-700/70">If a generation hits quota, the next retry time will show here automatically.</p>
                                            </div>
                                        ) : quotaCooldowns.map(cooldown => (
                                            <div key={cooldown.provider} className="bg-orange-50 border border-orange-100 rounded-2xl p-4">
                                                <div className="flex items-center justify-between gap-3">
                                                    <p className="text-xs font-bold text-orange-800 capitalize">{cooldown.provider} cooldown</p>
                                                    <span className="text-[10px] font-black text-orange-700 bg-orange-100 px-2 py-1 rounded-full">
                                                        Try after {formatRetryAt(cooldown.retryAt)}
                                                    </span>
                                                </div>
                                                {cooldown.model && <p className="mt-1 text-[11px] text-orange-700/80">Model: {cooldown.model}</p>}
                                                <p className="mt-1 text-[11px] text-orange-700/80">{cooldown.message}</p>
                                            </div>
                                        ))}
                                    </div>
                                </section>

                                {/* Alert Configuration */}
                                <section>
                                    <div className="flex items-center gap-2 mb-4 pt-4 border-t border-gray-100">
                                        <SettingsIcon className="w-4 h-4 text-indigo-900/60" />
                                        <h3 className="text-sm font-bold text-indigo-900/60">System Alerts</h3>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase text-gray-400 ml-1">Quota Error Message</label>
                                        <textarea 
                                            value={customQuotaMessage}
                                            onChange={(e) => setCustomQuotaMessage(e.target.value)}
                                            className="w-full bg-gray-50 border-2 border-transparent focus:bg-white focus:border-indigo-100 rounded-2xl p-4 text-xs font-medium text-gray-700 outline-none transition-all"
                                            rows={2}
                                            placeholder="Configure custom alert..."
                                        />
                                    </div>
                                </section>

                                {/* Permissions Section */}
                                <section>
                                    <div className="flex items-center gap-2 mb-4">
                                        <ShieldCheckIcon className="w-4 h-4 text-indigo-900/60" />
                                        <h3 className="text-sm font-bold text-indigo-900/60">App Permissions</h3>
                                    </div>

                                    <div className="bg-white border-2 border-gray-100 rounded-2xl p-4 flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className={`p-2 rounded-xl ${cameraPermission === 'granted' ? 'bg-emerald-50 text-emerald-600' : 'bg-gray-100 text-gray-400'}`}>
                                                <CameraIcon className="w-4 h-4" />
                                            </div>
                                            <div>
                                                <h4 className="text-sm font-bold text-gray-900">Camera Access</h4>
                                                <p className="text-[10px] text-gray-500 font-medium">Required for live photos</p>
                                            </div>
                                        </div>

                                        {cameraPermission === 'granted' ? (
                                            <span className="text-[10px] font-black text-emerald-600 uppercase">Granted</span>
                                        ) : (
                                            <button 
                                                onClick={requestCamera}
                                                className="px-4 py-2 bg-gray-900 text-white text-[10px] font-black uppercase rounded-xl hover:bg-black transition-colors"
                                            >
                                                Enable
                                            </button>
                                        )}
                                    </div>
                                </section>
                            </div>

                            {/* Footer */}
                            <div className="p-6">
                                <button 
                                    onClick={() => setIsOpen(false)}
                                    className="w-full py-4 bg-indigo-600 text-white text-sm font-bold rounded-2xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200 active:scale-95"
                                >
                                    Done
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </>
    );
};

export default AppSettings;
